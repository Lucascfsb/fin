const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('financasApp', {
  apiBaseUrl: 'http://127.0.0.1:3001/api',
  platform: process.platform,
  isElectron: true,
});
