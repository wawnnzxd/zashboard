// Regression for the merged closed-only menu, frozen views and close-action guard.
// Only the disposable mock backend is used; no real connections are closed.
import assert from 'node:assert/strict'
import { sleep, waitFor } from './lib/cdp.mjs'
import { startHarness } from './lib/harness.mjs'

let harness
const deadline = setTimeout(async () => {
  console.error('Connection regression exceeded 75 seconds')
  await harness?.close()
  process.exit(1)
}, 75000)

try {
  harness = await startHarness({ groups: 3, nodes: 3, connections: 6 })
  const page = await harness.openProxiesPage({
    settings: { 'config/language': 'en-US', 'config/connection-display-style': 'table' },
  })
  await page.goto(`${harness.app.url}/#/connections`)
  const count = () =>
    page.evaluate(
      `document.querySelector('.ctrls-bar [role="tab"][aria-selected="true"] .nav-item-count')?.textContent.trim()`,
    )
  const expectCount = async (value) =>
    assert.notEqual(await waitFor(async () => (await count()) === value, { timeout: 10000 }), null)
  await expectCount('6')
  await page.evaluate(`(() => {
    window.__closeRequests = []
    const open = XMLHttpRequest.prototype.open
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
      if (method.toUpperCase() === 'DELETE') window.__closeRequests.push(String(url))
      return open.call(this, method, url, ...rest)
    }
  })()`)

  // The old bug appeared when the closed count happened to equal the active count.
  harness.mock.activeConnections.splice(0, 3)
  await expectCount('3')
  await page.clickSelector('[role="tab"][data-value="allConnections"]')
  await expectCount('6')
  const filterClosed = async (closed) => {
    await page.clickSelector('[role="tab"][data-value="allConnections"]')
    assert.notEqual(
      await waitFor(() =>
        page.evaluate(`Boolean(document.querySelector('[role="menuitemradio"]'))`),
      ),
      null,
    )
    await page.clickSelector(`[role="menu"] [role="menuitemradio"]:nth-of-type(${closed ? 2 : 1})`)
  }
  await filterClosed(true)
  await expectCount('3')
  const closeButton = `Array.from(document.querySelectorAll('.ctrls-bar button.btn-circle.btn-sm')).at(-1)`
  assert.equal(await page.evaluate(`${closeButton}.disabled`), true)
  await page.evaluate(`${closeButton}.click()`)
  await sleep(250)
  assert.deepEqual(await page.evaluate('window.__closeRequests'), [])
  console.log('PASS: closed-only menu never disconnects active connections, including equal counts')

  await filterClosed(false)
  await page.clickSelector('[role="tab"][data-value="activeConnections"]')
  await expectCount('3')
  await page.clickSelector('.ctrls-bar button:has(svg path[d="M15.75 5.25v13.5m-7.5-13.5v13.5"])')
  harness.mock.activeConnections.splice(0, 1)
  await sleep(1400)
  assert.equal(await count(), '3')
  await page.clickSelector('[role="tab"][data-value="allConnections"]')
  await expectCount('6')
  await filterClosed(true)
  await expectCount('3')
  console.log('PASS: pause freezes active and closed views while the backend continues to change')

  // Pause is immediately before Close in the local control bar's declared button order.
  await page.evaluate(
    `Array.from(document.querySelectorAll('.ctrls-bar button.btn-circle.btn-sm')).at(-2).click()`,
  )
  await expectCount('4')
  console.log('PASS: resume includes connections closed during the pause')

  await page.clickSelector('[role="tab"][data-value="activeConnections"]')
  await expectCount('2')
  await page.evaluate(`(() => {
    const input = Array.from(document.querySelectorAll('.ctrls-bar input')).find(el => el.placeholder.includes('Regex'))
    input.value = 'example-4.com'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await expectCount('1 / 2')
  assert.equal(await page.evaluate(`${closeButton}.disabled`), false)
  await page.evaluate(`${closeButton}.click()`)
  assert.notEqual(await waitFor(() => page.evaluate('window.__closeRequests.length === 1')), null)
  const requests = await page.evaluate('window.__closeRequests')
  assert.ok(requests[0].endsWith('/connections/conn-4'), JSON.stringify(requests))
  console.log('PASS: filtered close only targets the visible active connection')
  await page.close()
  console.log('4/4 connection regressions passed')
} finally {
  clearTimeout(deadline)
  await harness?.close()
}
