// In a browser (the phone page) there is no preload: the same calls go to the app over HTTP. In the app's own F7
// window the preload has already set window.lolh, and this does nothing.
if (!window.lolh) {
  const call = (channel) => async (...args) => {
    const r = await fetch(`/ipc/${channel}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args) });
    if (!r.ok) return { error: r.status === 403 ? 'افتح الرابط من إعدادات البرنامج من جديد.' : `الخادم ردّ ${r.status}` };
    return r.json();
  };
  const fail = (channel) => (...args) => call(channel)(...args).catch(() => ({ error: 'البرنامج على الكمبيوتر غير متصل.' }));
  document.documentElement.classList.add('web');
  // A phone screen: the small layout, unless already chosen on this phone.
  try {
    if (innerWidth < 700 && !localStorage.getItem('overlayLarge')) localStorage.setItem('overlayLarge', 'normal');
  } catch {
    // storage unavailable: keep the default
  }
  window.lolh = {
    overlayData: fail('overlay:data'),
    aiBuild: fail('ai:build'),
    lastAiPicks: () => call('ai:last')().catch(() => null),
    augmentFit: fail('mayhem:fit'),
    augmentEffects: fail('mayhem:effects'),
    openAugments: fail('mayhem:open'),
    listItems: fail('items:list'),
    listChampions: fail('champions:list'),
    gameTeams: fail('game:teams'),
    engineBuild: fail('build:engine'),
    stackBase: fail('build:stackBase'),
    buildStyles: fail('build:styles'),
    cardValues: fail('build:cardvalues'),
    cardPartners: fail('build:partners'),
    gameProgress: fail('game:progress'),
    // The pick log is kept and written only on the game computer; the phone page marks picks as before, without the log.
    pickMark: fail('picks:mark'),
    pickDeclare: fail('picks:declare'),
    pickLog: fail('picks:get'),
    offerLog: fail('offers:log'),
    experimentalBuild: fail('build:experimental'),
    hideOverlay: async () => undefined,
    // T403: the phone page has no small button; it is the browser's own page.
    setOverlayMini: async () => undefined,
    onOverlayMini: () => undefined,
    onOverlayPicks: () => undefined,
    warmCards: async () => undefined,
    readCards: async () => ({ error: 'قراءة البطاقات من نافذة F7 في الكمبيوتر فقط' }),
    readCardsMini: async () => ({ error: 'قراءة البطاقات من نافذة F7 في الكمبيوتر فقط' }),
    cardRound: async () => null,
    pickCard: async () => ({ error: 'قراءة البطاقات من نافذة F7 في الكمبيوتر فقط' }),
    onCardRound: () => undefined,
    onCardSaved: () => undefined,
    addCard: async () => ({ error: 'قراءة البطاقات من نافذة F7 في الكمبيوتر فقط' }),
    transmuteResult: async () => ({ error: 'قراءة البطاقات من نافذة F7 في الكمبيوتر فقط' }),
    onCardHeld: () => undefined,
    lastPerformance: async () => null,
    onPerformance: () => undefined,
    // Coming back to the page is the phone's F7 press: read the current champion again.
    onOverlayShow: (callback) => document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && callback()),
    // No push to the phone: it reads the champion, mode and match every 10 s while the page is visible (T037).
    // On the phone the browser's own visibility is the real one.
    onOverlayVisible: (callback) => document.addEventListener('visibilitychange', () => callback(document.visibilityState === 'visible')),
    onOverlayState: (callback) => setInterval(() => { if (document.visibilityState === 'visible') fail('overlay:state')().then((s) => s && !s.error && callback(s)); }, 10_000),
  };
}
