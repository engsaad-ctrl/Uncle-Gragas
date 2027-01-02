import { app, BrowserWindow, dialog, globalShortcut, ipcMain, net, screen, type IpcMainInvokeEvent } from 'electron';
import type { Server } from 'node:http';
import { lanAddress, WEB_PORT, webServer, type Handler } from './webPage.js';
import { access, appendFile, readFile, writeFile } from 'node:fs/promises';
import { renameSync, writeFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { execFile } from 'node:child_process';
import { applyAll, toPayloads } from '../lcu/apply.js';
import { findClient, lcuCaller, lcuGetter } from '../lcu/client.js';
import { mayhemAugmentCheck } from '../lcu/diagnostics.js';
import { collectMayhemGames, readMayhemGames } from '../lcu/mayhemGames.js';
import { loadProfile, parsePuuid, toRanked, withEnemies, type RankedQueue } from '../lcu/profile.js';
import { fullestTeams, myChampionInGame, teamsInGame, type GamePlayer } from '../lcu/teams.js';
import { LcuWatcher } from '../lcu/watcher.js';
import { enemiesInGame, type LcuState } from '../lcu/state.js';
import { liveSnapshot, matchEnding, MatchEpoch, type LiveSnapshot } from '../lcu/liveGame.js';
import { activePlayerReader, createLiveStats, LIVE_STATS } from './liveStats.js';
import { parseAugmentProgress } from '../ai/augmentProgress.js';
import { createPickDesk, readActive, withPickLog } from './pickLog.js';
import { createOfferLog, heldInLog, type OfferEntry } from './offerLog.js';
import { markableInMayhem } from '../texts/augments.js';
import type { Position } from '../stats/opgg.js';
import { errorLog } from './errorLog.js';
import { sendErrorReport } from './errorReport.js';
import { release } from 'node:os';
import { gameWindowRect } from './gameWindow.js';
import { shareGames } from '../lcu/shareGames.js';
import { shareOffers } from '../lcu/shareOffers.js';
import { withTimeout } from './fetchTimeout.js';
import { overlayWindow } from './overlay.js';
import { cardReader } from './cardReader.js';
import { matchCards, MAX_READ } from '../app/cardRead.js';
import { addManual, addRead, NO_MATCH_READ, offerEnded, type CardRound } from '../app/cardRound.js';
import { isMayhemMatch, type LastPerformance } from '../app/performance.js';
import { matchPerformance } from '../app/profilePage.js';
import { appUpdater } from './updater.js';
import { aiKeyStore } from './aiKey.js';
import { geminiPost } from '../ai/advisor.js';
import { createServices, parseAppMode, parseIds, parseLane, parsePageRequest, type AppMode, type GameTeams } from './services.js';

// One copy only: two would each poll the client and auto-apply, racing on the same rune page.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

const root = app.getAppPath();
// Renamed from LOL_helper: keep its data folder so the downloaded game files and the settings stay.
app.setPath('userData', join(app.getPath('appData'), 'LOL_helper'));
const cacheDir = process.env.LOLH_CACHE_DIR ?? app.getPath('userData');
// Chromium network stack (follows Windows proxy settings), with a time limit so a stalled download fails instead of hanging.
const fetchImpl = withTimeout(net.fetch as typeof fetch);
const services = createServices({ cacheDir, fetchImpl });

/** Errors cross IPC as { error } so the window can show them instead of hanging. */
const logFile = join(cacheDir, 'errors.log');
const logError = errorLog(logFile);
// Monitor only: an uncaught error behaves as it did, with its line in the log first.
process.on('uncaughtExceptionMonitor', (err) => logError('main', err));
process.on('unhandledRejection', (err) => logError('main', err));
app.on('web-contents-created', (_e, page) => {
  page.on('console-message', (e) => {
    if (e.level === 'error') logError('page', e.message);
  });
  page.on('render-process-gone', (_ev, details) => logError('page', `gone: ${details.reason}`));
});

const reply = async <T>(work: () => Promise<T>) => {
  try {
    return await work();
  } catch (err) {
    // T831: no match running yet is an answer, not an error (27 such lines in one day of the owner's log).
    if (!(err instanceof Error && err.message.startsWith('pick-unavailable'))) logError('ipc', err);
    return { error: err instanceof Error ? err.message : String(err) };
  }
};

// Every handler is kept here too, so the phone page (webPage.ts) answers its calls with the same code.
const handlers = new Map<string, Handler>();
// Arguments stay any here: each handler checks its own.
const handle = (channel: string, fn: (e: IpcMainInvokeEvent | null, ...args: any[]) => unknown) => {
  handlers.set(channel, fn);
  ipcMain.handle(channel, fn);
};

handle('augments:get', () => reply(services.augments));
handle('champions:list', () => reply(services.champions));
handle('champion:page', (_e, id: unknown, mode: unknown, position: unknown) =>
  reply(() => {
    const r = parsePageRequest(id, mode, position);
    return services.championPage(r.id, r.mode, r.position);
  }),
);

handle('items:list', (_e, mode: unknown) => reply(() => services.items(parseAppMode(mode))));
handle('tierlist:get', (_e, position: unknown, mode: unknown) => reply(() => services.tierList(position === 'all' ? 'all' : parseLane(position), parseAppMode(mode))));
handle('suggest:get', (_e, position: unknown, enemies: unknown, taken: unknown) =>
  reply(() => services.suggestions(parseLane(position), parseIds(enemies), parseIds(taken))),
);

// League client: champ select → the window opens the right champion page.
let mainWindow: BrowserWindow | undefined;
// The client stops naming the champion once the game starts: remember the last champ-select pick for the overlay.
let lastPick: { championId: number; mode: AppMode; position: Position | null } | null = null;
const matchEpoch = new MatchEpoch();
// Mayhem games from the match history, read when the client connects and after each game; one read at a time.
const COLLECT_ON = new Set(['None', 'Lobby', 'EndOfGame']);
let lastPhase = 'Disconnected';
/** F7 is turned on in settings: the loading screen may open it. */
let overlayOn = false;
let collecting: Promise<unknown> = Promise.resolve();
/** The player's own choice in settings, off until they turn it on. Empty address: sharing isn't offered at all. */
const SHARE_URL = 'https://uncle-gragas-games.nodr-99.workers.dev';
let shareOn = false;
/** The game's window takes a while to open after the loading screen starts: look until it is there. */
async function followGame() {
  const epoch = matchEpoch.value;
  for (let i = 0; i < 30 && lastPhase === 'InProgress'; i++) {
    const rect = await gameWindowRect();
    if (lastPhase !== 'InProgress' || matchEpoch.value !== epoch) return; // Codex review: never a past match's window
    if (rect) return overlay.setGame(screen.screenToDipRect(null, rect));
    await new Promise((r) => setTimeout(r, 2000));
  }
}
/** His puuid, asked once per client connection: finds his champion in a game the app did not see picked. */
let myPuuid: string | null = null;
let puuidAsk: Promise<void> | undefined;
/** T859: the match that ended with its id not read, so its number is still owed. */
let unscored: number | undefined;
/** The client's session, or nothing while it still holds a match that ended (T855, T857). */
const matchSession = () => (matchEpoch.holdsEnded(watcher.state.phase, watcher.session) ? null : watcher.session);
const IN_GAME = new Set(['GameStart', 'InProgress', 'Reconnect']);
/** What the main window is told (owner 2026-12-18 «اجعله مربوط باللعبة»): in a running game the client's state names no champion, so the
 *  window opened in the middle of a match showed none. His champion (seen picked, or read from the game's teams) is added. */
const stateForWindow = (state: LcuState): LcuState =>
  IN_GAME.has(state.phase) && !state.championId && lastPick ? { ...state, championId: lastPick.championId, mode: state.mode ?? lastPick.mode, position: state.position ?? lastPick.position } : state;
const tellWindow = () => mainWindow?.webContents.send('lcu:state', stateForWindow(watcher.state));
/** In a game with no champ-select pick seen (the app or the client restarted mid-game), or a pick from an earlier game: take his
 *  champion from the game's own teams. Returns true when the remembered pick changed. */
function adoptGameChampion(state: LcuState): boolean {
  if (!IN_GAME.has(state.phase)) return false;
  const champ = myChampionInGame(matchSession(), myPuuid); // T857: never his champion of the match before
  const mode = state.mode ?? lastPick?.mode;
  if (champ && mode && (champ !== lastPick?.championId || mode !== lastPick.mode)) {
    lastPick = { championId: champ, mode, position: lastPick?.championId === champ ? lastPick.position : null };
    return true;
  }
  if (!myPuuid && !puuidAsk && watcher.creds) {
    puuidAsk = lcuCaller(watcher.creds)('GET', '/lol-summoner/v1/current-summoner')
      .then((me) => {
        const p = (me as { puuid?: unknown } | null)?.puuid;
        if (typeof p !== 'string' || !p) return;
        myPuuid = p;
        // The watcher calls back only on a change: apply the champion now, as a state change would.
        if (adoptGameChampion(watcher.state)) { if (watcher.state.phase === 'InProgress' && overlayOn && lastPick?.mode === 'mayhem') cards.warm(); followIdentity(); tellWindow(); }
      })
      .catch(() => undefined)
      .finally(() => { puuidAsk = undefined; });
  }
  return false;
}
/** T408 (owner 2026-12-04 «still the problem the app dosnt know im in game»): the watcher calls back only when the client's state changes,
 *  so a game whose teams or puuid were not readable at that one moment stayed unknown to its end. While a game runs, look again every few
 *  seconds; if his champion still can't be found in the game's teams after 30 s, note once per match what the client gave (no identities). */
let inGameSince = 0;
let identityNoted = -1;
function retryGameChampion() {
  const state = watcher.state;
  matchEpoch.remember(state.phase, watcher.session); // T859; T861: on the end screen too
  if (!IN_GAME.has(state.phase)) { inGameSince = 0; return; }
  inGameSince ||= Date.now();
  if (adoptGameChampion(state)) {
    if (state.phase === 'InProgress' && overlayOn && lastPick?.mode === 'mayhem') cards.warm();
    followIdentity();
    tellWindow();
    return;
  }
  if (matchEpoch.holdsEnded(state.phase, watcher.session) || myChampionInGame(watcher.session, myPuuid) !== null || Date.now() - inGameSince < 30_000 || identityNoted === matchEpoch.value) return;
  identityNoted = matchEpoch.value;
  const data = (watcher.session as { gameData?: Record<string, unknown> } | null | undefined)?.gameData;
  const team = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  const all = [...team(data?.teamOne), ...team(data?.teamTwo)];
  logError('identity', new Error(`in game, own champion not in the teams: ${JSON.stringify({
    phase: state.phase, mode: state.mode, queueId: state.queueId, gameMode: state.gameMode, pick: lastPick ? `${lastPick.championId}/${lastPick.mode}` : null,
    puuidKnown: !!myPuuid, teamOne: team(data?.teamOne).length, teamTwo: team(data?.teamTwo).length,
    withPuuid: all.filter((p) => typeof p?.puuid === 'string' && p.puuid).length, withChampion: all.filter((p) => Number(p?.championId) > 0).length,
    fields: Object.keys(all[0] ?? {}).sort().join(','), selections: team(data?.playerChampionSelections).length,
  })}`));
}
/** The open F7 page and the cards round follow a new champion, mode or match (T037). */
function followIdentity() {
  const now = overlayIdentity();
  if (now.key !== sentIdentity) { sentIdentity = now.key; overlay.notify(now.state); }
  dropStaleRound();
}
const watcher = new LcuWatcher({ find: findClient, connect: (c) => lcuGetter(c), onError: (err) => logError('client', err) }, (state) => {
  if (state.phase === 'Disconnected') myPuuid = null; // another account may sign in
  if (state.championId && state.mode) lastPick = { championId: state.championId, mode: state.mode, position: state.position };
  else adoptGameChampion(state);
  const creds = watcher.creds;
  if (creds && state.phase !== lastPhase && COLLECT_ON.has(state.phase)) {
    collecting = collecting.then(() =>
      collectMayhemGames(lcuCaller(creds), services.mayhemFile).then(
        (n) => n && watcher.note(`mayhem games: ${n} added`),
        (err) => (logError('collect', err), watcher.note(`mayhem games: ${err instanceof Error ? err.message : String(err)}`)),
      ).then(() => {
        reportErrors();
        if (!shareOn || !SHARE_URL) return;
        let stored: Awaited<ReturnType<typeof readMayhemGames>> | undefined;
        return shareGames(services.mayhemFile, SHARE_URL, fetchImpl, (games) => { stored = games; }).then(
          (r) => watcher.note(`shared games: ${r.sent} sent, ${r.taken} taken`),
          (err) => (logError('share', err), watcher.note(`shared games: ${err instanceof Error ? err.message : String(err)}`)),
        ).then(() => {
          // T502: the offer rounds go the same way; a sent round leaves the file. After the games, so a round finds its game.
          // Sharing turned off meanwhile: nothing more is sent (Codex review P1).
          if (!shareOn) return undefined;
          return shareOffers(offerLogFile, async () => stored ?? readMayhemGames(services.mayhemFile), SHARE_URL, fetchImpl, { exclusive: (fn) => offers.exclusive(fn), allowed: () => shareOn }).then(
            (r) => { if (r.sent) watcher.note(`shared offers: ${r.sent} sent, ${r.kept} kept`); },
            (err) => (logError('share', err), watcher.note(`shared offers: ${err instanceof Error ? err.message : String(err)}`)),
          );
        });
      }).then(() => (lastPhase === 'InProgress' ? undefined : services.warmGames())), // T831: read while no match is on, not when F7 opens
    );
  }
  // The loading screen of every game (not Arena, whose teams of two the session lists differently): open F7 on both
  // teams, as other overlays do (only with F7 turned on).
  if (state.phase === 'InProgress' && lastPhase !== 'InProgress' && lastPick && lastPick.mode !== 'arena' && overlayOn) overlay.show('teams');
  const started = state.phase === 'InProgress' && lastPhase !== 'InProgress';
  // Error reports (owner 12-05 «اداه ترصد الاخطاء»): the start of a match and a client lost in one are written to the log, so a report
  // shows whether the app knew the match (no names: known or unknown only).
  if (started) logError('game', `match started: mode ${state.mode ?? lastPick?.mode ?? 'unknown'}, champion ${lastPick ? 'known' : 'unknown'}`);
  // Owner 2026-12-26 (five games whose first picks reached main before the client said InProgress): every phase change is written, so the
  // log shows when the client reports a match against when the picks come. Phase names only, no identities.
  else if (state.phase !== lastPhase) logError('game', `phase ${lastPhase} -> ${state.phase}`);
  if (lastPhase === 'InProgress' && state.phase === 'Disconnected') logError('game', 'client lost during a match');
  // A match just ended (not a lost connection): his number from 100 for it, once the client's history has it.
  if (lastPhase === 'InProgress' && state.phase !== 'InProgress' && state.phase !== 'Disconnected') {
    const gameId = matchEpoch.gameId ?? sessionGameId();
    if (gameId) scoreEndedGame(gameId);
    else unscored = matchEpoch.value; // T859: its id may still come on the end screen
  }
  const newMatch = matchEpoch.observe(state.phase, watcher.session);
  if (matchEnding(state.phase) && unscored === matchEpoch.value && matchEpoch.gameId) { unscored = undefined; scoreEndedGame(matchEpoch.gameId); }
  if (newMatch) live = { at: 0, snapshot: null };
  else if (state.phase !== 'InProgress') live = { at: 0, snapshot: null };
  lastPhase = state.phase;
  if (started) {
    if (overlayOn && (state.mode ?? lastPick?.mode) === 'mayhem') cards.warm();
    void followGame();
  } else if (newMatch && state.phase === 'InProgress') {
    // Codex review: a new match seen while the phase stays in a match: the past match's window is dropped and looked for again.
    overlay.setGame(null);
    void followGame();
  }
  else if (state.phase !== 'InProgress') overlay.setGame(null);
  mainWindow?.webContents.send('lcu:state', stateForWindow(state));
  // The open F7 page follows a new champion, mode or match without a reload (T037); level and items keep their own 10 s read.
  followIdentity();
});
handle('lcu:state', () => stateForWindow(watcher.state));
// Owner 2026-12-05 «بعد كل قيم تقييم للاداءي الشخصي يطلع بواجهة البرنامج كم من 100» (preview «اعتمد»): after a Mayhem match, his
// number from the client's own match history (src/app/performance.ts), shown on the app's main page. Kept in memory only.
let lastPerf: LastPerformance | null = null;
/** Enemy champions by game id, read once per game from the client's full game record. */
const enemyCache = new Map<number, number[]>();
let perfFor = 0;
function scoreEndedGame(gameId: number) {
  perfFor = gameId;
  tryScore(gameId, [20_000, 45_000, 90_000, 180_000]);
}
/** One read of his history after a wait; again after the next wait while the history lacks the match. A newer match ends the tries. */
function tryScore(gameId: number, waits: number[]) {
  setTimeout(() => {
    if (perfFor !== gameId) return;
    const creds = watcher.creds;
    const again = () => { if (waits.length > 1) tryScore(gameId, waits.slice(1)); };
    if (!creds) return again();
    const call = lcuCaller(creds);
    void loadProfile(call, null).then(async (raw) => {
      if (perfFor !== gameId) return;
      const found = raw.matches.find((m) => m.gameId === gameId);
      if (!found) return again(); // the history doesn't have it yet
      const [row] = await withEnemies(call, raw.puuid, [found], enemyCache, isMayhemMatch);
      if (perfFor !== gameId || !row) return;
      const perf = matchPerformance(row);
      watcher.note(`performance: game scored ${perf ? perf.score : 'none (not Mayhem, short, or champion not in the table)'}`);
      if (!perf) return;
      lastPerf = { gameId, championId: row.championId, win: row.win, durationSec: row.durationSec, at: Date.now(), ...perf };
      mainWindow?.webContents.send('perf:last', lastPerf);
    }, (e: unknown) => { watcher.note(`performance: history not read: ${errText(e)}`); again(); });
  }, waits[0]);
}
handle('perf:last', () => lastPerf);
let sentIdentity = '';
function overlayIdentity() {
  const state = { championId: lastPick?.championId ?? null, mode: watcher.state.mode ?? lastPick?.mode ?? null, game: matchEpoch.value ?? null, between: matchEpoch.between, roster: matchEpoch.roster };
  return { state, key: JSON.stringify(state) };
}
handle('overlay:state', () => overlayIdentity().state);
// The window only names the page (champion, mode, lane); the build sent to the client is composed here.
// One write at a time: two overlapping applies would both delete and re-create the rune page.
let applying: Promise<unknown> = Promise.resolve();
handle('lcu:apply', (_e, id: unknown, mode: unknown, position: unknown, flash: unknown) =>
  (applying = applying.catch(() => undefined).then(() => reply(async () => {
    const r = parsePageRequest(id, mode, position);
    if (!watcher.creds) throw new Error('عميل اللعبة غير مفتوح.');
    const page = await services.championPage(r.id, r.mode, r.position);
    const result = await applyAll(lcuCaller(watcher.creds), toPayloads(page), { inChampSelect: watcher.state.phase === 'ChampSelect', uid: randomUUID(), flash: flash === 'D' || flash === 'F' ? flash : null });
    watcher.note(`apply ${r.id}/${r.mode}/${r.position}: ${JSON.stringify(result)}`);
    return result;
  }))),
);
// Profile and match history come from the client itself; without it there is nothing to show.
handle('profile:get', (_e, puuid: unknown) =>
  reply(async () => {
    const id = parsePuuid(puuid);
    if (!watcher.creds) throw new Error('افتح عميل اللعبة لعرض البروفايل وسجل المباريات.');
    const call = lcuCaller(watcher.creds);
    const loaded = await loadProfile(call, id);
    // The enemy champions of each Mayhem game, for the number from 100 (owner 2026-12-05: tanks on the other side raise every number).
    const raw = { ...loaded, matches: await withEnemies(call, loaded.puuid, loaded.matches, enemyCache, isMayhemMatch) };
    // Counts only, no names: enough to tell from a diagnostics export whether the client's answers were read.
    watcher.note(`profile ${id ? 'other' : 'me'}: ranked ${raw.ranked.length}, matches ${raw.matches.length}, recent ${raw.recent.length}`);
    return services.profilePage(raw, id === null);
  }),
);
// Over-the-game window (F7): augments of the picked champion, ranked for Mayhem, all of them for Arena.
const overlay = overlayWindow(root, app.getPath('userData'));
const OVERLAY_KEY = 'F7';
// The game's mode as the client reports it now (it keeps it during the match) wins over the one remembered at the pick.
handle('overlay:data', () => reply(async () => {
  const data = await services.overlayData(lastPick && { ...lastPick, mode: watcher.state.mode ?? lastPick.mode });
  const player = data.champion ? await playerNow(data.champion.id) : undefined;
  return { ...data, game: matchEpoch.value, between: matchEpoch.between, roster: matchEpoch.roster, ...(player?.level === undefined ? {} : { live: { level: player.level, items: player.items, game: matchEpoch.value } }) };
}));
handle('overlay:hide', () => overlay.hide());
handle('overlay:mini', (_e, on: unknown) => overlay.setMini(on === true));
// T404: the cards on offer read from a screenshot of the game's screen; the page matches the words to its champion's cards.
// Owner 2026-12-06: a scan that saw no text at all keeps its picture here (on this machine only), to see what the reader saw.
const cards = cardReader(join(app.getPath('userData'), 'last-empty-scan.png'));
handle('cards:warm', () => cards.warm());
handle('cards:read', () => reply(() => cards.read(overlay.gameRect(), (on) => overlay.veil(on))));
app.on('will-quit', () => cards.close());
// T404 mini read (owner 2026-12-04 «زر صغير اضغطه يقرا، تتغير معي صفحة التطبيق الاساسية واختار منها»): the small button over the game reads
// the cards here, adds a reroll's new cards to the round (src/app/cardRound.ts), and the app's own window shows the round to pick from.
// Codex review (mini read): reads and picks take turns (one lock), every published state gets a new stamp the pick must name, the
// pick itself runs here against the pick log as it is now, and the round is dropped when the match or champion changes or the match ends.
let cardRound: CardRound | undefined;
let roundStamp = 0;
let roundBusy: 'read' | 'pick' | undefined;
/** How many offers F7 ended: a read that started before the last one belongs to the offer that is over. */
let roundEnds = 0;
const liveRound = () => {
  const champion = lastPick?.championId, game = matchEpoch.value;
  return cardRound && activeMayhem() && cardRound.game === game && cardRound.championId === champion ? cardRound : null;
};
/** True while the page shows the stored round (false while it is hidden by a lost client connection). */
let roundShown = false;
const publishRound = (round: CardRound | undefined) => {
  cardRound = round && { ...round, rev: ++roundStamp };
  roundShown = !!cardRound;
  mainWindow?.webContents.send('cards:round', cardRound ?? null);
  if (cardRound) overlay.round(cardRound); // F7 shows the read cards too
};
/** Called on every client state change: a round of another match or champion, or after the match, is gone from main and from the page.
 *  A failed client poll reads as Disconnected: the round is kept but hidden from the page (no pick while it can't be checked), and shown
 *  again, with a new stamp, once the same match and champion are back; it is dropped only on a confirmed change (Codex reviews 2 and 3). */
const dropStaleRound = () => {
  if (!cardRound) return;
  if (watcher.state.phase === 'Disconnected') {
    if (roundShown) { roundShown = false; mainWindow?.webContents.send('cards:round', null); }
  } else if (!liveRound()) publishRound(undefined);
  else if (!roundShown) publishRound(cardRound);
};
const heldNow = (game: number, champion: number) => {
  try { return picks.get(game, champion)?.held.map((h) => h.id) ?? []; } catch { return []; } // no pick log yet: nothing held
};
const sameMatch = (game: number, champion: number) => activeMayhem() && lastPick?.championId === champion && matchEpoch.value === game;
handle('cards:mini', () => reply(async () => {
  if (roundBusy) throw new Error(roundBusy === 'read' ? 'جارٍ القراءة' : 'جارٍ تسجيل الاختيار');
  const champion = lastPick?.championId, game = matchEpoch.value;
  if (!activeMayhem() || champion === undefined || game === undefined) {
    // Error reports: why a read was refused (owner 12-05: his brother's reads said no cards).
    logError('cards', `read refused: phase ${watcher.state.phase}, mode ${watcher.state.mode ?? lastPick?.mode ?? 'unknown'}, champion ${champion === undefined ? 'unknown' : 'known'}, match ${game === undefined ? 'none' : 'yes'}`);
    throw new Error(NO_MATCH_READ);
  }
  roundBusy = 'read';
  const ends = roundEnds;
  retryUnsaved();
  try {
    const r = await cards.read(overlay.gameRect(), (on) => overlay.veil(on));
    const data = await services.overlayData({ ...lastPick!, mode: watcher.state.mode ?? lastPick!.mode });
    if (!sameMatch(game, champion) || data.champion?.id !== champion) throw new Error('تغيّرت المباراة أثناء القراءة');
    if (ends !== roundEnds) throw new Error('أخذت بطاقة أثناء القراءة: اقرأ العرض التالي');
    const hits = matchCards(r.lines, data.augments, MAX_READ, r.layout).map((h) => h.id);
    if (!hits.length) logError('cards', `read found no cards: ${r.lines.length} lines, ${r.lines.reduce((n, l) => n + l.words.length, 0)} words, ${r.ms.total} ms, ${r.attempts > 1 ? 'screen copy tried' : 'one picture'}${r.kept ? ', first picture kept' : ''}, game ${r.game ? `${r.game.width}x${r.game.height} (${r.game.from})` : 'not found'}`);
    else if (r.attempts > 1) logError('cards', `screen copy read ${hits.length} cards after the first picture read none (${r.ms.total} ms${r.kept ? ', first one kept' : ''})`);
    const next = addRead(liveRound() ?? undefined, game, champion, hits, heldNow(game, champion));
    if (next.full) throw new Error('وصلت حد القراءات لهذا العرض: اختر بطاقة');
    publishRound(next);
    return { read: hits.length, fresh: next.fresh.length, total: next.ids.length, ms: r.ms.total };
  } finally { roundBusy = undefined; }
}));
handle('cards:round', () => liveRound());
// Owner 2026-12-26 «لما امسح البطايق واختار، يبقى المسح للجولة الثانية … تتراكم البطايق»: a pick in F7 that the pick log could not take
// (no active match seen yet at the first offer, so the mark stayed local) left the round in main, and the next read added to it. F7 now
// says it took a card from the offer; the round ends here on that word alone, and the next read starts a new one.
// It names the offer (match and champion) it was drawn from, so a round hidden by a lost connection ends too, and an older window ends nothing else (Codex T784).
handle('cards:end', (_e, game: unknown, championId: unknown) => reply(async () => {
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  const { ends, clear } = offerEnded(cardRound, { game: num(game), championId: num(championId) }, { game: matchEpoch.value, championId: lastPick?.championId });
  if (ends) roundEnds++;
  if (clear) publishRound(undefined);
  return null;
}));
// Owner 2026-12-05 «اذا جاني اختيار بطاقة عشوائية، التصوير مايظهر البطاقة، هل يمكنني اضافتها يدويا؟», preview «اعتمد»: a card the read missed,
// added by hand on the cards page; it joins the round (and F7) like a read card, marked as hand-added in the offer log.
handle('cards:add', (_e, rev: unknown, id: unknown) => reply(async () => {
  if (roundBusy) throw new Error(roundBusy === 'read' ? 'جارٍ القراءة: أعد المحاولة بعدها' : 'جارٍ تسجيل الاختيار');
  const champion = lastPick?.championId, game = matchEpoch.value;
  if (!activeMayhem() || champion === undefined || game === undefined) throw new Error('الإضافة أثناء مباراة Mayhem فقط');
  if (typeof id !== 'number' || !(await markableInMayhem((await services.augments()).augments, id))) throw new Error('بطاقة غير معروفة');
  if (!sameMatch(game, champion)) throw new Error('تغيّرت المباراة');
  const round = liveRound();
  if ((round?.rev ?? null) !== (rev ?? null)) throw new Error('تغيّرت البطاقات: أعد الإضافة من الصفحة الحالية');
  publishRound(addManual(round ?? undefined, game, champion, id, heldNow(game, champion)));
}));
// Owner 2026-12-05 (Transmute → Tap Dancer in his Jax game): a held Transmute card is replaced in the pick log by the card it became, and
// the pair is kept for study in transmute-log.jsonl beside the offer log (game id, champion, the two card ids; no names).
const transmuteLogFile = () => join(dirname(services.mayhemFile), 'transmute-log.jsonl');
handle('cards:transmute', (_e, game: unknown, championId: unknown, from: unknown, to: unknown) => reply(async () => {
  const all = (await services.augments()).augments;
  const card = all.find((a) => typeof from === 'number' && a.ids.includes(from));
  if (!card || !/^Transmute: /.test(card.enName)) throw new Error('ليست بطاقة تحويل');
  const marked = await picks.replace(game, championId, from, to);
  overlay.picks(marked);
  mainWindow?.webContents.send('cards:held');
  const gameId = matchEpoch.gameId ?? sessionGameId();
  const line = { v: 1, at: new Date().toISOString(), gameId, championId, from, to };
  if (gameId) void appendFile(transmuteLogFile(), `${JSON.stringify(line)}\n`, 'utf8').catch((e: unknown) => watcher.note(`transmute log not saved: ${errText(e)}`));
  else watcher.note('transmute log not saved: game id unknown');
  return marked;
}));
/** The offer log for picked rounds (Codex reviews 3-6). Each pick's round is checked against the match once, given its own key (also
 *  written in its offer-log line as `sub`), and kept in a small file beside the settings BEFORE the card is marked; it leaves that file
 *  only once its line is in the offer log. Writes are tried again (3, 10, 30 s, then with every later read or pick, and after a restart),
 *  and a kept round whose line is already in the offer log (the app closed between the two writes) is not written again. */
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const offerLogFile = join(dirname(services.mayhemFile), 'offer-log.jsonl');
/** `marked`: the card's mark is in the pick log; only such rounds are written after a restart (Codex review 7). */
type Kept = { entry: OfferEntry; picked: number; marked: boolean };
const keptRounds = new Map<string, Kept>();
const keptFile = join(app.getPath('userData'), 'offer-log-pending.json');
/** The kept rounds to disk, replaced whole (a temporary file, then a rename), synchronously so a quit never cuts it short. */
const persistKept = (): boolean => {
  try {
    writeFileSync(`${keptFile}.tmp`, JSON.stringify([...keptRounds].map(([key, k]) => [key, k.entry, k.picked, k.marked])), 'utf8');
    renameSync(`${keptFile}.tmp`, keptFile);
    return true;
  } catch (e) { watcher.note(`offer log (mini read) pending file not written: ${errText(e)}`); return false; }
};
const keptLoaded = (async () => {
  let text: string;
  try { text = await readFile(keptFile, 'utf8'); } catch { return; } // none kept
  const written = new Set<string>();
  try {
    for (const line of (await readFile(offerLogFile, 'utf8')).split('\n')) {
      try { const sub = (JSON.parse(line) as { sub?: unknown }).sub; if (typeof sub === 'string') written.add(sub); } catch { /* not a line */ }
    }
  } catch { /* no offer log yet */ }
  try {
    for (const [key, entry, picked, marked] of JSON.parse(text) as [unknown, OfferEntry, unknown, unknown][]) {
      // A round kept before its mark finished (the app closed during it) is not a pick: dropped.
      if (marked === true && typeof key === 'string' && key.startsWith('mini:') && !written.has(key) && entry && typeof entry === 'object' && entry.sub === key && typeof picked === 'number') keptRounds.set(key, { entry, picked, marked: true });
    }
  } catch { /* unreadable: nothing kept */ }
  persistKept();
})();
// Kept rounds from the last run are written at start, not only with the next read or pick (Codex review 7), once the app's window has
// loaded, so its «saved» note has a page to reach (Codex review 8). The pending file never shipped in an older form: no old rows to read.
void app.whenReady().then(() => keptLoaded).then(() => {
  const wc = mainWindow?.webContents;
  if (wc && wc.isLoading()) wc.once('did-finish-load', retryUnsaved);
  else setTimeout(retryUnsaved, 3_000);
});
/** One kept round to the offer log; true once its line is there (a write of the same key already done counts). */
const saveKept = (key: string, waits = [3_000, 10_000, 30_000]): Promise<boolean> => {
  const kept = keptRounds.get(key);
  if (!kept) return Promise.resolve(true);
  return offers.write(kept.entry, key).then(() => { keptRounds.delete(key); persistKept(); return true; }, (e: unknown) => {
    watcher.note(`offer log (mini read) not saved: ${errText(e)}`);
    if (!waits.length) return false;
    return new Promise<boolean>((r) => setTimeout(() => r(saveKept(key, waits.slice(1))), waits[0]));
  });
};
/** One more try for each kept round; a success is told to the page with its card (Codex review 5). */
const retryUnsaved = () => void keptLoaded.then(() => {
  for (const key of [...keptRounds.keys()]) {
    if (!keptRounds.get(key)?.marked) continue; // a pick still being marked: its own save follows the mark
    const picked = keptRounds.get(key)?.picked;
    void saveKept(key, []).then((ok) => { if (ok) mainWindow?.webContents.send('cards:saved', { key, picked, saved: true }); });
  }
});
/** The pick log as main holds it now; null when there is none yet. */
const logNow = (game: number, champion: number) => { try { return picks.get(game, champion); } catch { return null; } };
/** «اخترتها» on the cards page: marks the card in the pick log, then saves the round to the offer log, then ends the round. */
handle('cards:pick', (_e, rev: unknown, id: unknown, fit: unknown, logVersion: unknown) => reply(async () => {
  if (roundBusy) throw new Error(roundBusy === 'read' ? 'جارٍ القراءة: أعد الضغط بعدها' : 'جارٍ تسجيل الاختيار');
  const round = liveRound();
  if (!round || round.rev !== rev || typeof id !== 'number' || !round.ids.includes(id)) throw new Error('تغيّرت البطاقات: اختر من الصفحة الحالية');
  const { game, championId } = round;
  // Codex review 2: a mark still being recorded, or any change to the log since the page was drawn (its numbers used the held cards
  // then): the page is drawn again first.
  const changed = () => { const s = logNow(game, championId); return (s?.pending ?? 0) > 0 || (s?.version ?? null) !== logVersion; };
  const held = logNow(game, championId)?.held.map((h) => h.id) ?? [];
  // A card of this round taken meanwhile (in F7): this round's offer is over; marking another card would be a second pick.
  if (round.ids.some((c) => held.includes(c))) { publishRound(undefined); throw new Error('أخذت بطاقة من هذا العرض في F7: اقرأ العرض التالي'); }
  if (changed()) { publishRound(round); throw new Error('تغيّرت بطاقاتك: راجع الأرقام واختر من جديد'); }
  roundBusy = 'pick';
  try {
    retryUnsaved();
    // The offer-log entry is checked against the match now, before the mark: if it can't be saved (the match's id not read yet), nothing
    // is marked and the round stays, so the pick can be pressed again (Codex review 4).
    const raw = { game, championId, held, offered: round.ids, picked: id, reads: round.reads, ...(round.manual?.length ? { manual: round.manual } : {}), ...(Array.isArray(fit) && fit.length ? { fit } : {}) };
    const checked = await offers.check(raw).catch((e: unknown) => { watcher.note(`offer log (mini read) refused: ${errText(e)}`); return null; });
    if (!checked) throw new Error('تعذّر تجهيز حفظ العرض: أعد الضغط بعد لحظة');
    await keptLoaded;
    // Checked again after those waits, with no await between this check and the mark taking its place in the log's line.
    if (liveRound()?.rev !== round.rev) throw new Error('تغيّرت البطاقات: اختر من الصفحة الحالية');
    if (changed()) { publishRound(round); throw new Error('تغيّرت بطاقاتك: راجع الأرقام واختر من جديد'); }
    // Its own key, unique across restarts; kept on disk before the mark (Codex review 6).
    const key = `mini:${randomUUID()}`;
    // If even that small file can't be written, nothing is marked: the round stays to be pressed again (Codex review 7).
    keptRounds.set(key, { entry: { ...checked, sub: key }, picked: id, marked: false });
    if (!persistKept()) { keptRounds.delete(key); throw new Error('تعذّر حفظ العرض على القرص: أعد الضغط'); }
    let marked: Awaited<ReturnType<typeof picks.mark>>;
    try { marked = await picks.mark(game, championId, id, true); } catch (e) { keptRounds.delete(key); persistKept(); throw e; }
    overlay.picks(marked);
    keptRounds.get(key)!.marked = true;
    // The mark stands now; a passing write failure gets one more try (the append right below also ends it on success, Codex review 8).
    if (!persistKept()) persistKept();
    publishRound(undefined);
    const save = saveKept(key);
    const first = await Promise.race([save, new Promise<'later'>((r) => setTimeout(() => r('later'), 2_000))]);
    // A save still running: its outcome reaches the page when it ends, with its key and card (Codex reviews 3-6).
    if (first === 'later') void save.then((saved) => mainWindow?.webContents.send('cards:saved', { key, picked: id, saved }));
    return { saved: first === true, retrying: first === 'later', key };
  } finally { roundBusy = undefined; }
}));
// Mayhem build from Gemini, with the owner's key from settings.
const aiKey = aiKeyStore(app.getPath('userData'));
handle('ai:key:has', async () => (await aiKey.get().catch(() => null)) !== null);
handle('ai:key:set', (_e, key: unknown) => reply(() => aiKey.set(key)));
handle('ai:key:clear', () => reply(() => aiKey.clear()));
// The last augments asked about, from the app or F7: F7 opens on them, and the cached answer shows at once.
let lastAi: { championId: number; augmentIds: number[] } | null = null;
handle('ai:build', (_e, championId: unknown, augmentIds: unknown) =>
  reply(async () => {
    const [id] = parseIds([championId]);
    const key = await aiKey.get();
    if (!key) throw new Error('أضف مفتاح Gemini من الإعدادات أولاً.');
    lastAi = { championId: id, augmentIds: parseIds(augmentIds) };
    return services.aiBuild(id, lastAi.augmentIds, geminiPost(key, fetchImpl));
  }),
);
handle('ai:last', () => lastAi);
// The loading screen's teams: champions and solo ranks (the client's own data, nine reads per game, cached), and how
// the teams compare. null before a game is loaded.
const rankCache = new Map<string, RankedQueue[]>();
/** T855: the players seen so far of one match (its number and his champion). */
let teamsKept: { key: string; teams: { mine: GamePlayer[]; enemy: GamePlayer[] } } | undefined;
/** The players of this match, the fullest list of each side seen so far: the teams tab, the build and the cards read the same ones (T857). */
function matchTeams(team?: 'ORDER' | 'CHAOS') {
  if (matchEpoch.between) return null;
  matchEpoch.remember(watcher.state.phase, watcher.session);
  const key = `${matchEpoch.value}|${matchEpoch.gameId ?? ''}|${lastPick?.championId}`; // T859: what was seen before the match had its id is not carried past it
  const teams = fullestTeams(teamsKept?.key === key ? teamsKept.teams : undefined, teamsInGame(matchSession(), lastPick?.championId, team));
  if (teams) teamsKept = { key, teams };
  return teams;
}
handle('game:teams', () =>
  reply(async (): Promise<GameTeams | null> => {
    const game = matchEpoch.value;
    if (matchEpoch.between) return null; // T853: the session may still hold the last match
    const team = (await liveNow())?.active?.team;
    if (matchEpoch.value !== game || matchEpoch.between) return null;
    const teams = matchTeams(team), roster = matchEpoch.roster;
    const creds = watcher.creds;
    if (!teams || !creds) return null;
    const call = lcuCaller(creds);
    const rank = async (puuid: string) => {
      if (!puuid) return null;
      if (!rankCache.has(puuid)) rankCache.set(puuid, toRanked(await call('GET', `/lol-ranked/v1/ranked-stats/${puuid}`).catch(() => null)));
      const r = rankCache.get(puuid)!;
      const q = r.find((x) => x.queue === 'solo') ?? r[0];
      return q ? { tier: q.tier, division: q.division } : null;
    };
    const withRank = (list: GamePlayer[]) => Promise.all(list.map(async (p) => ({ championId: p.championId, name: p.name, rank: await rank(p.puuid) })));
    const [mine, enemy] = await Promise.all([withRank(teams.mine), withRank(teams.enemy)]);
    const summary = await services.teamSummary(mine.map((p) => p.championId), enemy.map((p) => p.championId));
    return matchEpoch.roster === roster ? { game, mine, enemy, summary } : null; // T853: read across two matches: neither's
  }),
);
handle('mayhem:fit', (_e, augmentIds: unknown) => reply(() => services.augmentFit(parseIds(augmentIds))));
handle('mayhem:effects', () => reply(() => services.augmentEffect()));
handle('mayhem:open', (_e, id: unknown) => reply(() => services.openAugments(Number(id))));
// Champ select sends his champion, the bench and his allies: up to 15 (the owner, 2026-11-06: no ranking showed with a full bench).
handle('mayhem:strengths', (_e, ids: unknown) => reply(() => services.championStrengths(parseIds(ids, 20))));
// In a loaded game both teams are known: items and cards answer them.
// Once the match runs, the enemies' real items from the game's own API (src/lcu/liveGame.ts), read at most every 20 s.
let live: { at: number; snapshot: LiveSnapshot | null } = { at: 0, snapshot: null };
let livePending: Promise<LiveSnapshot | null> | undefined;
const liveNow = async (fresh = false) => {
  if (watcher.state.phase !== 'InProgress') return null;
  if (fresh || Date.now() - live.at > 20_000) {
    if (!livePending) {
      const epoch = matchEpoch.value;
      livePending = liveSnapshot().then((snapshot) => {
        if (matchEpoch.value !== epoch || watcher.state.phase !== 'InProgress') return null;
        live = { at: Date.now(), snapshot };
        return snapshot;
      }).finally(() => { livePending = undefined; });
    }
    return livePending;
  }
  return live.snapshot;
};
// A Mayhem match running now: the only time the pick log is served or certified.
const activeMayhem = () => watcher.state.phase === 'InProgress' && (watcher.state.mode ?? lastPick?.mode) === 'mayhem';
// His live state; the pick log opens at the first reading main sees in a match, with the identity checked after every wait (readActive).
const playerNow = (id: number, fresh = false) => readActive({
  desk: picks, game: () => matchEpoch.value, champion: () => lastPick?.championId, active: activeMayhem, championId: id,
  snapshot: () => liveNow(fresh), aliasOf: async (cid) => (await services.champions()).find((c) => c.id === cid)?.alias,
});
// The F7 pick log (src/main/pickLog.ts): main keeps it for the running match; the page sends only the augment and whether it is marked.
const picks = createPickDesk({
  game: () => matchEpoch.value,
  champion: () => lastPick?.championId,
  active: activeMayhem,
  readLive: async (id) => { const p = await playerNow(id, true); return p && { level: p.level, belowThree: p.belowThree }; },
  knownAugment: async (id) => markableInMayhem((await services.augments()).augments, id), // T050: by its pools, not its id's size
});
// A card of the read round taken in F7 ends that round on the app's page too (owner 2026-12-05: the list stayed after he took a card);
// any mark tells the page, which then asks for a Transmute's result.
handle('picks:mark', (_e, game: unknown, championId: unknown, id: unknown, on: unknown) => reply(async () => {
  const marked = await picks.mark(game, championId, id, on);
  if (on === true && typeof id === 'number' && liveRound()?.ids.includes(id)) { roundEnds++; publishRound(undefined); } // a read still running is of this offer
  mainWindow?.webContents.send('cards:held');
  return marked;
}));
handle('picks:declare', (_e, game: unknown, championId: unknown) => reply(async () => picks.declare(game, championId)));
// T537: opened in the middle of a match, the pick log is empty: the cards of this match's rounds in offer-log.jsonl come back, once per match.
let restoredFor = '';
const restorePicks = async () => {
  const game = matchEpoch.value, championId = lastPick?.championId, gameId = matchEpoch.gameId ?? sessionGameId();
  if (!activeMayhem() || championId === undefined || !gameId) return;
  const key = `${game}/${championId}/${gameId}`;
  if (restoredFor === key) return;
  restoredFor = key;
  const ids = heldInLog(await readFile(offerLogFile, 'utf8').catch(() => ''), gameId, championId);
  if (ids.length && await picks.restore({ game, championId }, ids)) mainWindow?.webContents.send('cards:held');
};
handle('picks:get', (_e, game: unknown, championId: unknown, wait: unknown) => reply(async () => (await restorePicks().catch(() => undefined), wait === true ? picks.whenRecorded(game, championId) : picks.get(game, championId))));
// T308: the offer he typed into F7 and the card he took, one line per round in offer-log.jsonl beside the collected games (no names).
// The game id: the epoch's, or read from the session now (the epoch only sees polls that changed the state, Codex review).
const sessionGameId = () => { const id = (matchSession() as { gameData?: { gameId?: unknown } } | null | undefined)?.gameData?.gameId; return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined; };
const offers = createOfferLog({
  file: offerLogFile, gameId: () => matchEpoch.gameId ?? sessionGameId(), epoch: () => matchEpoch.value,
  champion: () => lastPick?.championId, active: activeMayhem, knownAugment: async (id) => markableInMayhem((await services.augments()).augments, id),
});
handle('offers:log', (_e, entry: unknown) => reply(() => offers.record(entry)));
// T564 (owner 2026-12-24): his own champion's live numbers of a Mayhem match, kept in a small file per match on this machine
// (src/main/liveStats.ts), to check the simulator's readings against the game. Only where the owner's admin key file exists: on a
// friend's machine nobody would read the files. The key itself is not read here.
const liveStats = createLiveStats({
  dir: join(app.getPath('userData'), 'live-stats'), read: activePlayerReader(), items: async () => (await liveNow())?.active?.items,
  active: activeMayhem, gameId: () => matchEpoch.gameId ?? sessionGameId(), championId: () => lastPick?.championId, note: (text) => watcher.note(text),
});
const liveStatsWanted = () => access(join(app.getPath('userData'), 'admin-key.txt')).then(() => true, () => false);
// The page's own claims about history are dropped (parseAugmentProgress); what the log holds is added only for the exact augments it logged.
const withLog = (id: number, augmentIds: number[], timing: ReturnType<typeof parseAugmentProgress>) => withPickLog(picks, id, augmentIds, timing);
handle('game:progress', (_e, championId: unknown, fresh: unknown) => reply(async () => {
  const [id] = parseIds([championId]);
  const player = await playerNow(id, fresh === true);
  return { game: matchEpoch.value, ...(player?.level === undefined ? {} : { level: player.level, items: player.items }) };
}));
const teamsNow = async () => {
  const snapshot = await liveNow();
  const t = matchTeams(snapshot?.active?.team);
  const ids = (list: GamePlayer[]) => list.map((p) => p.championId).filter((id) => id > 0);
  if (!t) return undefined;
  const enemies = ids(t.enemy);
  const byAlias = snapshot?.enemies ?? snapshot?.players;
  const champs = byAlias ? await services.champions().catch(() => []) : [];
  const enemyItems = Object.fromEntries(enemies.flatMap((id) => { const alias = champs.find((c) => c.id === id)?.alias; const held = alias ? byAlias?.[alias]?.items : undefined; return held === undefined ? [] : [[id, held]]; }));
  return { allies: ids(t.mine).filter((id) => id !== lastPick?.championId), enemies, ...(Object.keys(enemyItems).length ? { enemyItems } : {}) };
};
handle('build:stackBase', (_e, championId: unknown) => reply(() => services.stackBase(parseIds([championId])[0]!)));
handle('build:engine', (_e, championId: unknown, augmentIds: unknown, followLines: unknown, owned: unknown, style: unknown, stacks: unknown, progress: unknown) =>
  reply(async () => {
    const [id] = parseIds([championId]);
    const parsed = parseAugmentProgress(progress), player = await playerNow(id);
    const timing = withLog(id, parseIds(augmentIds), player?.level === undefined ? parsed : { ...parsed, level: player.level, ...(player.ranks ? { abilityRanks: player.ranks } : {}) });
    return services.mathBuild(id, parseIds(augmentIds), player?.items ?? (Array.isArray(owned) ? parseIds(owned) : []), await teamsNow(), style === 'ap' || style === 'ad' || style === 'tank' || style === 'aphp' ? style : undefined, typeof stacks === 'number' && Number.isFinite(stacks) && stacks >= 0 && stacks <= 100000 ? stacks : undefined, timing);
  }),
);
handle('build:styles', (_e, championId: unknown, augmentIds: unknown, progress: unknown) =>
  reply(() => {
    const [id] = parseIds([championId]);
    return services.buildStyles(id, Array.isArray(augmentIds) ? parseIds(augmentIds) : [], parseAugmentProgress(progress));
  }),
);
handle('build:cardvalues', (_e, championId: unknown, augmentIds: unknown, itemIds: unknown, progress: unknown, offered: unknown, style: unknown, stacks: unknown) =>
  reply(async () => {
    const [id] = parseIds([championId]);
    const parsed = parseAugmentProgress(progress), player = await playerNow(id);
    const timing = withLog(id, parseIds(augmentIds), player?.level === undefined ? parsed : { ...parsed, level: player.level, ...(player.ranks ? { abilityRanks: player.ranks } : {}) });
    return services.cardValues(id, parseIds(augmentIds), player?.items ?? (Array.isArray(itemIds) ? parseIds(itemIds) : []), await teamsNow(), timing, offered === undefined ? [] : parseIds(offered, 4), style === 'ap' || style === 'ad' || style === 'tank' || style === 'aphp' ? style : undefined, typeof stacks === 'number' && Number.isFinite(stacks) && stacks >= 0 && stacks <= 100000 ? stacks : undefined);
  }),
);
// T052: one held card's partners, for the same state the card values read (the live level, ranks and items when the game is running).
handle('build:partners', (_e, championId: unknown, augmentIds: unknown, itemIds: unknown, focusId: unknown, progress: unknown, style: unknown, stacks: unknown) =>
  reply(async () => {
    const [id] = parseIds([championId]);
    const [focus] = parseIds([focusId]);
    const parsed = parseAugmentProgress(progress), player = await playerNow(id);
    const timing = withLog(id, parseIds(augmentIds), player?.level === undefined ? parsed : { ...parsed, level: player.level, ...(player.ranks ? { abilityRanks: player.ranks } : {}) });
    return services.cardPartners(id, parseIds(augmentIds), player?.items ?? (Array.isArray(itemIds) ? parseIds(itemIds) : []), focus, await teamsNow(), timing, style === 'ap' || style === 'ad' || style === 'tank' || style === 'aphp' ? style : undefined, typeof stacks === 'number' && Number.isFinite(stacks) && stacks >= 0 && stacks <= 100000 ? stacks : undefined);
  }),
);
handle('build:experimental', (_e, championId: unknown, augmentIds: unknown) =>
  reply(() => {
    const [id] = parseIds([championId]);
    return services.experimentalBuild(id, parseIds(augmentIds));
  }),
);
// In exclusive fullscreen (WindowMode 0) the game draws over every window, F7's included; Borderless is 2. The setting
// is the player's own, changed only from the button in settings, through the client so it is kept with the account.
const GAME_SETTINGS = '/lol-game-settings/v1/game-settings';
const windowMode = async () => {
  if (!watcher.creds) return null;
  const s = (await lcuCaller(watcher.creds)('GET', GAME_SETTINGS)) as { General?: { WindowMode?: unknown } } | null;
  return typeof s?.General?.WindowMode === 'number' ? s.General.WindowMode : null;
};
handle('game:windowMode', () => reply(windowMode));
handle('game:borderless', () =>
  reply(async () => {
    if (!watcher.creds) throw new Error('افتح عميل اللعبة أولاً.');
    const call = lcuCaller(watcher.creds);
    await call('PATCH', GAME_SETTINGS, { General: { WindowMode: 2 } });
    await call('POST', '/lol-game-settings/v1/save').catch(() => undefined); // writes game.cfg; a client without it keeps the PATCH
    return windowMode();
  }),
);
// register() returns false when another app already holds the key
const registerOverlayKey = () => {
  globalShortcut.unregister(OVERLAY_KEY);
  return globalShortcut.register(OVERLAY_KEY, () => {
    overlay.toggle();
    if (lastPhase === 'InProgress') {
      const game = matchEpoch.value;
      void gameWindowRect().then((rect) => {
        if (rect && lastPhase === 'InProgress' && matchEpoch.value === game) overlay.setGame(screen.screenToDipRect(null, rect));
      });
    }
  });
};
handle('overlay:enabled', (_e, on: unknown) => {
  overlayOn = on === true;
  globalShortcut.unregister(OVERLAY_KEY);
  return on === true ? registerOverlayKey() : false;
});
// Owner 2026-12-22 «اضف خيار بالبرنامج البحث عن لعبة ... حارس يرجع الf7 يدوي»: the game's window is looked for again, the F7 key is
// taken again (while F7 is on in settings), and F7 is made again if needed and shown over the game. The reply says what was found.
handle('overlay:rescue', () => reply(async () => {
  const rect = await gameWindowRect();
  const key = overlayOn ? registerOverlayKey() : false;
  overlay.rescue(rect ? screen.screenToDipRect(null, rect) : null);
  const mode = await windowMode().catch(() => null);
  return { game: !!rect, key, on: overlayOn, fullscreen: mode === 0 };
}));
handle('share:enabled', (_e, on: unknown) => {
  shareOn = on === true;
  return Boolean(SHARE_URL);
});
// Codex review 3 (T419 P1): error reports have their own yes, asked once of every player (game sharing never agreed to them).
let errorsOn = false;
handle('errors:enabled', (_e, on: unknown) => {
  errorsOn = on === true;
  if (errorsOn) reportSoon();
  else if (reportTimer) { clearTimeout(reportTimer); reportTimer = undefined; }
  return Boolean(SHARE_URL);
});
// Error reports: sent with the player's yes, a minute after it is given, after each collection and every 15 minutes (only new lines travel).
let reporting: Promise<unknown> | undefined;
function reportErrors() {
  if (!errorsOn || !SHARE_URL || reporting) return;
  // A failed report is noted, not logged: logging it would make the next report about itself.
  reporting = sendErrorReport({ logFile, url: SHARE_URL, fetchImpl, app: app.getVersion(), os: `windows ${release()}` })
    .then((n) => n && watcher.note(`error report: ${n} kinds sent`), (err) => watcher.note(`error report: ${err instanceof Error ? err.message : String(err)}`))
    .finally(() => { reporting = undefined; });
}
let reportTimer: ReturnType<typeof setTimeout> | undefined;
function reportSoon() {
  if (reportTimer) return;
  reportTimer = setTimeout(() => { reportTimer = undefined; reportErrors(); }, 60_000);
}
setInterval(reportErrors, 15 * 60_000).unref();
// F7 on the phone (off by default): served on the home network only while turned on in settings. The key is made once
// and kept, so the phone's saved link keeps working.
let web: Server | undefined;
const webKey = async () => {
  const file = join(app.getPath('userData'), 'web-key.txt');
  const saved = await readFile(file, 'utf8').then((t) => t.trim(), () => '');
  if (/^[\w-]{16,}$/.test(saved)) return saved;
  const key = randomBytes(12).toString('base64url');
  await writeFile(file, key);
  return key;
};
handle('web:enabled', (_e, on: unknown) =>
  reply(async () => {
    web?.close();
    web = undefined;
    if (on !== true) return { url: null };
    const ip = lanAddress();
    if (!ip) throw new Error('الكمبيوتر غير متصل بشبكة منزلية (واي فاي أو كابل).');
    const server = webServer(root, handlers, await webKey());
    await new Promise<void>((ok, fail) => server.once('error', fail).listen(WEB_PORT, '0.0.0.0', ok)).catch((err: NodeJS.ErrnoException) => {
      throw new Error(err.code === 'EADDRINUSE' ? `المنفذ ${WEB_PORT} يستخدمه برنامج آخر.` : err.message);
    });
    server.on('error', (err) => logError('web', err));
    web = server;
    return { url: `http://${ip}:${WEB_PORT}/?k=${await webKey()}` };
  }),
);
// A friend's phone could not open the page (owner 2026-11-27): the old hint said to pick private networks in Windows' firewall prompt, but a
// home network often counts as public, and a cancelled prompt leaves a block rule that beats any allow. One elevated netsh run (Windows asks
// first) drops this app's inbound rules and allows it, and its port, on every network type. Never served to the phone (not in WEB_CHANNELS).
handle('web:firewall', () =>
  reply(async () => {
    if (process.platform !== 'win32') return { ok: false };
    const exe = process.execPath;
    const rule = (s: string) => `netsh advfirewall firewall ${s}`;
    const cmd = [
      rule('delete rule name="uncle gragas.exe" dir=in'), rule('delete rule name="Uncle Gragas phone" dir=in'), rule('delete rule name="Uncle Gragas phone port" dir=in'),
      rule(`add rule name="Uncle Gragas phone" dir=in action=allow program="${exe}" enable=yes profile=any`),
      rule(`add rule name="Uncle Gragas phone port" dir=in action=allow protocol=TCP localport=${WEB_PORT} profile=any`),
    ].join(' & ');
    // shortcut: Start-Process gives no exit code of the elevated cmd; a declined UAC prompt is the only failure reported.
    await new Promise<void>((ok, fail) => execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process cmd -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '/c ${cmd.replace(/'/g, "''")}'`], (err) => (err ? fail(new Error('لم يُسمح بالتغيير (رُفض طلب ويندوز).')) : ok())));
    return { ok: true };
  }),
);
const updateKey = aiKeyStore(app.getPath('userData'), 'update-key.bin', 'هذا لا يبدو مفتاح تحديث: الصقه كاملاً بلا مسافات.');
const updates = appUpdater(() => mainWindow, SHARE_URL, updateKey.get);
handle('update:key:has', async () => (await updateKey.get().catch(() => null)) !== null);
handle('update:key:set', (_e, key: unknown) => reply(() => updateKey.set(key)));
handle('update:status', () => ({ version: app.getVersion(), status: updates.status }));
handle('update:check', () => updates.check());
handle('update:install', () => updates.install());
handle('diagnostics:export', () => reply(async () => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'تصدير التشخيص',
    defaultPath: join(app.getPath('desktop'), `uncle-gragas-diagnostics-${Date.now()}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { saved: null };
  const creds = watcher.creds;
  const mayhemAugments = creds
    ? await (async () => {
        const call = lcuCaller(creds);
        const me = (await call('GET', '/lol-summoner/v1/current-summoner')) as { puuid?: string } | null;
        const list = await call('GET', `/lol-match-history/v1/products/lol/${me?.puuid}/matches?begIndex=0&endIndex=49`);
        return mayhemAugmentCheck(list, (id) => call('GET', `/lol-match-history/v1/games/${id}`));
      })().catch((err) => ({ error: err instanceof Error ? err.message : String(err) }))
    : 'عميل اللعبة غير مفتوح';
  const errors = await readFile(logFile, 'utf8').then((t) => t.split('\n').slice(-200), () => []);
  await writeFile(filePath, JSON.stringify({ ...(watcher.report(app.getVersion()) as object), mayhemAugments, errors }, null, 2));
  return { saved: filePath };
}));

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 860,
    title: 'Uncle Gragas',
    icon: join(root, 'static/icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#070720',
    webPreferences: {
      preload: join(root, 'static/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = win;
  // The hidden F7 window still counts as open: without this, closing the app left it running unseen.
  win.on('closed', () => {
    mainWindow = undefined;
    app.quit();
  });
  void win.loadFile(join(root, 'static/index.html'));
}

app.whenReady().then(() => {
  createWindow();
  services.warm();
  setTimeout(() => { if (lastPhase !== 'InProgress') void services.warmGames(); }, 4_000).unref(); // T831
  watcher.start();
  setInterval(retryGameChampion, 3_000); // T408: a game's champion is looked for again until found
  void liveStatsWanted().then((wanted) => { if (wanted) setInterval(() => void liveStats.tick(), LIVE_STATS.everyMs); });
  overlay.prepare();
  void updates.check();
  // The app stays open for days: look again every half hour, but never start a download during a game.
  setInterval(() => {
    const { state } = updates.status;
    if (lastPhase !== 'InProgress' && state !== 'downloading' && state !== 'ready') void updates.check();
  }, 30 * 60_000);
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
