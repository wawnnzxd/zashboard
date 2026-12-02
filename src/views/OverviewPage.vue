<template>
  <div class="flex size-full min-h-0 flex-col overflow-hidden">
    <OverviewCtrl />
    <div class="overview-scroll min-h-0 flex-1 overflow-y-auto">
      <div class="workspace-page-body overview-grid">
        <component
          v-for="item in visibleCards"
          :key="item.card"
          :is="cardComponents[item.card]"
          :class="{ 'overview-grid-full': fullWidthCards.has(item.card) }"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import OverviewCtrl from '@/components/controls/OverviewCtrl.vue'
import ChartsCard from '@/components/overview/ChartsCard.vue'
import ConnectionHistory from '@/components/overview/ConnectionHistory.vue'
import HonkStatsCard from '@/components/overview/HonkStatsCard.vue'
import NetworkCard from '@/components/overview/NetworkCard.vue'
import ProviderTrafficOverview from '@/components/overview/ProviderTrafficOverview.vue'
import RuleHitCountCard from '@/components/overview/RuleHitCountCard.vue'
import TopologyCharts from '@/components/overview/TopologyCharts.vue'
import { overviewCardOrder } from '@/store/settings'
import type { Component } from 'vue'
import { computed, defineAsyncComponent } from 'vue'

const fullWidthCards = new Set(['ChartsCard', 'NetworkCard', 'TopologyCharts', 'EarthGlobeCard'])
const visibleCards = computed(() => {
  return overviewCardOrder.value.filter((card) => card.visible)
})

const cardComponents: Record<string, Component> = {
  ChartsCard,
  NetworkCard,
  ProviderTrafficOverview,
  TopologyCharts,
  EarthGlobeCard: defineAsyncComponent(() => import('@/components/overview/EarthGlobeCard.vue')),
  ConnectionHistory,
  RuleHitCountCard,
  HonkStatsCard,
}
</script>

<style scoped>
.overview-scroll {
  container-type: inline-size;
}

.overview-grid {
  display: grid;
  max-width: 110rem;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 1rem;
  margin-inline: auto;
}

.overview-grid > :deep(*) {
  min-width: 0;
}

@container (min-width: 720px) {
  .overview-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .overview-grid-full {
    grid-column: 1 / -1;
  }
}
</style>
