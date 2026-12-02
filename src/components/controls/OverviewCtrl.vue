<template>
  <CtrlsBar>
    <div class="flex items-center justify-between gap-2 p-2">
      <BackendVersion />
      <button
        type="button"
        class="btn btn-sm"
        @click="showCardSettingsDialog = true"
      >
        <Cog6ToothIcon
          class="size-4"
          aria-hidden="true"
        />
        {{ $t('overviewCardSettings') }}
      </button>
    </div>
    <OverviewCardSettingsDialog v-model="showCardSettingsDialog" />
  </CtrlsBar>
</template>

<script setup lang="ts">
import BackendVersion from '@/components/common/BackendVersion.vue'
import OverviewCardSettingsDialog from '@/components/overview/OverviewCardSettingsDialog.vue'
import { Cog6ToothIcon } from '@heroicons/vue/24/outline'
import { ref } from 'vue'
import CtrlsBar from '../common/CtrlsBar.vue'

const showCardSettingsDialog = ref(false)
</script>
