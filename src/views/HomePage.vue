<template>
  <div class="home-page">
    <a
      href="#workspace-content"
      class="workspace-skip"
      @click.prevent="pageRef?.focus()"
    >
      {{ $t('skipToContent') }}
    </a>
    <SideBar
      v-if="hasSideNavigation"
      :compact="!hasFullSidebar"
      :collapsed="isSidebarCollapsed"
    />

    <div class="workspace">
      <header class="workspace-header">
        <h1 class="workspace-title">{{ $t(String(route.name)) }}</h1>
        <button
          v-if="activeBackend"
          type="button"
          class="workspace-backend"
          :aria-label="$t('manageBackends') + ' · ' + backendLabel"
          :title="$t('manageBackends')"
          @click="openBackendManager()"
        >
          <BackendStatusDot
            :status="backendStatus"
            :show-latency="false"
          />
          <span class="truncate">{{ backendLabel }}</span>
          <ChevronUpDownIcon
            class="size-4 shrink-0"
            aria-hidden="true"
          />
        </button>
      </header>

      <RouterView v-slot="{ Component, route: pageRoute }">
        <div
          ref="swiperRef"
          class="workspace-view"
        >
          <main
            id="workspace-content"
            ref="pageRef"
            tabindex="-1"
            class="workspace-content"
          >
            <Transition
              :name="pageTransitionName"
              :mode="pageTransitionMode"
              @before-leave="onPageBeforeLeave"
            >
              <Component
                :is="Component"
                :data-workspace-page="pageRoute.name"
              />
            </Transition>
          </main>
        </div>
      </RouterView>

      <nav
        v-if="!hasSideNavigation"
        class="tab-bar workspace-bottom-nav"
        :aria-label="$t('mainNavigation')"
      >
        <RouterLink
          v-for="name in mobileRoutes"
          :key="name"
          :to="{ name }"
          replace
          class="workspace-tab"
        >
          <component
            :is="ROUTE_ICON_MAP[name]"
            class="size-5 shrink-0"
            aria-hidden="true"
          />
          <span class="workspace-tab-label">{{ $t(name) }}</span>
        </RouterLink>
        <button
          v-if="overflowRoutes.length"
          type="button"
          class="workspace-tab"
          aria-haspopup="dialog"
          :aria-expanded="moreOpen"
          :data-route-active="overflowRouteActive || undefined"
          @click="moreOpen = true"
        >
          <EllipsisHorizontalIcon
            class="size-5 shrink-0"
            aria-hidden="true"
          />
          <span class="workspace-tab-label">{{ $t('morePages') }}</span>
        </button>
      </nav>
      <DialogWrapper
        v-model="moreOpen"
        :title="$t('morePages')"
      >
        <nav
          class="workspace-more-nav"
          :aria-label="$t('morePages')"
        >
          <RouterLink
            v-for="name in overflowRoutes"
            :key="name"
            :to="{ name }"
            replace
            class="workspace-more-item"
            @click="moreOpen = false"
          >
            <component
              :is="ROUTE_ICON_MAP[name]"
              class="size-5 shrink-0"
              aria-hidden="true"
            />
            {{ $t(name) }}
          </RouterLink>
        </nav>
      </DialogWrapper>
    </div>
  </div>
</template>

<script setup lang="ts">
import { isBackendAvailable } from '@/assembly/probe'
import { startBackendSession } from '@/assembly/session'
import SideBar from '@/components/sidebar/SideBar.vue'
import { checkUIUpdate } from '@/assembly/version'
import { pageTransitionMode, pageTransitionName } from '@/helper/page-transition'
import { useSwipeRouter } from '@/composables/use-swipe-router'
import { ROUTE_ICON_MAP, ROUTE_NAME } from '@/constant'
import { renderRoutes } from '@/helper'
import { getLabelFromBackend } from '@/helper/utils'
import { fetchProxies } from '@/assembly/proxies'
import { isSidebarCollapsed } from '@/store/settings'
import { activeBackend, activeUuid, openBackendManager } from '@/store/setup'
import { useDocumentVisibility, useMediaQuery } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { EllipsisHorizontalIcon, ChevronUpDownIcon } from '@heroicons/vue/24/outline'
import BackendStatusDot from '@/components/common/BackendStatusDot.vue'
import DialogWrapper from '@/components/common/DialogWrapper.vue'
import { backendProbe } from '@/assembly/version'

const route = useRoute()
const { swiperRef, pageRef, onPageBeforeLeave } = useSwipeRouter()
const hasSideNavigation = useMediaQuery(
  '(min-width: 600px), (min-width: 520px) and (max-height: 480px) and (orientation: landscape)',
)
const hasFullSidebar = useMediaQuery('(min-width: 1120px)')
const moreOpen = ref(false)
const mobileRoutes = computed(() =>
  renderRoutes.value.length > 5
    ? renderRoutes.value.filter((name) => name !== ROUTE_NAME.rules && name !== ROUTE_NAME.logs)
    : renderRoutes.value,
)
const overflowRoutes = computed(() =>
  renderRoutes.value.filter((name) => !mobileRoutes.value.includes(name)),
)
const overflowRouteActive = computed(() => overflowRoutes.value.some((name) => name === route.name))
const backendLabel = computed(() =>
  activeBackend.value ? getLabelFromBackend(activeBackend.value) : '',
)
const backendStatus = computed(() => {
  const sample = backendProbe.value
  if (!sample || sample.uuid !== activeUuid.value) return 'idle'
  if (sample.status === 'connected') return 'online'
  return sample.status === 'failed' ? 'offline' : 'checking'
})

watch([hasSideNavigation, () => route.name], () => {
  moreOpen.value = false
})

const documentVisible = useDocumentVisibility()

watch(
  documentVisible,
  async () => {
    if (!activeBackend.value || documentVisible.value !== 'visible') return

    const uuid = activeBackend.value.uuid

    if (await isBackendAvailable(activeBackend.value)) return
    if (uuid === activeUuid.value) startBackendSession()
  },
  {
    immediate: true,
  },
)

watch(documentVisible, () => {
  if (documentVisible.value !== 'visible') return
  // 回前台补拉走 in-flight 去重 + 新鲜窗口,不再每次全量重下 MB 级代理数据
  fetchProxies({ maxAge: 5000 })
})

checkUIUpdate()
</script>

<style>
.slide-right-enter-active,
.slide-right-leave-active,
.slide-left-enter-active,
.slide-left-leave-active {
  transition: transform var(--page-transition-duration) var(--page-transition-ease);
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  will-change: transform;
  backface-visibility: hidden;
}

.slide-left-enter-from {
  transform: translateX(calc(100% + var(--swipe-offset, 0px)));
}
.slide-left-enter-to {
  transform: translateX(0);
}
.slide-left-leave-from {
  transform: translateX(var(--swipe-offset, 0px));
}
.slide-left-leave-to {
  transform: translateX(-100%);
}

.slide-right-enter-from {
  transform: translateX(calc(-100% + var(--swipe-offset, 0px)));
}
.slide-right-enter-to {
  transform: translateX(0);
}
.slide-right-leave-from {
  transform: translateX(var(--swipe-offset, 0px));
}
.slide-right-leave-to {
  transform: translateX(100%);
}

.page-enter-active,
.page-leave-active {
  transition: opacity 0.2s ease-in-out;
  will-change: opacity;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}

.custom-background :is(.page-enter-active, .page-leave-active) {
  transition: none;
  will-change: auto;
}
.custom-background :is(.page-enter-from, .page-leave-to) {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .slide-right-enter-active,
  .slide-right-leave-active,
  .slide-left-enter-active,
  .slide-left-leave-active,
  .page-enter-active,
  .page-leave-active {
    transition-duration: 0.01ms;
  }
}
</style>
