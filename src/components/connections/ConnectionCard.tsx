import { can } from '@/assembly/backend'
import {
  blockConnectionById,
  disconnectById,
  getConnectionDisplayValue,
} from '@/assembly/connections'
import { useBounceOnVisible } from '@/composables/use-bounce-on-visible'
import { useConnections } from '@/composables/use-connections'
import {
  CONNECTION_TAB_TYPE,
  CONNECTIONS_TABLE_ACCESSOR_KEY,
  PROXY_CHAIN_DIRECTION,
} from '@/constant'
import { getConnectionChains, getConnectionSmartBlock } from '@/helper'
import { notifyRequestError } from '@/helper/request-error'
import {
  connectionFilter,
  connectionTabShow,
  isClosedConnection,
  showClosedOnly,
} from '@/store/connections'
import { connectionCardLines, proxyChainDirection, showFullProxyChain } from '@/store/settings'
import type { Connection } from '@/types'
import {
  ArrowDownIcon,
  ArrowDownTrayIcon,
  ArrowRightCircleIcon,
  ArrowUpIcon,
  ArrowUpTrayIcon,
  InformationCircleIcon,
  NoSymbolIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline'
import { first, last } from 'lodash-es'
import { computed, defineComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import type { JSX } from 'vue/jsx-runtime'
import HighlightText from '../common/HighlightText.vue'
import ProxyName from '../proxies/ProxyName.vue'

// 渲染上下文:每张卡每次 render 只分配这一个对象 + 一个 highlighted 闭包。
// 原实现每次 render 重建 23 键 componentMap(数十个闭包),实际只用其中 6-8 个。
type CardRenderContext = {
  conn: Connection
  chains: string[]
  filter: string
  direction: PROXY_CHAIN_DIRECTION | string
  labels: { close: string; block: string }
  highlighted: (key: CONNECTIONS_TABLE_ACCESSOR_KEY) => JSX.Element
}

const cardRenderers: Record<
  CONNECTIONS_TABLE_ACCESSOR_KEY,
  (ctx: CardRenderContext) => JSX.Element
> = {
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Host]: (ctx) => (
    <span class="text-main w-80 grow truncate">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Host)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Destination]: (ctx) => (
    <span class="w-80 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Destination)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.RemoteAddress]: (ctx) => (
    <span class="w-80 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.RemoteAddress)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.GeoIP]: (ctx) => (
    <span class="w-80 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.GeoIP)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.SourceIP]: (ctx) => (
    <span class="w-40 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.SourceIP)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.SourcePort]: (ctx) => (
    <span class="w-20 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.SourcePort)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.SniffHost]: (ctx) => (
    <span class="w-80 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.SniffHost)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Type]: (ctx) => (
    <span class="w-60 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Type)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Rule]: (ctx) => (
    <span class="w-80 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Rule)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Process]: (ctx) => (
    <span class="w-60 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Process)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Chains]: (ctx) => (
    <span
      class={[
        'flex w-80 grow items-center gap-1 truncate break-all',
        ctx.direction === PROXY_CHAIN_DIRECTION.REVERSE && 'flex-row-reverse justify-end',
      ]}
    >
      {
        <ProxyName
          name={last(ctx.chains)!}
          filter={ctx.filter}
        />
      }
      {last(ctx.chains) !== first(ctx.chains) && (
        <>
          <ArrowRightCircleIcon class="h-4 w-4 shrink-0"></ArrowRightCircleIcon>
          {
            <ProxyName
              name={first(ctx.chains)!}
              filter={ctx.filter}
            />
          }
        </>
      )}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Outbound]: (ctx) => (
    <span class="w-60 grow truncate break-all">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Outbound)}
    </span>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Download]: (ctx) => (
    <div class="mr-1 flex items-center gap-1 text-xs whitespace-nowrap">
      <ArrowDownTrayIcon class="text-success h-3.5 w-3.5 shrink-0" />
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Download)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Upload]: (ctx) => (
    <div class="mr-1 flex items-center gap-1 text-xs whitespace-nowrap">
      <ArrowUpTrayIcon class="text-info h-3.5 w-3.5 shrink-0" />
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.Upload)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.DlSpeed]: (ctx) => (
    <div class="mr-1 flex items-center gap-1 text-xs whitespace-nowrap">
      <ArrowDownIcon class="text-success h-3 w-3 shrink-0 stroke-2" />
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.DlSpeed)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.UlSpeed]: (ctx) => (
    <div class="mr-1 flex items-center gap-1 text-xs whitespace-nowrap">
      <ArrowUpIcon class="text-info h-3 w-3 shrink-0 stroke-2" />
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.UlSpeed)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.ConnectTime]: (ctx) => (
    <div class="whitespace-nowrap">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.ConnectTime)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.DestinationType]: (ctx) => (
    <div class="whitespace-nowrap">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.DestinationType)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.InboundUser]: (ctx) => (
    <div class="whitespace-nowrap">
      {ctx.highlighted(CONNECTIONS_TABLE_ACCESSOR_KEY.InboundUser)}
    </div>
  ),
  [CONNECTIONS_TABLE_ACCESSOR_KEY.Close]: (ctx) => {
    if (!can('connectionsClose')) return <div></div>

    const closeButton = (
      <button
        class="connection-card-control btn btn-circle btn-ghost btn-sm"
        type="button"
        aria-label={ctx.labels.close}
        onClick={(e) => {
          e.stopPropagation()
          disconnectById(ctx.conn.id).catch(notifyRequestError)
        }}
      >
        <XMarkIcon class="h-4 w-4" />
      </button>
    )

    if (getConnectionSmartBlock(ctx.conn) === 'normal') {
      const degradeButton = (
        <button
          class="connection-card-control btn btn-circle btn-ghost btn-sm"
          type="button"
          aria-label={ctx.labels.block}
          onClick={(e) => {
            e.stopPropagation()
            blockConnectionById(ctx.conn.id).catch(notifyRequestError)
          }}
        >
          <NoSymbolIcon class="h-4 w-4" />
        </button>
      )
      return (
        <div class="flex items-center gap-1">
          {degradeButton}
          {closeButton}
        </div>
      )
    }
    return closeButton
  },
}

export default defineComponent<{
  conn: Connection
}>({
  props: {
    conn: Object,
  },
  name: 'ConnectionCard',
  setup(props) {
    const { handlerInfo } = useConnections()
    const { t } = useI18n()
    const labels = computed(() => ({ close: t('close'), block: t('blockConnection') }))

    useBounceOnVisible()

    // Close 键的过滤按依赖缓存,不再每行每拍重跑;
    // 「已关闭」tab 全部行、「全部」tab 中已关闭的行,都不给关闭按钮(关不掉)
    const closeKey = CONNECTIONS_TABLE_ACCESSOR_KEY.Close
    const cardLines = computed(() =>
      connectionCardLines.value
        .map((line) => line.filter((key) => key !== closeKey))
        .filter((line) => line.length),
    )
    const hasClose = computed(() =>
      connectionCardLines.value.some((line) => line.includes(closeKey)),
    )

    return () => {
      const conn = props.conn
      const displayOptions = {
        mode: 'card' as const,
        proxyChainDirection: proxyChainDirection.value,
        showFullProxyChain: showFullProxyChain.value,
      }
      const ctx: CardRenderContext = {
        conn,
        chains: getConnectionChains(conn),
        filter: connectionFilter.value,
        direction: proxyChainDirection.value,
        labels: labels.value,
        highlighted: (key) => (
          <HighlightText
            text={getConnectionDisplayValue(conn, key, displayOptions)}
            filter={ctx.filter}
          />
        ),
      }
      const isClosed = isClosedConnection(conn)
      // 淡化只落在行上，保留根节点 bounce-in 的入场 opacity。
      const dimmed =
        isClosed && connectionTabShow.value === CONNECTION_TAB_TYPE.ALL && !showClosedOnly.value
      const showClose = !isClosed && hasClose.value && can('connectionsClose')

      return (
        <div
          class={['connection-card-row', dimmed && 'opacity-70']}
          data-connection-id={conn.id}
          onClick={() => handlerInfo(conn)}
        >
          <div class="connection-card-lines">
            {cardLines.value.map((line) => (
              <div class="flex min-w-0 items-center gap-1 text-sm">
                {line.map((key) => cardRenderers[key](ctx))}
              </div>
            ))}
          </div>
          <div class="connection-card-actions">
            <button
              type="button"
              class="connection-card-control btn btn-circle btn-ghost btn-sm"
              aria-label={t('connectionDetails')}
              onClick={(event) => {
                event.stopPropagation()
                handlerInfo(conn)
              }}
            >
              <InformationCircleIcon
                class="size-4"
                aria-hidden="true"
              />
            </button>
            {showClose && cardRenderers[closeKey](ctx)}
          </div>
        </div>
      )
    }
  },
})
