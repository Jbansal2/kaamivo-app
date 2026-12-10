import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { KaamivoApi, StreamEvent, VoiceStatus } from "../shared/types";

// The only bridge between the window and the rest of the app. The window
// cannot reach Node, the file system or API keys; it can only ask for these.
const api: KaamivoApi = {
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    update: (patch) => ipcRenderer.invoke("settings:update", patch),
  },
  agents: {
    list: () => ipcRenderer.invoke("agents:list"),
    create: (input) => ipcRenderer.invoke("agents:create", input),
    update: (id, patch) => ipcRenderer.invoke("agents:update", id, patch),
    remove: (id) => ipcRenderer.invoke("agents:remove", id),
    history: (id) => ipcRenderer.invoke("agents:history", id),
    undo: (id, changeId) => ipcRenderer.invoke("agents:undo", id, changeId),
    prompt: (id) => ipcRenderer.invoke("agents:prompt", id),
  },
  auth: {
    requestCode: (email) => ipcRenderer.invoke("auth:request-code", email),
    verifyCode: (email, code) =>
      ipcRenderer.invoke("auth:verify-code", email, code),
  },
  keys: {
    status: () => ipcRenderer.invoke("keys:status"),
    set: (provider, key) => ipcRenderer.invoke("keys:set", provider, key),
    remove: (provider) => ipcRenderer.invoke("keys:remove", provider),
    test: (choice) => ipcRenderer.invoke("keys:test", choice),
    login: (provider) => ipcRenderer.invoke("keys:login", provider),
    cancelLogin: () => ipcRenderer.invoke("keys:login-cancel"),
    accounts: () => ipcRenderer.invoke("keys:accounts"),
    terminal: (provider, step) =>
      ipcRenderer.invoke("keys:terminal", provider, step),
    usage: () => ipcRenderer.invoke("keys:usage"),
    refreshUsage: () => ipcRenderer.invoke("keys:usage-refresh"),
  },
  memory: {
    list: (agent) => ipcRenderer.invoke("memory:list", agent),
    add: (agent, text) => ipcRenderer.invoke("memory:add", agent, text),
    remove: (agent, id) => ipcRenderer.invoke("memory:remove", agent, id),
    clear: (agent) => ipcRenderer.invoke("memory:clear", agent),
  },
  chat: {
    history: (agent) => ipcRenderer.invoke("chat:history", agent),
    clear: (agent) => ipcRenderer.invoke("chat:clear", agent),
    send: (agent, text, from, options) =>
      ipcRenderer.invoke("chat:send", agent, text, from, options),
    cancel: (requestId) => ipcRenderer.invoke("chat:cancel", requestId),
    mark: (agent, messageId, patch) =>
      ipcRenderer.invoke("chat:mark", agent, messageId, patch),
    approve: (id, allow, all) =>
      ipcRenderer.invoke("chat:approve", id, allow, all),
    alwaysAllowed: (agent) => ipcRenderer.invoke("chat:alwaysAllowed", agent),
    forgetAllowed: (agent, key) =>
      ipcRenderer.invoke("chat:forgetAllowed", agent, key),
    onEvent(listener) {
      const handler = (_: IpcRendererEvent, event: StreamEvent) =>
        listener(event);
      ipcRenderer.on("chat:event", handler);
      return () => ipcRenderer.removeListener("chat:event", handler);
    },
  },
  apps: {
    status: () => ipcRenderer.invoke("apps:status"),
    connect: (app) => ipcRenderer.invoke("apps:connect", app),
    cancelConnect: () => ipcRenderer.invoke("apps:connect-cancel"),
    disconnect: (app) => ipcRenderer.invoke("apps:disconnect", app),
    setComposioKey: (key) => ipcRenderer.invoke("apps:composio-key", key),
  },
  mcp: {
    list: () => ipcRenderer.invoke("mcp:list"),
    add: (server) => ipcRenderer.invoke("mcp:add", server),
    setEnabled: (id, enabled) => ipcRenderer.invoke("mcp:enabled", id, enabled),
    remove: (id) => ipcRenderer.invoke("mcp:remove", id),
  },
  automations: {
    list: () => ipcRenderer.invoke("automations:list"),
    add: (item) => ipcRenderer.invoke("automations:add", item),
    update: (id, patch) => ipcRenderer.invoke("automations:update", id, patch),
    remove: (id) => ipcRenderer.invoke("automations:remove", id),
    runNow: (id) => ipcRenderer.invoke("automations:run", id),
    setKeepAwake: (on) => ipcRenderer.invoke("automations:keep-awake", on),
  },
  vault: {
    list: () => ipcRenderer.invoke("vault:list"),
    add: (item) => ipcRenderer.invoke("vault:add", item),
    addEnv: (text) => ipcRenderer.invoke("vault:add-env", text),
    remove: (id) => ipcRenderer.invoke("vault:remove", id),
  },
  openExternal: (url) => ipcRenderer.invoke("app:open-external", url),
  files: {
    pick: () => ipcRenderer.invoke("files:pick"),
    pickFolder: () => ipcRenderer.invoke("files:pickFolder"),
    info: (paths) => ipcRenderer.invoke("files:info", paths),
    open: (path) => ipcRenderer.invoke("files:open", path),
    reveal: (path) => ipcRenderer.invoke("files:reveal", path),
  },
  groups: {
    list: () => ipcRenderer.invoke("groups:list"),
    create: (input) => ipcRenderer.invoke("groups:create", input),
    update: (id, patch) => ipcRenderer.invoke("groups:update", id, patch),
    remove: (id) => ipcRenderer.invoke("groups:remove", id),
    threads: (id) => ipcRenderer.invoke("groups:threads", id),
    history: (id, threadId) =>
      ipcRenderer.invoke("groups:history", id, threadId),
    updateThread: (id, threadId, patch) =>
      ipcRenderer.invoke("groups:update-thread", id, threadId, patch),
    send: (id, text, threadId) =>
      ipcRenderer.invoke("groups:send", id, text, threadId),
    stop: (threadId) => ipcRenderer.invoke("groups:stop", threadId),
  },
  usage: {
    summary: (sinceDays) => ipcRenderer.invoke("usage:summary", sinceDays),
  },
  voice: {
    status: () => ipcRenderer.invoke("voice:status"),
    prepare: () => ipcRenderer.invoke("voice:prepare"),
    transcribe: (samples) => ipcRenderer.invoke("voice:transcribe", samples),
    onProgress(listener) {
      const handler = (_: IpcRendererEvent, status: VoiceStatus) =>
        listener(status);
      ipcRenderer.on("voice:progress", handler);
      return () => ipcRenderer.removeListener("voice:progress", handler);
    },
  },
};

contextBridge.exposeInMainWorld("kaamivo", api);
