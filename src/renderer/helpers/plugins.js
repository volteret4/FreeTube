import { ref } from 'vue'
import store from '../store/index'

/**
 * Renderer side of the plugin host (fork addition, see src/main/plugins.js).
 * Every function is a no-op outside Electron.
 */

const api = process.env.IS_ELECTRON ? window.ftElectron : null

/** @type {import('vue').Ref<{ name: string, videoActions: { id: string, label: string, icon?: string }[] }[]>} */
export const pluginList = ref([])

/** Bumped after a plugin action, so extras and badges are fetched again */
export const pluginDataVersion = ref(0)

let listPromise = null

export function loadPluginList() {
  if (api == null) { return Promise.resolve([]) }

  listPromise ??= api.pluginsList()
    .then((list) => {
      pluginList.value = list ?? []
      return pluginList.value
    })
    .catch((err) => {
      console.error(err)
      return []
    })
  return listPromise
}

/**
 * @param {{ videoId: string, title: string, channelId: string, channelName: string }} video
 */
function plainVideo(video) {
  return {
    videoId: video.videoId ?? '',
    title: video.title ?? '',
    channelId: video.channelId ?? '',
    channelName: video.channelName ?? '',
  }
}

/**
 * The player's <video> element (watch page or mini player: only one plays at a time)
 * @returns {HTMLVideoElement | null}
 */
function playerVideo() {
  return document.querySelector('video')
}

/**
 * @param {string} pluginName
 * @param {string} actionId
 * @param {{ videoId: string, title: string, channelId: string, channelName: string }} video
 * @returns {Promise<{ toast?: string } | null>}
 */
export async function runVideoAction(pluginName, actionId, video) {
  if (api == null) { return null }

  const player = playerVideo()
  const currentTime = Number.isFinite(player?.currentTime) ? Math.floor(player.currentTime) : 0
  const result = await api.pluginsVideoAction(pluginName, actionId, { ...plainVideo(video), currentTime })
  if (result?.pause && player && !player.paused) {
    player.pause()
  }
  pluginDataVersion.value++
  return result
}

/**
 * @param {{ videoId: string, title: string, channelId: string, channelName: string }} video
 * @returns {Promise<{ plugin: string, active?: string[], links?: { label: string, url: string, title?: string }[], note?: string }[]>}
 */
export async function getVideoExtras(video) {
  if (api == null || pluginList.value.length === 0) { return [] }
  return await api.pluginsVideoExtras(plainVideo(video)) ?? []
}

/**
 * @param {string} url
 */
export function openPluginUrl(url) {
  api?.pluginsOpenUrl(url)
}

/**
 * Number of videos of each channel in the watch history
 * @returns {Map<string, number>}
 */
function watchedCountByChannel() {
  const counts = new Map()
  for (const entry of store.getters.getHistoryCacheSorted) {
    if (!entry.authorId) { continue }
    counts.set(entry.authorId, (counts.get(entry.authorId) ?? 0) + 1)
  }
  return counts
}

/**
 * @param {{ id: string, name: string }[]} channels
 * @returns {Promise<Record<string, { plugin: string, text: string, title?: string }[]>>}
 */
export async function getChannelBadges(channels) {
  if (api == null) { return {} }

  await loadPluginList()
  if (pluginList.value.length === 0 || channels.length === 0) { return {} }

  const watched = watchedCountByChannel()
  return await api.pluginsChannelBadges(channels.map(channel => ({
    id: channel.id,
    name: channel.name ?? '',
    watched: watched.get(channel.id) ?? 0,
  }))) ?? {}
}

/**
 * Badges of many channels rendered at once (e.g. the subscribed channels list)
 * are fetched with a single call to the plugins.
 */
let pendingChannels = new Map()
let pendingResolvers = []
let batchTimer = null

/**
 * @param {string} id
 * @param {string} name
 * @returns {Promise<{ plugin: string, text: string, title?: string }[]>}
 */
export function requestChannelBadges(id, name) {
  if (api == null || !id) { return Promise.resolve([]) }

  pendingChannels.set(id, { id, name })
  return new Promise((resolve) => {
    pendingResolvers.push({ id, resolve })

    if (batchTimer == null) {
      batchTimer = setTimeout(async () => {
        const channels = [...pendingChannels.values()]
        const resolvers = pendingResolvers
        pendingChannels = new Map()
        pendingResolvers = []
        batchTimer = null

        let badges = {}
        try {
          badges = await getChannelBadges(channels)
        } catch (err) {
          console.error(err)
        }
        for (const { id: channelId, resolve: done } of resolvers) {
          done(badges[channelId] ?? [])
        }
      }, 0)
    }
  })
}
