<template>
  <div
    class="ctrls-bar workspace-toolbar sticky top-0 z-30 shrink-0"
    :class="{ 'ctrls-bar-solid': solid }"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
defineProps<{ solid?: boolean }>()
</script>
