import dayjs from 'dayjs'
import duration from 'dayjs/plugin/duration.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { shallowRef } from 'vue'

const deadline = setTimeout(() => {
  console.error('Three-fix regression exceeded 15 seconds')
  process.exit(1)
}, 15_000)

try {
  const require = createRequire(import.meta.url)
  const load = (path, dependencies, globals) => {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    })
    const exports = {}
    runInNewContext(outputText, {
      exports,
      require: (name) => (Object.hasOwn(dependencies, name) ? dependencies[name] : require(name)),
      ...globals,
    })
    return exports
  }

  dayjs.extend(duration)
  const { prettyUptimeHelper, getUrlFromBackend, getLabelFromBackend } = load(
    '../src/helper/utils.ts',
    {
      '@/constant': {},
      '@vueuse/core': { useMediaQuery: () => ({ value: false }) },
      'pretty-bytes': () => '',
    },
    { window: { matchMedia: () => ({ matches: false }) }, navigator: {} },
  )
  assert.deepEqual(
    [0, 29, 30, 31, 60].map((days) => prettyUptimeHelper(days * 86400 + 3723)),
    ['01:02:03', '29d 01:02:03', '30d 01:02:03', '31d 01:02:03', '60d 01:02:03'],
  )
  assert.deepEqual([-1, NaN, Infinity].map(prettyUptimeHelper), ['-', '-', '-'])
  for (const [host, expected] of [
    ['192.168.0.1', '192.168.0.1'],
    ['router.example', 'router.example'],
    ['2001:db8::1', '[2001:db8::1]'],
    ['[::1]', '[::1]'],
  ]) {
    const backend = { protocol: 'http', host, port: '9990', secondaryPath: '/api', label: '' }
    assert.equal(getUrlFromBackend(backend), 'http://' + expected + ':9990/api')
    assert.equal(getLabelFromBackend(backend), expected + ':9990')
    assert.equal(getLabelFromBackend({ ...backend, label: 'Desire' }), 'Desire')
  }
  console.log('PASS: uptime boundaries, invalid input, IPv4, hostname, IPv6, prefix and label')

  let refreshTick
  const document = { hidden: true, addEventListener() {} }
  const connectionTypes = Object.fromEntries(
    ['SourceIP', 'Destination', 'Process', 'Outbound', 'ProxyGroup'].map((type) => [type, type]),
  )
  const history = load(
    '../src/store/conn-history.ts',
    {
      '@/assembly/connections': { closedBatch: shallowRef([]) },
      '@/composables/use-storage': { useStorage: (_key, value) => ({ value }) },
      '@/helper': {
        getConnectionChains: () => ['DIRECT'],
        getConnectionDownload: (connection) => connection.download,
        getConnectionHostname: (connection) => connection.host,
        getConnectionSourceIP: () => '192.168.1.2',
        getConnectionUpload: () => 1,
        getProcessFromConnection: () => 'test',
      },
      '@/helper/indexeddb': {
        ConnectionHistoryType: connectionTypes,
        getConnectionHistoryFromIndexedDB: async () => [],
        saveConnectionHistoryToIndexedDB: async () => assert.fail('Unexpected disk flush'),
      },
      './setup': { activeBackend: shallowRef({ uuid: 'test' }) },
    },
    {
      document,
      window: { addEventListener() {} },
      setInterval: (callback) => {
        refreshTick = callback
      },
      console,
    },
  )

  await history.initAggregatedDataMap()
  for (let offset = 0; offset < 3000; offset += 100) {
    history.saveConnectionHistory(
      Array.from({ length: 100 }, (_, index) => {
        const id = offset + index
        return { host: '10.2.' + Math.floor(id / 256) + '.' + (id % 256), download: id + 1 }
      }),
    )
    refreshTick()
  }
  assert.equal(history.aggregatedDataMap.value.Destination.length, 0)
  document.hidden = false
  refreshTick()
  const retained = history.aggregatedDataMap.value.Destination
  assert.equal(retained.length, 1800)
  assert.ok(retained.every((row) => row.download > 1200))
  console.log('PASS: 3000 distinct destinations in background, 1800 retained before any disk flush')
} finally {
  clearTimeout(deadline)
}
