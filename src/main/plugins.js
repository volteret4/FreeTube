/**
 * Minimal plugin host (fork addition).
 *
 * A plugin is a folder in `<userData>/plugins/<name>/` with a CommonJS `main.js`
 * running in the main process (plain Node, no build step). It never touches
 * FreeTube internals: it declares buttons and answers with plain data.
 *
 * module.exports = {
 *   // optional, called once at startup
 *   activate(ctx) {},            // ctx: { app, shell, pluginDir, userDataDir, log }
 *
 *   // buttons shown on the watch page and in the mini player
 *   videoActions: [{ id, label, icon? }],   // icon: Font Awesome solid icon name
 *
 *   // a video action button was clicked
 *   // pause: true pauses the player (e.g. after sending the video elsewhere)
 *   async onVideoAction(actionId, video) { return { toast?, openUrl?, pause? } },
 *
 *   // extra info shown under the buttons of the watch page
 *   async getVideoExtras(video) { return { active?: [actionId], links?: [{ label, url, title? }], note? } },
 *
 *   // text shown next to channels (subscribed channels list, channel page)
 *   async getChannelBadges(channels) { return { [channelId]: { text, title? } } },
 * }
 *
 * video:   { videoId, title, channelId, channelName }
 *          onVideoAction also gets currentTime (whole seconds the player is at, 0 if unknown)
 * channel: { id, name, watched }   (watched = videos of the channel in the watch history)
 */
import { app, ipcMain, shell } from 'electron'
import path from 'path'
import { existsSync, readdirSync } from 'fs'

import { IpcChannels } from '../constants'
import { isFreeTubeUrl } from './utils'

/** @type {{ name: string, module: any }[]} */
const plugins = []

function log(name, ...args) {
  console.warn(`[plugin ${name}]`, ...args)
}

function loadPlugins() {
  const pluginsDir = path.join(app.getPath('userData'), 'plugins')
  if (!existsSync(pluginsDir)) {
    return
  }

  for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
    // Plugins can be symlinks to a folder elsewhere: existsSync follows them
    const pluginDir = path.join(pluginsDir, entry.name)
    const mainFile = path.join(pluginDir, 'main.js')
    if (!(entry.isDirectory() || entry.isSymbolicLink()) || !existsSync(mainFile)) { continue }

    try {
      // eslint-disable-next-line no-undef
      const pluginModule = __non_webpack_require__(mainFile)
      pluginModule.activate?.({
        app,
        shell,
        pluginDir,
        userDataDir: app.getPath('userData'),
        log: (...args) => log(entry.name, ...args),
      })
      plugins.push({ name: entry.name, module: pluginModule })
      log(entry.name, 'loaded')
    } catch (err) {
      console.error(`[plugin ${entry.name}] failed to load`, err)
    }
  }
}

function findPlugin(name) {
  return plugins.find(plugin => plugin.name === name)
}

/** Strips anything that can't cross the IPC boundary */
function plain(value) {
  return value == null ? null : JSON.parse(JSON.stringify(value))
}

export function setupPlugins() {
  loadPlugins()

  ipcMain.handle(IpcChannels.PLUGINS_LIST, (event) => {
    if (!isFreeTubeUrl(event.senderFrame.url)) { return [] }

    return plugins.map(({ name, module }) => plain({
      name,
      videoActions: module.videoActions ?? [],
    }))
  })

  ipcMain.handle(IpcChannels.PLUGINS_VIDEO_ACTION, async (event, pluginName, actionId, video) => {
    if (!isFreeTubeUrl(event.senderFrame.url)) { return null }

    const plugin = findPlugin(pluginName)
    if (!plugin?.module.onVideoAction) { return null }

    try {
      const result = await plugin.module.onVideoAction(actionId, video)
      if (result?.openUrl) {
        await shell.openExternal(result.openUrl)
      }
      return plain(result)
    } catch (err) {
      console.error(`[plugin ${pluginName}]`, err)
      return { toast: `${pluginName}: ${err?.message ?? err}` }
    }
  })

  ipcMain.handle(IpcChannels.PLUGINS_VIDEO_EXTRAS, async (event, video) => {
    if (!isFreeTubeUrl(event.senderFrame.url)) { return [] }

    const results = await Promise.all(plugins.map(async ({ name, module }) => {
      if (!module.getVideoExtras) { return null }
      try {
        const extras = await module.getVideoExtras(video)
        return extras == null ? null : { plugin: name, ...extras }
      } catch (err) {
        console.error(`[plugin ${name}]`, err)
        return null
      }
    }))
    return plain(results.filter(result => result != null))
  })

  ipcMain.handle(IpcChannels.PLUGINS_CHANNEL_BADGES, async (event, channels) => {
    if (!isFreeTubeUrl(event.senderFrame.url)) { return {} }

    /** @type {Record<string, { plugin: string, text: string, title?: string }[]>} */
    const merged = {}
    for (const { name, module } of plugins) {
      if (!module.getChannelBadges) { continue }
      try {
        const badges = await module.getChannelBadges(channels) ?? {}
        for (const [channelId, badge] of Object.entries(badges)) {
          if (!badge?.text) { continue }
          ;(merged[channelId] ??= []).push({ plugin: name, text: badge.text, title: badge.title })
        }
      } catch (err) {
        console.error(`[plugin ${name}]`, err)
      }
    }
    return plain(merged)
  })

  /** Opens a link returned by a plugin (only http/https) */
  ipcMain.handle(IpcChannels.PLUGINS_OPEN_URL, async (event, url) => {
    if (!isFreeTubeUrl(event.senderFrame.url) || typeof url !== 'string' || !/^https?:\/\//.test(url)) { return }
    await shell.openExternal(url)
  })
}
