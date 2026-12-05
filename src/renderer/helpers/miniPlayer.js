import { markRaw, reactive } from 'vue'

/**
 * Shared state between the watch page and the mini player.
 *
 * When leaving the watch page, the Watch view is kept alive (KeepAlive in App.vue)
 * and its video player is teleported into the mini player slot, so playback
 * (and the playlist/queue autoplay) continues while browsing other pages.
 */
export const MINI_PLAYER_SLOT_ID = 'ftMiniPlayerSlot'

export const miniPlayerState = reactive({
  /** Watch view is cached by KeepAlive (set to false to destroy it) */
  keepAlive: true,
  /** The watch view is currently shown as the mini player */
  active: false,
  paused: false,
  videoId: '',
  title: '',
  author: '',
  authorId: '',
  thumbnail: '',
  /** @type {import('vue-router').RouteLocationRaw | null} */
  route: null,
  playlistId: '',
  playlistItemId: null,
  hasPlaylist: false,
  /**
   * Functions provided by the watch view
   * @type {{ togglePlay: () => void, next: () => void, prev: () => void, close: () => Promise<void> } | null}
   */
  controls: null,
})

/**
 * @param {{ togglePlay: () => void, next: () => void, prev: () => void, close: () => Promise<void> } | null} controls
 */
export function setMiniPlayerControls(controls) {
  miniPlayerState.controls = controls == null ? null : markRaw(controls)
}

/**
 * Destroys the kept alive watch view, closing the mini player
 */
export function dropKeptAliveWatchView() {
  miniPlayerState.active = false
  miniPlayerState.keepAlive = false
}

/** Re-enables keeping the watch view alive, once the previous instance is gone */
export function restoreKeepAlive() {
  setTimeout(() => {
    miniPlayerState.keepAlive = true
  }, 0)
}

/** Shared UI state of the queue panel, so the mini player can dock above it */
export const queuePanelState = reactive({
  collapsed: localStorage.getItem('ftQueuePanelCollapsed') === 'true',
})
