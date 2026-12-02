<template>
  <div class="flex min-w-0 items-center gap-2 pb-1">
    <ProxyIcon
      v-if="proxyGroup.icon"
      :icon="proxyGroup.icon"
      :size="28"
      :margin="0"
      class="shrink-0"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <div class="truncate text-base font-semibold">{{ proxyGroup.name }}</div>
      <div class="flex min-w-0 items-center gap-2 text-xs text-[var(--workspace-muted)]">
        <span class="truncate uppercase tabular-nums"
          >{{ proxyGroup.type }} · {{ proxiesCount }}</span
        >
        <ProxyGroupFilter
          v-if="displayContent"
          :group-name="name"
        />
      </div>
      <div class="flex min-w-0 items-center gap-2">
        <VisibilityToggle
          v-if="manageHiddenGroup"
          :hidden="hiddenGroup"
          class="z-10"
          @mouseenter="showVisibilityTip"
          @toggle="handlerGroupToggle"
        />
        <ProxyGroupNow
          :name="proxyGroup.name"
          :mobile="true"
        />
        <span
          v-if="!twoColumnProxyGroup || displayContent"
          class="group-throughput shrink-0 text-xs tabular-nums"
          >{{ prettyBytesHelper(downloadTotal) }}/s</span
        >
      </div>
    </div>
    <LatencyTag
      interactive
      class="bg-base-200 z-10"
      :loading="isLatencyTesting"
      :name="proxyGroup.now"
      :group-name="proxyGroup.name"
      @click.stop="emit('latency-test')"
    />
  </div>
</template>

<script setup lang="ts">
import { hiddenGroupMap } from '@/store/proxies'
import { useKeyboardShortcuts } from '@/composables/use-keyboard'
import { KEYBOARD_SHORTCUT_ACTION } from '@/helper/keyboard'
import { getDownloadSpeedByProxyGroup } from '@/helper/proxy-group-traffic'
import { isHiddenGroup } from '@/helper'
import { proxyMap } from '@/assembly/proxies'
import { useTooltip } from '@/composables/use-tooltip'
import { prettyBytesHelper } from '@/helper/utils'
import { manageHiddenGroup, twoColumnProxyGroup } from '@/store/settings'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import VisibilityToggle from '../common/VisibilityToggle.vue'
import LatencyTag from './LatencyTag.vue'
import ProxyGroupFilter from './ProxyGroupFilter.vue'
import ProxyGroupNow from './ProxyGroupNow.vue'
import ProxyIcon from './ProxyIcon.vue'

const props = defineProps<{
  name: string
  proxiesCount: string
  isLatencyTesting: boolean
  displayContent: boolean
}>()

const emit = defineEmits<{
  'latency-test': []
}>()

const { t } = useI18n()
const { getShortcutKey } = useKeyboardShortcuts()
const { showTip } = useTooltip()
const proxyGroup = computed(() => proxyMap.value[props.name])

const downloadTotal = computed(() => getDownloadSpeedByProxyGroup(props.name))

const hiddenGroup = computed({
  get: () => Boolean(isHiddenGroup(props.name)),
  set: (value: boolean) => {
    hiddenGroupMap.value[props.name] = value
  },
})

const visibilityToggleTip = computed(() => {
  const title = t(hiddenGroup.value ? 'showProxyGroup' : 'hideProxyGroup')
  const shortcut = getShortcutKey(KEYBOARD_SHORTCUT_ACTION.TOGGLE_MANAGE_HIDDEN_GROUP)

  return shortcut ? `${title}\n${t('manageHiddenGroupShortcutTip', { shortcut })}` : title
})

const showVisibilityTip = (e: Event) => {
  showTip(e, visibilityToggleTip.value, {
    delay: [500, 0],
    trigger: 'mouseenter',
    touch: ['hold', 500],
  })
}

const handlerGroupToggle = () => {
  hiddenGroup.value = !hiddenGroup.value
}
</script>
