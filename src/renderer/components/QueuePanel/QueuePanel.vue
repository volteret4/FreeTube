<template>
  <aside
    class="queuePanel"
    :class="{ collapsed }"
    :aria-label="t('Queue.Queue')"
  >
    <div
      v-if="collapsed"
      class="collapsedBar"
      role="button"
      tabindex="0"
      :title="t('Queue.Show queue')"
      @click="toggleCollapsed"
      @keydown.enter.prevent="toggleCollapsed"
      @keydown.space.prevent="toggleCollapsed"
    >
      <FontAwesomeIcon
        :icon="['fas', 'angle-left']"
        class="collapsedIcon"
      />
      <FontAwesomeIcon
        :icon="['fas', 'list-ol']"
        class="collapsedIcon"
      />
      <span
        v-if="videos.length > 0"
        class="count"
      >{{ videos.length }}</span>
    </div>
    <template v-else>
      <div class="header">
        <button
          class="headerButton"
          :title="t('Queue.Hide queue')"
          @click="toggleCollapsed"
        >
          <FontAwesomeIcon :icon="['fas', 'angle-right']" />
        </button>
        <h3 class="title">
          {{ t('Queue.Queue') }}
          <span class="count">{{ videos.length }}</span>
        </h3>
        <button
          class="headerButton"
          :title="t('Queue.Play queue')"
          :disabled="videos.length === 0"
          @click="playFrom(0)"
        >
          <FontAwesomeIcon :icon="['fas', 'play']" />
        </button>
        <button
          class="headerButton"
          :title="t('Queue.Clear queue')"
          :disabled="videos.length === 0"
          @click="handleClear"
        >
          <FontAwesomeIcon :icon="['fas', 'trash']" />
        </button>
      </div>
      <p
        v-if="videos.length === 0"
        class="empty"
      >
        {{ t('Queue.Empty') }}
      </p>
      <ol
        v-else
        class="items"
      >
        <li
          v-for="(video, index) in videos"
          :key="video.playlistItemId ?? video.videoId"
          class="item"
          :class="{ current: isCurrent(video) }"
        >
          <RouterLink
            class="itemLink"
            :to="watchLink(video)"
            :title="video.title"
          >
            <span class="index">
              <FontAwesomeIcon
                v-if="isCurrent(video)"
                :icon="['fas', 'play']"
              />
              <template v-else>{{ index + 1 }}</template>
            </span>
            <span class="thumbnailWrapper">
              <img
                class="thumbnail"
                :src="thumbnailUrl(video.videoId)"
                alt=""
                loading="lazy"
              >
              <span
                v-if="video.lengthSeconds > 0"
                class="duration"
              >{{ formatDurationAsTimestamp(video.lengthSeconds) }}</span>
            </span>
            <span class="text">
              <span class="videoTitle">{{ video.title }}</span>
              <span class="author">{{ video.author }}</span>
            </span>
          </RouterLink>
          <span class="itemButtons">
            <button
              class="itemButton"
              :title="t('User Playlists.Move Video Up')"
              :disabled="index === 0"
              @click="moveInQueue(index, index - 1)"
            >
              <FontAwesomeIcon :icon="['fas', 'arrow-up']" />
            </button>
            <button
              class="itemButton"
              :title="t('User Playlists.Move Video Down')"
              :disabled="index === videos.length - 1"
              @click="moveInQueue(index, index + 1)"
            >
              <FontAwesomeIcon :icon="['fas', 'arrow-down']" />
            </button>
            <button
              class="itemButton"
              :title="t('Queue.Remove from queue')"
              @click="removeFromQueue(video.videoId, video.playlistItemId)"
            >
              <FontAwesomeIcon :icon="['fas', 'xmark']" />
            </button>
          </span>
        </li>
      </ol>
    </template>
  </aside>
</template>

<script setup>
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import store from '../../store/index'
import { formatDurationAsTimestamp } from '../../helpers/utils'
import {
  QUEUE_PLAYLIST_ID,
  clearQueue,
  getQueuePlaylist,
  moveInQueue,
  removeFromQueue,
} from '../../helpers/queue'

const COLLAPSED_KEY = 'ftQueuePanelCollapsed'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const collapsed = ref(localStorage.getItem(COLLAPSED_KEY) === 'true')

function toggleCollapsed() {
  collapsed.value = !collapsed.value
  localStorage.setItem(COLLAPSED_KEY, String(collapsed.value))
}

const videos = computed(() => {
  // Touch the playlists array so the computed reacts to added/removed playlists
  store.getters.getAllPlaylists // eslint-disable-line no-unused-expressions
  return getQueuePlaylist()?.videos ?? []
})

const backendPreference = computed(() => store.getters.getBackendPreference)
const currentInvidiousInstanceUrl = computed(() => store.getters.getCurrentInvidiousInstanceUrl)

function thumbnailUrl(videoId) {
  const baseUrl = backendPreference.value === 'invidious'
    ? currentInvidiousInstanceUrl.value
    : 'https://i.ytimg.com'
  return `${baseUrl}/vi/${videoId}/mqdefault.jpg`
}

function watchLink(video) {
  const query = {
    playlistId: QUEUE_PLAYLIST_ID,
    playlistType: 'user',
  }
  if (video.playlistItemId) {
    query.playlistItemId = video.playlistItemId
  }
  return { path: `/watch/${video.videoId}`, query }
}

function isCurrent(video) {
  if (!route.path.startsWith('/watch/') || route.params.id !== video.videoId) { return false }
  if (route.query.playlistId !== QUEUE_PLAYLIST_ID) { return false }
  return !route.query.playlistItemId || route.query.playlistItemId === video.playlistItemId
}

function playFrom(index) {
  const video = videos.value[index]
  if (video) {
    router.push(watchLink(video))
  }
}

function handleClear() {
  if (window.confirm(t('Queue.Clear queue confirm'))) {
    clearQueue()
  }
}
</script>

<style scoped src="./QueuePanel.css" />
