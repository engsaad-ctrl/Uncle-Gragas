// Updates with electron-updater: from the owner's server when this install holds an update key (T1036: the repository is private then, and only
// key holders get the files), else from the GitHub releases of the app's own repository. Checks at start and on demand,
// downloads in the background, and installs on the next quit or when the player presses "restart".
// Only the installed (NSIS) build updates; a dev run or an unpacked copy has nothing to replace.

import { app, type BrowserWindow } from 'electron';
import updater from 'electron-updater';

export type UpdateStatus =
  | { state: 'idle' | 'checking' | 'latest' | 'unsupported' }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string };

/** Where the updates come from: the server with the player's key, or (no key) the repository named in the installed app. */
export const updateFeed = (server: string, key: string) => ({ provider: 'generic' as const, url: `${server}/updates`, useMultipleRangeRequest: false, requestHeaders: { authorization: `Bearer ${key}` } });

export function appUpdater(window: () => BrowserWindow | undefined, server: string, updateKey: () => Promise<string | null>) {
  const { autoUpdater } = updater; // CommonJS package: its named exports are on the default import
  let status: UpdateStatus = { state: app.isPackaged ? 'idle' : 'unsupported' };
  let keyed = false;
  const set = (s: UpdateStatus) => {
    status = s;
    window()?.webContents.send('update:status', s);
  };
  autoUpdater.on('checking-for-update', () => set({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => set({ state: 'latest' }));
  autoUpdater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0 }));
  autoUpdater.on('download-progress', (p) => status.state === 'downloading' && set({ ...status, percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => set({ state: 'error', message: explain(e, keyed) }));

  const check = async () => {
    if (!app.isPackaged) return status;
    const key = await updateKey().catch(() => null);
    if (key) {
      const { requestHeaders, ...feed } = updateFeed(server, key);
      autoUpdater.setFeedURL(feed);
      autoUpdater.requestHeaders = requestHeaders;
      keyed = true;
    }
    await autoUpdater.checkForUpdates().catch(() => undefined); // reported through the 'error' event
    return status;
  };
  return {
    get status() {
      return status;
    },
    check,
    install() {
      if (status.state === 'ready') autoUpdater.quitAndInstall();
    },
  };
}

/** What went wrong and what fixes it, instead of a stack trace. Without a key GitHub answers 404 once the repository is private. */
export function explain(e: Error, keyed: boolean): string {
  if (keyed && /\b403\b/.test(e.message)) return 'مفتاح التحديث غير صحيح أو انتهى. اطلب مفتاحاً جديداً.';
  if (!keyed && /\b404\b/.test(e.message)) return 'التحديثات تحتاج مفتاحاً. الصقه هنا.';
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|net::/.test(e.message)) return 'تعذّر الاتصال بالإنترنت.';
  return 'تعذّر التحقق من التحديثات.';
}
