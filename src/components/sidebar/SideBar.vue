<template>
  <aside
    class="sidebar workspace-sidebar"
    :class="{ 'workspace-sidebar-compact': compact }"
  >
    <div class="workspace-brand">
      <span class="desire-wordmark">{{ iconOnly ? 'D' : 'Desire' }}</span>
    </div>
    <NavMenu
      class="workspace-sidebar-nav"
      :items="navItems"
      :active-key="activeRouteName"
      :collapsed="iconOnly"
      :stacked="compact"
      :aria-label="$t('mainNavigation')"
    />
    <template v-if="!compact">
      <template v-if="collapsed">
        <VerticalInfos v-if="showStatisticsWhenSidebarCollapsed">
          <SidebarButtons vertical />
        </VerticalInfos>
        <SidebarButtons
          v-else
          vertical
        />
      </template>
      <template v-else>
        <OverviewCarousel />
        <CommonSidebar class="base-container" />
      </template>
    </template>
  </aside>
</template>

<script setup lang="ts">
import NavMenu, { type NavMenuItem } from '@/components/common/NavMenu.vue'
import CommonSidebar from '@/components/sidebar/CommonCtrl.vue'
import { ROUTE_ICON_MAP } from '@/constant'
import { renderRoutes } from '@/helper'
import { showStatisticsWhenSidebarCollapsed } from '@/store/settings'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import OverviewCarousel from './OverviewCarousel.vue'
import SidebarButtons from './SidebarButtons.vue'
import VerticalInfos from './VerticalInfos.vue'

const props = defineProps<{ compact: boolean; collapsed: boolean }>()
const { t } = useI18n()
const route = useRoute()
const iconOnly = computed(() => props.compact || props.collapsed)
const activeRouteName = computed(() => (typeof route.name === 'string' ? route.name : undefined))
const navItems = computed<NavMenuItem[]>(() =>
  renderRoutes.value.map((name) => ({
    key: name,
    label: t(name),
    icon: ROUTE_ICON_MAP[name],
    to: { name },
  })),
)
</script>
