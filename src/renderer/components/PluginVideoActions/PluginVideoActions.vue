<template>
  <div
    v-if="actions.length > 0"
    class="pluginVideoActions"
    :class="{ compact }"
  >
    <div class="pluginButtons">
      <button
        v-for="action in actions"
        :key="`${action.plugin}/${action.id}`"
        class="pluginButton"
        :class="{ active: isActive(action) }"
        :title="action.label"
        :disabled="busy"
        @click.stop="run(action)"
      >
        <FontAwesomeIcon
          v-if="hasIcon(action.icon)"
          :icon="['fas', action.icon]"
        />
        <span
          v-if="!compact || !hasIcon(action.icon)"
          class="pluginButtonLabel"
        >{{ action.label }}</span>
      </button>
    </div>
    <template v-if="!compact">
      <div
        v-for="extra in extrasWithContent"
        :key="extra.plugin"
        class="pluginExtras"
      >
        <span
          v-if="extra.note"
          class="pluginNote"
        >{{ extra.note }}</span>
        <a
          v-for="link in extra.links ?? []"
          :key="link.url"
          class="pluginLink"
          :href="link.url"
          :title="link.title ?? link.url"
          @click.prevent="openPluginUrl(link.url)"
        >{{ link.label }}</a>
      </div>
    </template>
  </div>
</template>

<script setup>
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { icon as faIcon } from '@fortawesome/fontawesome-svg-core'
import { computed, onMounted, ref, watch } from 'vue'

import { showToast } from '../../helpers/utils'
import {
  getVideoExtras,
  loadPluginList,
  openPluginUrl,
  pluginDataVersion,
  pluginList,
  runVideoAction,
} from '../../helpers/plugins'

/**
 * Buttons declared by plugins for the current video (fork addition, see src/main/plugins.js)
 */
const props = defineProps({
  videoId: {
    type: String,
    required: true
  },
  title: {
    type: String,
    default: ''
  },
  channelId: {
    type: String,
    default: ''
  },
  channelName: {
    type: String,
    default: ''
  },
  /** Icons only, no extra info (mini player) */
  compact: {
    type: Boolean,
    default: false
  },
})

const actions = computed(() => pluginList.value.flatMap(plugin =>
  plugin.videoActions.map(action => ({ ...action, plugin: plugin.name }))
))

const video = computed(() => ({
  videoId: props.videoId,
  title: props.title,
  channelId: props.channelId,
  channelName: props.channelName,
}))

/** @type {import('vue').Ref<{ plugin: string, active?: string[], links?: { label: string, url: string, title?: string }[], note?: string }[]>} */
const extras = ref([])

const extrasWithContent = computed(() => extras.value.filter(extra => extra.note || extra.links?.length > 0))

let requestId = 0

async function refreshExtras() {
  const id = ++requestId
  if (!props.videoId || actions.value.length === 0) {
    extras.value = []
    return
  }

  try {
    const result = await getVideoExtras(video.value)
    // Ignore answers for a previous video
    if (id === requestId) {
      extras.value = result
    }
  } catch (err) {
    console.error(err)
  }
}

onMounted(async () => {
  await loadPluginList()
  refreshExtras()
})

watch([() => props.videoId, () => props.title, pluginDataVersion], refreshExtras)

function isActive(action) {
  return extras.value.some(extra => extra.plugin === action.plugin && extra.active?.includes(action.id))
}

function hasIcon(icon) {
  // Only icons registered in src/renderer/main.js can be shown
  return !!icon && faIcon({ prefix: 'fas', iconName: icon }) != null
}

const busy = ref(false)

async function run(action) {
  busy.value = true
  try {
    const result = await runVideoAction(action.plugin, action.id, video.value)
    if (result?.toast) {
      showToast(result.toast)
    }
  } catch (err) {
    console.error(err)
    showToast(`${action.plugin}: ${err?.message ?? err}`)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="./PluginVideoActions.css" />
