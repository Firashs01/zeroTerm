const { contextBridge, ipcRenderer } = require('electron');

/**
 * OpenCode Studio Preload Bridge
 * Secure, contextIsolated API exposing preset action runner,
 * file system, process manager, and real-time output streams.
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // Folder & Workspace
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  getConfig: () => ipcRenderer.invoke('project:getConfig'),
  saveRecentProject: (projectPath) => ipcRenderer.invoke('project:saveRecent', projectPath),

  // File System
  readTree: (folderPath) => ipcRenderer.invoke('fs:readTree', folderPath),
  readFile: (filePath) => ipcRenderer.invoke('fs:readFile', filePath),
  saveFile: (params) => ipcRenderer.invoke('fs:saveFile', params),

  // OpenCode CLI Environment & Settings
  checkOpenCodeInstalled: () => ipcRenderer.invoke('opencode:checkInstalled'),
  saveOpenCodeSettings: (settings) => ipcRenderer.invoke('opencode:saveSettings', settings),
  selectExecutable: () => ipcRenderer.invoke('dialog:selectExecutable'),
  getAvailableModels: () => ipcRenderer.invoke('opencode:getModels'),

  // Preset Workflow Action Engine
  runAction: (params) => ipcRenderer.invoke('opencode:runAction', params),
  stopAction: () => ipcRenderer.invoke('opencode:stop'),

  // Notion API Integration
  getNotionConfig: () => ipcRenderer.invoke('notion:getConfig'),
  listNotionPages: (params) => ipcRenderer.invoke('notion:listPages', params),
  pushToNotion: (params) => ipcRenderer.invoke('notion:pushPage', params),

  // One-Click Project Runner & Browser Control
  startProject: (params) => ipcRenderer.invoke('project:start', params),
  stopProject: () => ipcRenderer.invoke('project:stop'),
  restartProject: () => ipcRenderer.invoke('project:restart'),
  openBrowser: (url) => ipcRenderer.invoke('project:openBrowser', url),
  openExternal: (url) => ipcRenderer.invoke('project:openBrowser', url),

  // Real-Time Event Streams (returning unsubscribe functions)
  onOpenCodeChunk: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('opencode:chunk', sub);
    return () => ipcRenderer.removeListener('opencode:chunk', sub);
  },

  onOpenCodeExit: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('opencode:exit', sub);
    return () => ipcRenderer.removeListener('opencode:exit', sub);
  },

  onOpenCodeError: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('opencode:error', sub);
    return () => ipcRenderer.removeListener('opencode:error', sub);
  },

  onRateLimited: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('opencode:rateLimited', sub);
    return () => ipcRenderer.removeListener('opencode:rateLimited', sub);
  },

  onProjectOutput: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('project:output', sub);
    return () => ipcRenderer.removeListener('project:output', sub);
  },

  onProjectExit: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('project:exit', sub);
    return () => ipcRenderer.removeListener('project:exit', sub);
  },

  onPortDetected: (callback) => {
    const sub = (_event, data) => callback(data);
    ipcRenderer.on('project:portDetected', sub);
    return () => ipcRenderer.removeListener('project:portDetected', sub);
  }
});
