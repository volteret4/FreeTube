<template>
  <span
    v-if="badges.length > 0"
    class="pluginChannelBadges"
  >
    <span
      v-for="badge in badges"
      :key="badge.plugin"
      class="pluginChannelBadge"
      :title="badge.title ?? badge.plugin"
    >{{ badge.text }}</span>
  </span>
</template>

<script setup>
import { ref, watch } from 'vue'

import { pluginDataVersion, requestChannelBadges } from '../../helpers/plugins'

/**
 * Text that plugins show next to a channel (fork addition, see src/main/plugins.js)
 */
const props = defineProps({
  channelId: {
    type: String,
    required: true
  },
  channelName: {
    type: String,
    default: ''
  },
})

/** @type {import('vue').Ref<{ plugin: string, text: string, title?: string }[]>} */
const badges = ref([])

watch([() => props.channelId, pluginDataVersion], async () => {
  const channelId = props.channelId
  const result = await requestChannelBadges(channelId, props.channelName)
  if (channelId === props.channelId) {
    badges.value = result
  }
}, { immediate: true })
</script>

<style scoped>
.pluginChannelBadges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pluginChannelBadge {
  padding-block: 1px;
  padding-inline: 8px;
  border-radius: 10px;
  background-color: var(--secondary-card-bg-color);
  color: var(--primary-text-color);
  font-size: 12px;
  white-space: nowrap;
}
</style>
