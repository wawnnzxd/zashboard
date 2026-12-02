import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { waitFor } from './lib/cdp.mjs'
import { startHarness } from './lib/harness.mjs'

const out = process.argv[2]
if (out) await mkdir(out, { recursive: true })

const deadline = setTimeout(() => {
  console.error('Workspace layout checks exceeded 120s')
  process.exit(1)
}, 120_000)

const sizes = [
  ['narrow', 320, 568, true, 'bottom'],
  ['phone', 390, 844, true, 'bottom'],
  ['duo-closed-portrait', 382, 580, true, 'bottom'],
  ['duo-closed-landscape', 594, 359, true, 'rail'],
  ['duo-open-portrait', 669, 849, true, 'rail'],
  ['duo-open-landscape', 951, 537, true, 'rail'],
  ['tablet', 768, 1024, true, 'rail'],
  ['desktop-narrow', 1024, 768, false, 'rail'],
  ['desktop', 1440, 900, false, 'sidebar'],
]
const pages = {
  overview: '.overview-scroll',
  proxies: '[data-proxy-scroll]',
  connections: '.workspace-toolbar input',
  rules: '.workspace-toolbar input',
  logs: '.workspace-toolbar input',
  settings: '.workspace-category, .settings-details',
}
const results = []
let harness
try {
  harness = await startHarness({ groups: 36, nodes: 10, connections: 60 })
  const page = await harness.openProxiesPage({ settings: { 'config/language': 'zh-CN' } })

  const setScreen = async (width, height, mobile) => {
    await page.call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      mobile,
      deviceScaleFactor: 1,
    })
    await page.call('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 })
  }
  const go = async (route) => {
    await page.evaluate(`location.hash = '#/${route}'`)
    assert.ok(
      (await waitFor(
        () =>
          page.evaluate(
            `Boolean(document.querySelector('[data-workspace-page="${route}"]')?.querySelector(${JSON.stringify(pages[route])})) && !document.querySelector('#workspace-content > :is(.page-enter-active,.page-leave-active,.slide-left-enter-active,.slide-left-leave-active,.slide-right-enter-active,.slide-right-leave-active)')`,
          ),
        { timeout: 5000 },
      )) !== null,
      route,
    )
  }

  const visibleButton = (selector) =>
    page.evaluate(
      `[...document.querySelectorAll(${JSON.stringify(selector)})].some(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible')`,
    )
  const click = async (selector) => {
    assert.ok(await visibleButton(selector), selector)
    const query = JSON.stringify(selector)
    await page.evaluate(
      `document.querySelector(${query})?.scrollIntoView({ block:'center', inline:'nearest' })`,
    )
    let box
    const hitTime = await waitFor(
      async () =>
        (box = await page.evaluate(`(() => {
      const current = document.querySelector(${query})
      const rect = current?.getBoundingClientRect()
      if (!rect) return null
      const x = Math.round(rect.x + rect.width / 2)
      const y = Math.round(rect.y + rect.height / 2)
      return document.elementFromPoint(x, y)?.closest(${query}) === current ? { x, y } : null
    })()`)),
      { timeout: 5000 },
    )
    if (hitTime === null || !box) {
      const hit = await page.evaluate(`(() => {
        const element = document.querySelector(${query})
        const box = element?.getBoundingClientRect()
        const cover = box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return { box: box?.toJSON(), covering: cover?.outerHTML.slice(0, 240) }
      })()`)
      assert.fail(`${selector} is not reachable by touch ${JSON.stringify(hit)}`)
    }
    await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [box] })
    await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }

  for (const color of ['light', 'dark']) {
    await page.call('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: color },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    })
    for (const [name, width, height, mobile, expectedNav] of sizes) {
      await setScreen(width, height, mobile)
      for (const route of Object.keys(pages)) {
        await go(route)
        const layout = await page.evaluate(`(() => {
          const root = document.querySelector('#app-content')
          const main = document.querySelector('#workspace-content')
          if (!document.querySelector('#workspace-content ${pages[route]}')) return null
          const bottom = document.querySelector('.workspace-bottom-nav')
          const sidebar = document.querySelector('.workspace-sidebar')
          const nav = bottom ? 'bottom' : sidebar?.classList.contains('workspace-sidebar-compact') ? 'rail' : 'sidebar'
          const controls = [...document.querySelectorAll('.workspace-header button,.workspace-tab,.workspace-sidebar-nav .nav-item,.workspace-toolbar button.btn-circle,.proxy-group-toggle')]
            .filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible')
          const rect = main.getBoundingClientRect()
          const outside = [...document.querySelectorAll('.workspace-header, .workspace-toolbar, .workspace-bottom-nav')]
            .map(e => e.getBoundingClientRect())
            .filter(r => r.width && (r.left < -1 || r.right > innerWidth + 1))
          return {
            nav, theme: document.documentElement.dataset.theme,
            overflow: Math.max(document.documentElement.scrollWidth - innerWidth, root.scrollWidth - innerWidth, main.scrollWidth - main.clientWidth),
            unobscured: !bottom || rect.bottom <= bottom.getBoundingClientRect().top + 1,
            outside: outside.length,
            undersized: controls.filter(e => e.clientWidth < 42 || e.clientHeight < 42).length,
            mainHeight: main.clientHeight,
          }
        })()`)
        const label = `${name} ${color} ${route}`
        assert.ok(layout, label)
        assert.equal(layout.nav, expectedNav, label)
        assert.equal(layout.theme, color === 'dark' ? 'desire-dark' : 'desire', label)
        assert.ok(
          layout.overflow <= 1 && !layout.outside && layout.unobscured && layout.mainHeight >= 190,
          JSON.stringify({ label, ...layout }),
        )
        if (mobile) assert.equal(layout.undersized, 0, JSON.stringify({ label, ...layout }))
        results.push({ name, color, route, ...layout })
        if (
          out &&
          route === 'proxies' &&
          ['desktop', 'duo-closed-portrait', 'duo-open-landscape'].includes(name)
        ) {
          await page.screenshot(join(out, `browser-${name}-${color}.png`))
        }
      }
    }
  }

  if (out) await writeFile(join(out, 'browser-layout.json'), JSON.stringify(results, null, 2))

  await setScreen(382, 580, true)
  await go('proxies')
  const group = '[data-group-name="Group-000"]'
  await waitFor(() => visibleButton(group + ' .proxy-group-toggle[aria-expanded="false"]'))
  await click(group + ' .proxy-group-toggle[aria-expanded="false"]')
  assert.ok(
    (await waitFor(() => visibleButton(group + ' .proxy-node-select'), { timeout: 5000 })) !== null,
    'touch expands the first collapsed group',
  )
  const previousNode = await page.evaluate(
    `document.querySelector('${group} .proxy-node-select[aria-pressed="true"]')?.textContent.trim()`,
  )
  await click(group + ' .proxy-node-select[aria-pressed="false"]')
  assert.ok(
    (await waitFor(
      async () => {
        const selected = await page.evaluate(
          `document.querySelector('${group} .proxy-node-select[aria-pressed="true"]')?.textContent.trim()`,
        )
        return selected && selected !== previousNode
      },
      { timeout: 5000 },
    )) !== null,
    'touch changes the selected node',
  )
  await click('.workspace-bottom-nav [aria-haspopup="dialog"]')
  assert.notEqual(
    await waitFor(() => visibleButton('.workspace-more-item[href="#/rules"]'), { timeout: 5000 }),
    null,
  )
  await click('.workspace-more-item[href="#/rules"]')
  assert.notEqual(
    await waitFor(() => page.evaluate(`location.hash === '#/rules'`), { timeout: 5000 }),
    null,
  )
  await setScreen(951, 537, true)
  assert.notEqual(
    await waitFor(() => visibleButton('.workspace-sidebar-nav [aria-current="page"]'), {
      timeout: 5000,
    }),
    null,
  )
  assert.equal(await page.evaluate('location.hash'), '#/rules', 'active route survives unfolding')
  await setScreen(382, 580, true)
  assert.notEqual(
    await waitFor(() => visibleButton('.workspace-tab[data-route-active="true"]'), {
      timeout: 5000,
    }),
    null,
  )
  assert.equal(await page.evaluate('location.hash'), '#/rules', 'active route survives refolding')

  console.log(
    `PASS: ${results.length} layout checks, proxy sequence, mobile overflow menu and fold/refold navigation`,
  )
} finally {
  await harness?.close()
  clearTimeout(deadline)
}
