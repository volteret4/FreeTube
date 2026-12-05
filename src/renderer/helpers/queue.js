import store from '../store/index'
import { deepCopy, showToast } from './utils'
import { getLocalPlaylist, getLocalPlaylistContinuation, parseLocalPlaylistVideos } from './api/local'
import { fetchAllInvidiousPlaylistVideos } from './api/invidious'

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

/**
 * Keep only the attributes the queue (a user playlist) needs
 * @param {object} video
 */
function toQueueVideo(video) {
  return {
    videoId: video.videoId,
    title: video.title,
    author: video.author,
    authorId: video.authorId,
    lengthSeconds: video.lengthSeconds,
    published: video.published,
    premiereDate: video.premiereDate,
    premiereTimestamp: video.premiereTimestamp,
    type: 'video',
  }
}

/**
 * Appends many videos at the end of the queue, skipping the ones already queued
 * @param {object[]} videos
 * @returns {Promise<number>} number of videos actually added
 */
export async function addManyToQueue(videos) {
  await ensureQueuePlaylist()

  const seen = new Set(getQueuePlaylist().videos.map(v => v.videoId))
  const newVideos = []
  for (const video of videos) {
    if (!video?.videoId || seen.has(video.videoId)) { continue }
    seen.add(video.videoId)
    newVideos.push(toQueueVideo(video))
  }

  if (newVideos.length > 0) {
    await store.dispatch('addVideos', {
      _id: QUEUE_PLAYLIST_ID,
      videos: newVideos,
    })
  }
  return newVideos.length
}

const MAX_REMOTE_PLAYLIST_PAGES = 20

async function fetchRemotePlaylistVideosLocal(playlistId) {
  let result = await getLocalPlaylist(playlistId)
  const videos = parseLocalPlaylistVideos(result.items)

  for (let page = 1; result?.has_continuation && page < MAX_REMOTE_PLAYLIST_PAGES; page++) {
    result = await getLocalPlaylistContinuation(result)
    if (!result) { break }
    videos.push(...parseLocalPlaylistVideos(result.items))
  }
  return videos
}

async function fetchRemotePlaylistVideosInvidious(playlistId) {
  return await fetchAllInvidiousPlaylistVideos(playlistId)
}

/**
 * Gets every video of a playlist, user (local database) or remote (YouTube)
 * @param {string} playlistId
 * @param {boolean} isUserPlaylist
 * @returns {Promise<object[]>}
 */
export async function getPlaylistVideosForQueue(playlistId, isUserPlaylist) {
  if (isUserPlaylist) {
    return store.getters.getPlaylist(playlistId)?.videos ?? []
  }

  const backendPreference = store.getters.getBackendPreference
  const backendFallback = store.getters.getBackendFallback

  if (process.env.SUPPORTS_LOCAL_API && backendPreference === 'local') {
    try {
      return await fetchRemotePlaylistVideosLocal(playlistId)
    } catch (err) {
      if (!backendFallback) { throw err }
      console.warn('Falling back to Invidious API', err)
      return await fetchRemotePlaylistVideosInvidious(playlistId)
    }
  }

  try {
    return await fetchRemotePlaylistVideosInvidious(playlistId)
  } catch (err) {
    if (!(process.env.SUPPORTS_LOCAL_API && backendFallback)) { throw err }
    console.warn('Falling back to local API', err)
    return await fetchRemotePlaylistVideosLocal(playlistId)
  }
}

/**
 * Fetches a playlist and appends its videos to the queue, showing toasts
 * @param {string} playlistId
 * @param {boolean} isUserPlaylist
 * @param {Function} t vue-i18n translate function
 * @param {object[]} [knownVideos] videos already loaded (skip fetching)
 */
export async function addPlaylistToQueue(playlistId, isUserPlaylist, t, knownVideos = null) {
  let videos = knownVideos
  if (videos == null) {
    if (!isUserPlaylist) {
      showToast(t('Queue.Loading playlist'))
    }
    try {
      videos = await getPlaylistVideosForQueue(playlistId, isUserPlaylist)
    } catch (err) {
      console.error(err)
      showToast(`${t('Queue.Could not load playlist')}: ${err?.message ?? err}`)
      return
    }
  }

  const added = await addManyToQueue(videos)
  if (added === 0) {
    showToast(t('Queue.No new videos'))
  } else {
    showToast(t('Queue.Added {count} videos to queue', { count: added }))
  }
}
