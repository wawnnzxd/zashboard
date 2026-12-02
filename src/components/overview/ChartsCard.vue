<template>
  <div class="charts-card base-container w-full p-4">
    <h2 class="overview-card-heading">{{ $t('liveTraffic') }}</h2>
    <div class="charts-card-grid grid grid-cols-2 gap-2 md:gap-3">
      <div class="telemetry-cell flex min-w-0 flex-col gap-1 rounded-lg px-3 py-2.5">
        <div class="telemetry-label">
          {{ $t('download') }}
        </div>
        <div class="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
          <span class="telemetry-number tabular-nums">{{ dlSpeedParts.value }}</span>
          <span class="telemetry-caption whitespace-nowrap">{{ dlSpeedParts.unit }}/s</span>
        </div>
        <div class="mt-1 h-12">
          <SparklineChart
            :data="downloadSpeedHistory"
            :y-axis-floor="60000"
            :window-seconds="timeSaved"
            :name="t('download')"
            :label-formatter="speedLabelFormatter"
            :tooltip-formatter="speedTooltipFormatter"
          />
        </div>
        <div class="telemetry-caption">{{ $t('total') }} {{ dlTotalStr }}</div>
      </div>

      <div class="telemetry-cell flex min-w-0 flex-col gap-1 rounded-lg px-3 py-2.5">
        <div class="telemetry-label">
          {{ $t('upload') }}
        </div>
        <div class="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
          <span class="telemetry-number tabular-nums">{{ ulSpeedParts.value }}</span>
          <span class="telemetry-caption whitespace-nowrap">{{ ulSpeedParts.unit }}/s</span>
        </div>
        <div class="mt-1 h-12">
          <SparklineChart
            :data="uploadSpeedHistory"
            :y-axis-floor="60000"
            :window-seconds="timeSaved"
            color="secondary"
            :name="t('upload')"
            :label-formatter="speedLabelFormatter"
            :tooltip-formatter="speedTooltipFormatter"
          />
        </div>
        <div class="telemetry-caption">{{ $t('total') }} {{ ulTotalStr }}</div>
      </div>

      <div
        class="charts-card-connections telemetry-cell col-span-2 flex min-w-0 flex-col gap-1 rounded-lg px-3 py-2.5"
      >
        <div class="telemetry-label">
          {{ $t('connections') }}
        </div>
        <div class="telemetry-number tabular-nums">
          {{ connectionCount }}
        </div>
        <div class="mt-1 h-12">
          <SparklineChart
            :data="connectionsHistory"
            :y-axis-floor="10"
            :window-seconds="timeSaved"
            :name="t('connections')"
            :label-formatter="connLabelFormatter"
            :tooltip-formatter="connTooltipFormatter"
          />
        </div>
        <div class="telemetry-caption flex items-center justify-between gap-2">
          <span>{{ $t('memoryUsage') }} {{ memoryStr }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { activeConnections, downloadTotal, uploadTotal } from '@/assembly/connections'
import {
  connectionsHistory,
  downloadSpeed,
  downloadSpeedHistory,
  memory,
  timeSaved,
  uploadSpeed,
  uploadSpeedHistory,
} from '@/assembly/overview'
import {
  formatHistoryTooltipParam,
  formatTimeSeriesTooltipParam,
} from '@/components/charts/chart-tooltip'
import type { ChartTooltipParam } from '@/components/charts/chart-types'
import { prettyBytesHelper } from '@/helper/utils'
import { computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'

const SparklineChart = defineAsyncComponent(() => import('@/components/charts/SparklineChart.vue'))

const { t } = useI18n()

const splitBytes = (bytes: number) => {
  const str = prettyBytesHelper(bytes, { binary: false })
  const match = str.match(/^([\d.]+)\s*(.*)$/)
  return match ? { value: match[1], unit: match[2] } : { value: str, unit: '' }
}

const ulSpeedParts = computed(() => splitBytes(uploadSpeed.value))
const dlSpeedParts = computed(() => splitBytes(downloadSpeed.value))
const ulTotalStr = computed(() => prettyBytesHelper(uploadTotal.value))
const dlTotalStr = computed(() => prettyBytesHelper(downloadTotal.value))
const connectionCount = computed(() => activeConnections.value.length)
const memoryStr = computed(() => prettyBytesHelper(memory.value, { binary: true }))

const speedLabelFormatter = (value: number) => {
  return `${prettyBytesHelper(value, { maximumFractionDigits: 0, binary: false })}/s`
}

const speedTooltipFormatter = (value: ChartTooltipParam[]) => {
  return value
    .map((item) => formatHistoryTooltipParam(item, { binary: false, suffix: '/s' }))
    .join('')
}

const connLabelFormatter = (value: number) => {
  return `${value}`
}

const connTooltipFormatter = (value: ChartTooltipParam[]) => {
  return value.map((item) => formatTimeSeriesTooltipParam(item, String)).join('\n')
}
</script>

<style scoped>
.charts-card {
  container-type: inline-size;
}

.telemetry-cell {
  border: 1px solid var(--workspace-line);
  background: var(--workspace-canvas);
}

.telemetry-number {
  color: var(--color-base-content);
  font-size: clamp(1.4rem, 4.8cqi, 2.1rem);
  font-weight: 670;
  line-height: 1.15;
  letter-spacing: -0.035em;
}

.telemetry-label,
.telemetry-caption {
  color: var(--workspace-muted);
  font-size: 0.75rem;
}

.telemetry-label {
  font-weight: 650;
}

@container (min-width: 520px) {
  .charts-card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .charts-card-connections {
    grid-column: span 1 / span 1;
  }
}
</style>
