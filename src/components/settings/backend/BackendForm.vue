<template>
  <div class="backend-form flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <label class="text-sm">{{ $t('backendType') }}</label>
      <SegmentedControl
        block
        :model-value="model.type"
        :options="backendTypeOptions"
        @update:model-value="setBackendType($event as BackendType)"
      />
    </div>

    <div class="backend-form-address">
      <div class="backend-form-protocol flex min-w-0 flex-col gap-1">
        <label
          :for="formId + 'protocol'"
          class="text-sm"
          >{{ $t('protocol') }}</label
        >
        <SelectInput
          :id="formId + 'protocol'"
          :aria-label="$t('protocol')"
          class="select select-sm w-full"
          v-model="model.protocol"
          :options="[
            { value: 'http', label: 'HTTP' },
            { value: 'https', label: 'HTTPS' },
          ]"
        />
      </div>
      <div class="backend-form-host flex min-w-0 flex-col gap-1">
        <label
          :for="formId + 'host'"
          class="text-sm"
          >{{ $t('host') }}</label
        >
        <TextInput
          class="w-full"
          name="username"
          autocomplete="username"
          :input-id="formId + 'host'"
          v-model="model.host"
          placeholder="127.0.0.1"
        />
      </div>
      <div class="backend-form-port flex min-w-0 flex-col gap-1">
        <label
          :for="formId + 'port'"
          class="text-sm"
          >{{ $t('port') }}</label
        >
        <TextInput
          class="w-full"
          :input-id="formId + 'port'"
          v-model="model.port"
          placeholder="9090"
        />
      </div>
    </div>

    <div class="flex flex-col gap-1">
      <label
        :for="formId + 'secondaryPath'"
        class="flex items-center gap-1 text-sm"
      >
        <span>{{ $t('secondaryPath') }} ({{ $t('optional') }})</span>
        <span
          class="tooltip flex-none"
          :data-tip="$t('secondaryPathTip')"
        >
          <QuestionMarkCircleIcon class="h-4 w-4" />
        </span>
      </label>
      <TextInput
        class="w-full"
        :input-id="formId + 'secondaryPath'"
        v-model="model.secondaryPath"
      />
    </div>
    <div class="flex flex-col gap-1">
      <label
        :for="formId + 'label'"
        class="text-sm"
        >{{ $t('label') }}</label
      >
      <TextInput
        class="w-full"
        :input-id="formId + 'label'"
        v-model="model.label"
      />
    </div>

    <div
      v-if="isPasswordMode"
      class="flex flex-col gap-1"
    >
      <label
        :for="formId + 'username'"
        class="text-sm"
        >{{ $t('username') }}</label
      >
      <TextInput
        class="w-full"
        :input-id="formId + 'username'"
        v-model="username"
      />
    </div>

    <div class="flex flex-col gap-1">
      <label
        :for="formId + 'password'"
        class="text-sm"
        >{{ isDae && !isPasswordMode ? $t('token') : $t('password') }}</label
      >
      <input
        :id="formId + 'password'"
        type="password"
        class="input input-sm w-full"
        autocomplete="current-password"
        v-model="model.password"
      />
      <span
        v-if="isPasswordMode && setupRequired"
        class="text-base-content/60 text-xs"
      >
        {{ $t('daeSetupRequiredTip') }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import SegmentedControl from '@/components/common/SegmentedControl.vue'
import SelectInput from '@/components/common/SelectInput.vue'
import TextInput from '@/components/common/TextInput.vue'
import { fetchDaeDiscovery } from '@/api/dae-auth'
import type { Backend, BackendType, DaeAuthMode } from '@/types'
import { QuestionMarkCircleIcon } from '@heroicons/vue/24/outline'
import { watchDebounced } from '@vueuse/core'
import { computed, ref, useId } from 'vue'

const formId = useId()
const model = defineModel<Omit<Backend, 'uuid'>>({ required: true })

const backendTypeOptions = [
  { value: 'clash' as BackendType, label: 'Clash' },
  { value: 'dae' as BackendType, label: 'dae' },
]

const isDae = computed(() => model.value.type === 'dae')

const authMode = ref<DaeAuthMode | ''>('')
const setupRequired = ref(false)

const isPasswordMode = computed(
  () => isDae.value && (authMode.value === 'password' || !!model.value.username),
)

const username = computed({
  get: () => model.value.username ?? '',
  set: (value: string) => {
    if (value.trim()) model.value.username = value.trim()
    else delete model.value.username
  },
})

let discoveryGeneration = 0

watchDebounced(
  () => [
    model.value.type,
    model.value.protocol,
    model.value.host,
    model.value.port,
    model.value.secondaryPath,
  ],
  async () => {
    const generation = ++discoveryGeneration

    authMode.value = ''
    setupRequired.value = false

    if (!isDae.value) delete model.value.username
    if (!isDae.value || !model.value.host || !model.value.port) return

    try {
      const { auth } = await fetchDaeDiscovery(model.value)

      if (generation !== discoveryGeneration) return

      authMode.value = auth.mode
      setupRequired.value = auth.setup_required

      if (auth.mode === 'token') delete model.value.username
    } catch {}
  },
  { debounce: 400, immediate: true },
)

const setBackendType = (type: BackendType) => {
  model.value = { ...model.value, type }
}
</script>
