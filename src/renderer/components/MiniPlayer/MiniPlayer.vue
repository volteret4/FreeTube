<template>
  <div
    class="miniPlayer"
    :class="{
      active: miniPlayerState.active,
      docked: isDocked,
      floating: !isDocked,
    }"
    :aria-hidden="!miniPlayerState.active"
    :aria-label="t('Queue.Now playing')"
    role="region"
  >
    <div class="miniVideo">
      <!-- The watch page teleports its video player here -->
      <div
        :id="MINI_PLAYER_SLOT_ID"
        ref="slot"
        class="miniPlayerSlot"
      />
      <button
        class="miniOverlay"
        :title="t('Queue.Go to video')"
        tabindex="-1"
        @click="goToVideo"
      >
        <FontAwesomeIcon
          :icon="['fas', 'expand']"
          class="miniOverlayIcon"
        />
      </button>
      <PluginVideoActions
        v-if="miniPlayerState.active && miniPlayerState.videoId"
        class="miniPluginActions"
        :video-id="miniPlayerState.videoId"
        :title="miniPlayerState.title"
        :channel-id="miniPlayerState.authorId"
        :channel-name="miniPlayerState.author"
        compact
      />
    </div>
    <div class="miniBar">
      <RouterLink
        v-if="miniPlayerState.route"
        class="miniText"
        :to="miniPlayerState.route"
        :title="t('Queue.Go to video')"
      >
        <span class="miniTitle">{{ miniPlayerState.title }}</span>
        <span class="miniAuthor">{{ miniPlayerState.author }}</span>
      </RouterLink>
      <span class="miniButtons">
        <button
          v-if="miniPlayerState.hasPlaylist"
          class="miniButton"
          :title="t('Queue.Previous')"
          @click="miniPlayerState.controls?.prev()"
        >
          <FontAwesomeIcon :icon="['fas', 'step-backward']" />
        </button>
        <button
          class="miniButton"
          :title="miniPlayerState.paused ? t('Queue.Play') : t('Queue.Pause')"
          @click="miniPlayerState.controls?.togglePlay()"
        >
          <FontAwesomeIcon :icon="miniPlayerState.paused ? ['fas', 'play'] : ['fas', 'pause']" />
        </button>
        <button
          class="miniButton"
          :title="t('Queue.Next')"
          @click="miniPlayerState.controls?.next()"
        >
          <FontAwesomeIcon :icon="['fas', 'step-forward']" />
        </button>
        <button
          class="miniButton"
          :title="t('Queue.Close player')"
          @click="close"
        >
          <FontAwesomeIcon :icon="['fas', 'xmark']" />
        </button>
      </span>
    </div>
  </div>
</template>

<script setup>
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import store from '../../store/index'
import PluginVideoActions from '../PluginVideoActions/PluginVideoActions.vue'
import { MINI_PLAYER_SLOT_ID, miniPlayerState, queuePanelState } from '../../helpers/miniPlayer'

const { t } = useI18n()
const router = useRouter()

/** Above the queue when it is open, otherwise floating at the bottom right corner */
const isDocked = computed(() => !store.getters.getHidePlaylists && !queuePanelState.collapsed)

function goToVideo() {
  if (miniPlayerState.route) {
    router.push(miniPlayerState.route)
  }
}

async function close() {
  await miniPlayerState.controls?.close()
}

// `play`/`pause` don't bubble, but they can be captured on an ancestor
const slot = useTemplateRef('slot')

function onPlay() {
  miniPlayerState.paused = false
}

function onPause() {
  miniPlayerState.paused = true
}

onMounted(() => {
  slot.value.addEventListener('play', onPlay, true)
  slot.value.addEventListener('playing', onPlay, true)
  slot.value.addEventListener('pause', onPause, true)
})

onBeforeUnmount(() => {
  slot.value.removeEventListener('play', onPlay, true)
  slot.value.removeEventListener('playing', onPlay, true)
  slot.value.removeEventListener('pause', onPause, true)
})
</script>

<style src="./MiniPlayer.css" />
