import { MIN_PROXY_CARD_WIDTH, PROXY_CARD_SIZE } from '@/constant'
import type { Backend, BackendType } from '@/types'
import { useMediaQuery } from '@vueuse/core'
import dayjs from 'dayjs'
import prettyBytes, { type Options } from 'pretty-bytes'

export const isPreferredDark = useMediaQuery('(prefers-color-scheme: dark)')
export const isMiddleScreen = useMediaQuery('(max-width: 768px)')
export const isPWA = (() => {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
})()

const PRETTY_BYTES_DEFAULTS: Options = { binary: false }

export const prettyBytesHelper = (bytes: number, opts?: Options) => {
  // prettyBytes 对 NaN / Infinity 是抛错的。格式化函数几乎全在渲染函数里调用,
  // 一个脏字段抛出去就会毁掉整棵 vnode 树(而不只是这一格),故就地兜住。
  // opts 为空时复用常量对象:本函数在连接页是每行每拍调用,别每次新建字面量。
  return prettyBytes(
    Number.isFinite(bytes) ? bytes : 0,
    opts ? { binary: false, ...opts } : PRETTY_BYTES_DEFAULTS,
  )
}

export const prettySpeedHelper = (bytes: number, opts?: Options) => {
  const value = Number.isFinite(bytes) ? bytes : 0
  const maximumFractionDigits = opts?.maximumFractionDigits ?? 1

  return value < 1000
    ? `${(value / 1000).toFixed(maximumFractionDigits)} kB`
    : prettyBytesHelper(value, { maximumFractionDigits, ...opts })
}

// 秒桶缓存:同一秒内同一时间戳的相对时间必然相同;连接页每拍对每行调用,
// 逐次 dayjs 实例化 + locale 格式化是每秒数千次的纯浪费。
let fromNowCacheSecond = 0
const fromNowCache = new Map<string | number, string>()

export const fromNow = (timestamp: string | number) => {
  const second = Math.floor(Date.now() / 1000)

  if (second !== fromNowCacheSecond) {
    fromNowCacheSecond = second
    fromNowCache.clear()
  }

  const cached = fromNowCache.get(timestamp)

  if (cached !== undefined) {
    return cached
  }

  const result = dayjs(timestamp).fromNow()

  fromNowCache.set(timestamp, result)

  return result
}

export const prettyUptimeHelper = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '-'

  const days = Math.floor(seconds / 86400)
  const time = dayjs.duration(seconds % 86400, 'seconds').format('HH:mm:ss')

  return days > 0 ? `${days}d ${time}` : time
}

export const getDashboardSettingsFromStorage = () => {
  const settings: Record<string, string> = {}

  for (const key in localStorage) {
    if (key.startsWith('config/')) {
      settings[key] = localStorage.getItem(key) as string
    }
  }

  return settings
}

export const applyDashboardSettingsToStorage = (settings: Record<string, unknown>) => {
  for (const key in settings) {
    if (key.startsWith('config/')) {
      localStorage.setItem(key, settings[key] as string)
    }
  }
}

export const exportSettings = () => {
  const settings = getDashboardSettingsFromStorage()
  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'desire-settings'
  a.click()
  URL.revokeObjectURL(url)
}

export const resetSettings = () => {
  const keysToReset = Object.keys(localStorage).filter((key) => {
    return key.startsWith('config/')
  })

  keysToReset.forEach((key) => localStorage.removeItem(key))
  window.location.reload()
}

export const getHostFromBackend = (end: { host: string; port: string }) => {
  const host = end.host.includes(':') && !end.host.startsWith('[') ? `[${end.host}]` : end.host

  return `${host}:${end.port}`
}

export const getUrlFromBackend = (end: {
  protocol: string
  host: string
  port: string
  secondaryPath?: string
}) => {
  return `${end.protocol}://${getHostFromBackend(end)}${end.secondaryPath || ''}`
}

// 探测 / 诊断打的那个地址。
export const getBackendProbeUrl = (end: Omit<Backend, 'uuid'>) => getUrlFromBackend(end)

export const getLabelFromBackend = (end: Omit<Backend, 'uuid'>) => {
  return end.label || getHostFromBackend(end)
}

export const getMinCardWidth = (size: PROXY_CARD_SIZE) => {
  return size === PROXY_CARD_SIZE.LARGE ? MIN_PROXY_CARD_WIDTH.LARGE : MIN_PROXY_CARD_WIDTH.SMALL
}

export const PROXIES_PARENT_CLASS = 'proxies-scrollable-parent'

const getProtocolFromQuery = (query: URLSearchParams) => {
  const protocol = query.get('protocol')

  if (protocol === 'http' || protocol === 'https') {
    return protocol
  }
  if (query.get('http')) {
    return 'http'
  }
  if (query.get('https')) {
    return 'https'
  }

  return window.location.protocol.replace(':', '')
}

const getUrlQuery = () => {
  const query = new URLSearchParams(window.location.search)

  new URLSearchParams(location.hash.match(/\?.*$/)?.[0]).forEach((value, key) =>
    query.set(key, value),
  )

  return query
}

const getBackendFromQuery = (
  query: URLSearchParams,
  host: string,
  port: string,
): Omit<Backend, 'uuid'> => ({
  type: (query.get('type') === 'dae' ? 'dae' : 'clash') as BackendType,
  protocol: getProtocolFromQuery(query),
  secondaryPath: query.get('secondaryPath') || '',
  host,
  port,
  password: query.get('secret') || '',
  label: query.get('label') || '',
  disableUpgradeCore:
    query.get('disableUpgradeCore') === '1' || query.get('disableUpgradeCore') === 'core',
  disableTunMode: query.get('disableTunMode') === '1' || query.get('disableTunMode') === 'tun',
})

export const getBackendFromUrl = () => {
  const query = getUrlQuery()

  if (!query.has('hostname')) return null

  return getBackendFromQuery(query, query.get('hostname') as string, query.get('port') as string)
}

export const getOriginBackend = () => {
  const { protocol, hostname, port } = window.location

  if (protocol !== 'http:' && protocol !== 'https:') return null

  return {
    ...getBackendFromQuery(getUrlQuery(), hostname, port || (protocol === 'https:' ? '443' : '80')),
    protocol: protocol.slice(0, -1),
  }
}
