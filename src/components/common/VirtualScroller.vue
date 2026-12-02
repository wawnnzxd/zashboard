<template>
  <div
    ref="parentRef"
    class="flex min-h-0 w-full flex-1 flex-col overflow-y-auto"
  >
    <div
      :style="{
        height: `${totalSize}px`,
      }"
      class="relative w-full shrink-0"
      v-if="visibleData.length > 0"
    >
      <div
        :class="['absolute inset-x-[var(--workspace-gutter)] top-0', contentClass]"
        :style="{
          transform: `translateY(${virtualRows[0]?.start ?? 0}px)`,
        }"
      >
        <div
          v-for="row in virtualRows"
          :key="row.key.toString()"
          :data-index="row.index"
          :ref="(ref) => measureElement(ref as Element | null)"
          class="pb-2"
        >
          <div class="base-container">
            <slot
              :item="visibleData[row.index]"
              :index="row.index"
            />
          </div>
        </div>
      </div>
    </div>
    <div
      v-else
      class="workspace-empty base-container flex-row p-3 text-sm"
    >
      {{ $t('noData') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVirtualizer } from '@tanstack/vue-virtual'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'

const parentRef = ref<HTMLElement | null>(null)
const props = withDefaults(
  defineProps<{
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: any[]
    size?: number
    overscan?: number
    contentClass?: string
    deferUpdatesWhileScrolling?: boolean
    // 行身份键(如日志 seq):头部插入型列表必须传,否则 index 键使全部可见行随平移重渲染
    getItemKey?: (item: unknown, index: number) => string | number
    // 已经永久离开数据源的行的上界(数值 key):小于它的测量值可以安全丢弃。
    // 必须取自**未过滤**的数据源 —— 用过滤后的 data 推这个界,会把「还在缓冲区、
    // 只是当前被过滤掉」的行的测量值一并删掉,清空过滤词那一瞬这些行全部回落到
    // 估计值、可见跳动。不传就完全不修剪(等于现状)。
    minAliveKey?: number
  }>(),
  {
    data: () => [],
    size: 64,
    overscan: 8,
    contentClass: '',
    deferUpdatesWhileScrolling: false,
    getItemKey: undefined,
    minAliveKey: undefined,
  },
)

const visibleData = shallowRef(props.data)
const virtualOptions = computed(() => {
  return {
    count: visibleData.value.length,
    getScrollElement: () => parentRef.value,
    estimateSize: () => props.size,
    overscan: props.overscan,
    paddingStart: 12,
    paddingEnd: 12,
    ...(props.getItemKey
      ? { getItemKey: (index: number) => props.getItemKey!(visibleData.value[index], index) }
      : {}),
  }
})

const rowVirtualizer = useVirtualizer(virtualOptions)

watch([() => props.data, () => rowVirtualizer.value.isScrolling], ([next, scrolling]) => {
  // Keep the virtual rows stable while a finger or inertia is moving the list.
  if (!props.deferUpdatesWhileScrolling || !scrolling) visibleData.value = next
})
const virtualRows = computed(() => rowVirtualizer.value.getVirtualItems())
const totalSize = computed(() => rowVirtualizer.value.getTotalSize())
// virtual-core 的 itemSizeCache 按 getItemKey 存,库里没有任何删除路径:日志用 seq 做键,
// 会话内只增不减。阈值取「上次修剪后又长了 PRUNE_SLACK 条」而不是按 data.length 取倍数 ——
// 开着过滤词时 data.length 可能只剩几条,倍数阈值会让每次 flush 都全量扫一遍缓存。
const PRUNE_SLACK = 512
let sizeCacheCeiling = PRUNE_SLACK
const pruneSizeCache = () => {
  const minAliveKey = props.minAliveKey

  if (minAliveKey === undefined) {
    return
  }

  const cache = rowVirtualizer.value.itemSizeCache

  if (cache.size <= sizeCacheCeiling) {
    return
  }

  for (const key of cache.keys()) {
    if (typeof key === 'number' && key < minAliveKey) {
      cache.delete(key)
    }
  }
  sizeCacheCeiling = cache.size + PRUNE_SLACK
}

const measureElement = (el: Element | null) => {
  if (!el) {
    return
  }

  // 延到 nextTick 是等本帧样式落定再量;但那一刻元素可能已经被卸载,
  // 而 virtual-core 对已卸载元素量到的是 offsetHeight = 0,并且会把 0 写进 itemSizeCache ——
  // 同一个 key 再次挂载时直接读到缓存里的 0,行塌陷且手动测量路径没有自愈机会。
  nextTick(() => {
    if (!el.isConnected) {
      return
    }

    rowVirtualizer.value.measureElement(el)
    pruneSizeCache()
  })

  return undefined
}
</script>
