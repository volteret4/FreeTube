import store from '../store/index'
import { deepCopy } from './utils'

/**
 * The play queue is stored as a regular user playlist with a fixed id,
 * so it is persisted, synced between windows and played back by the
 * watch page with the normal playlist logic (autoplay next, loop, shuffle...).
 */
export const QUEUE_PLAYLIST_ID = 'ftPlayQueue'
export const QUEUE_PLAYLIST_NAME = 'Cola'

export function getQueuePlaylist() {
  return store.getters.getPlaylist(QUEUE_PLAYLIST_ID)
}

async function ensureQueuePlaylist() {
  if (getQueuePlaylist() != null) { return }

  await store.dispatch('addPlaylist', {
    _id: QUEUE_PLAYLIST_ID,
    playlistName: QUEUE_PLAYLIST_NAME,
    description: '',
    videos: [],
  })
}

/**
 * @param {string} videoId
 */
export function isInQueue(videoId) {
  const playlist = getQueuePlaylist()
  return playlist != null && playlist.videos.some(v => v.videoId === videoId)
}

/**
 * @param {object} videoData same shape used for user playlists
 */
export async function addToQueue(videoData) {
  await ensureQueuePlaylist()
  if (isInQueue(videoData.videoId)) { return false }

  await store.dispatch('addVideos', {
    _id: QUEUE_PLAYLIST_ID,
    videos: [videoData],
  })
  return true
}

/**
 * @param {string} videoId
 * @param {string} [playlistItemId]
 */
export async function removeFromQueue(videoId, playlistItemId) {
  if (getQueuePlaylist() == null) { return }

  await store.dispatch('removeVideo', {
    _id: QUEUE_PLAYLIST_ID,
    videoId,
    playlistItemId,
  })
}

export async function clearQueue() {
  if (getQueuePlaylist() == null) { return }
  await store.dispatch('removeAllVideos', QUEUE_PLAYLIST_ID)
}

/**
 * @param {number} fromIndex
 * @param {number} toIndex
 */
export async function moveInQueue(fromIndex, toIndex) {
  const playlist = getQueuePlaylist()
  if (playlist == null) { return }

  const videos = [...playlist.videos]
  if (toIndex < 0 || toIndex >= videos.length || fromIndex === toIndex) { return }

  const [item] = videos.splice(fromIndex, 1)
  videos.splice(toIndex, 0, item)

  await store.dispatch('updatePlaylist', {
    _id: playlist._id,
    playlistName: playlist.playlistName,
    protected: playlist.protected,
    description: playlist.description,
    videos: deepCopy(videos),
  })
}
