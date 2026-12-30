import { describe, expect, it } from 'vitest';
import { myChampionInGame } from '../../src/lcu/teams.js';
import { activeFromLive, itemsByChampion, MatchEpoch, playersByChampion, ranksFromLive, snapshotFromLive } from '../../src/lcu/liveGame.js';

describe('itemsByChampion', () => {
  it("keys each player's held items by his champion's alias, whatever the client's language", () => {
    const list = [
      { championName: 'ملكة القراصنة', rawChampionName: 'game_character_displayname_MissFortune', items: [{ itemID: 3031 }, { itemID: 3006 }] },
      { championName: 'Garen', rawChampionName: 'game_character_displayname_Garen', items: [] },
      { championName: 'broken', items: [{ itemID: 1 }] }, // no raw name: skipped
    ];
    expect(itemsByChampion(list)).toEqual({ MissFortune: [3031, 3006], Garen: [] });
  });
  it('reads nothing from an answer that is not a list', () => {
    expect(itemsByChampion(null)).toEqual({});
    expect(itemsByChampion({ errorCode: 'RESOURCE_NOT_FOUND' })).toEqual({});
  });
});

describe('match identity', () => {
  const session = (gameId: number) => ({ gameData: { gameId } });
  it('keeps recorded choices across a failed poll and reconnect to the same match', () => {
    const epoch = new MatchEpoch();
    expect(epoch.observe('InProgress', session(10))).toBe(true);
    epoch.observe('Disconnected', null);
    expect(epoch.observe('InProgress', session(10))).toBe(false);
    expect(epoch.value).toBe(1);
  });
  it('detects a different match even if it missed the lobby', () => {
    const epoch = new MatchEpoch();
    epoch.observe('InProgress', session(10));
    epoch.observe('Disconnected', null);
    expect(epoch.observe('InProgress', session(11))).toBe(true);
    expect(epoch.value).toBe(2);
  });
  it('starts the next game once when its id becomes available late', () => {
    const epoch = new MatchEpoch();
    epoch.observe('InProgress', session(10));
    epoch.observe('EndOfGame', session(10));
    expect(epoch.observe('InProgress', {})).toBe(true);
    expect(epoch.observe('InProgress', session(11))).toBe(false);
    expect(epoch.value).toBe(2);
  });
});

describe('live progression data', () => {
  it('separates the active player and enemy inventory in a mirror match without returning identities', () => {
    const list = [
      { rawChampionName: 'game_character_displayname_Gragas', riotId: 'mine#ONE', level: 9, team: 'ORDER', items: [{ itemID: 1058 }] },
      { rawChampionName: 'game_character_displayname_Gragas', riotId: 'other#TWO', level: 11, team: 'CHAOS', items: [{ itemID: 3089 }] },
    ];
    expect(playersByChampion(list)).toEqual({});
    expect(snapshotFromLive({ riotId: 'mine#ONE', level: 9 }, list)).toEqual({ players: {}, active: { alias: 'Gragas', level: 9, team: 'ORDER', items: [1058] }, enemies: { Gragas: { level: 11, team: 'CHAOS', items: [3089] } } });
  });
  it('does not substitute the only champion match when active identity is unavailable or conflicting', () => {
    const list = [{ rawChampionName: 'game_character_displayname_Gragas', riotId: 'other#TWO', summonerName: 'same', level: 11, items: [{ itemID: 3089 }] }];
    expect(activeFromLive({}, list)).toBeUndefined();
    expect(activeFromLive({ riotId: 'mine#ONE', summonerName: 'same' }, list)).toBeUndefined();
    expect(snapshotFromLive({}, null)).toBeNull();
  });
  it('returns the actual champion level and inventory without identifying fields', () => {
    expect(playersByChampion([{ rawChampionName: 'game_character_displayname_Gragas', level: 9, summonerName: 'private', riotId: 'private#123', items: [{ itemID: 1058 }] }])).toEqual({ Gragas: { level: 9, items: [1058] } });
  });
  it('keeps a Superfans level up to 21 and drops anything past it (T026)', () => {
    expect(playersByChampion([{ rawChampionName: 'game_character_displayname_Gragas', level: 21, items: [] }])).toEqual({ Gragas: { level: 21, items: [] } });
    expect(playersByChampion([{ rawChampionName: 'game_character_displayname_Gragas', level: 22, items: [] }])).toEqual({ Gragas: { items: [] } });
  });
  it('rejects malformed levels, item ids and unsafe aliases', () => {
    expect(playersByChampion([{ rawChampionName: 'game_character_displayname_Gragas', level: '9', items: [{ itemID: '3089' }, { itemID: -1 }, { itemID: 1.2 }, { itemID: 3089 }] }, { rawChampionName: 'game_character_displayname___proto__', level: 9 }])).toEqual({ Gragas: { items: [3089] } });
    expect(playersByChampion(null)).toEqual({});
  });
});

describe('live skill ranks', () => {
  it('reads Q W E R ranks of the active player only, with no identity, and drops odd values', () => {
    const list = [{ rawChampionName: 'game_character_displayname_Gragas', riotId: 'mine#ONE', level: 9, team: 'ORDER', items: [] }];
    const abilities = { Passive: { displayName: 'x' }, Q: { abilityLevel: 5, displayName: 'Barrel Roll', id: 'GragasQ' }, W: { abilityLevel: 1 }, E: { abilityLevel: 2.5 }, R: { abilityLevel: 1 } };
    expect(activeFromLive({ riotId: 'mine#ONE', level: 9, abilities: { ...abilities, E: { abilityLevel: 2 } } }, list)).toEqual({ alias: 'Gragas', level: 9, team: 'ORDER', items: [], ranks: { Q: 5, W: 1, E: 2, R: 1 } });
    expect(activeFromLive({ riotId: 'mine#ONE', level: 9, abilities }, list)).toEqual({ alias: 'Gragas', level: 9, team: 'ORDER', items: [] }); // E 2.5: no ranks
    expect(ranksFromLive({ Q: { abilityLevel: 7 } })).toBeUndefined();
    expect(ranksFromLive(null)).toBeUndefined();
  });
});

it('reads no ranks at all when one of Q W E R is missing or odd, rather than taking it as rank 0', () => {
  expect(ranksFromLive({ Q: { abilityLevel: 5 }, W: { abilityLevel: 1 }, E: { abilityLevel: 2.5 }, R: { abilityLevel: 1 } })).toBeUndefined();
  expect(ranksFromLive({ Q: { abilityLevel: 1 }, W: { abilityLevel: 0 }, E: { abilityLevel: 0 }, R: { abilityLevel: 0 } })).toEqual({ Q: 1, W: 0, E: 0, R: 0 });
});

describe('the start of the pick log (T010)', () => {
  it('says a live level of 1 or 2 is below the first offer, and keeps the level itself to 3 through 18', () => {
    const list = [{ rawChampionName: 'game_character_displayname_Gragas', riotId: 'mine#ONE', level: 1, team: 'ORDER', items: [] }];
    expect(activeFromLive({ riotId: 'mine#ONE', level: 1 }, list)).toEqual({ alias: 'Gragas', team: 'ORDER', items: [], belowThree: true });
    expect(activeFromLive({ riotId: 'mine#ONE', level: 2 }, list)?.belowThree).toBe(true);
    expect(activeFromLive({ riotId: 'mine#ONE', level: 3 }, list)).toEqual({ alias: 'Gragas', level: 3, team: 'ORDER', items: [] });
    expect(activeFromLive({ riotId: 'mine#ONE', level: 0 }, list)?.belowThree).toBeUndefined();
    expect(activeFromLive({ riotId: 'mine#ONE', level: '1' }, list)?.belowThree).toBeUndefined();
  });
});

describe('T849: between two matches', () => {
  it('says so from the end of a match to the start of the next, and keeps its word through a failed poll', () => {
    const epoch = new MatchEpoch(), session = { gameData: { gameId: 7 } };
    expect(epoch.between).toBe(false);
    epoch.observe('InProgress', session); expect(epoch.between).toBe(false);
    epoch.observe('Disconnected', null); expect(epoch.between).toBe(false);
    epoch.observe('EndOfGame', session); expect(epoch.between).toBe(false);
    for (const phase of ['Lobby', 'Matchmaking', 'ReadyCheck', 'ChampSelect', 'Disconnected']) { epoch.observe(phase, session); expect(epoch.between, phase).toBe(true); }
    epoch.observe('GameStart', { gameData: { gameId: 8 } }); expect(epoch.between).toBe(true);
    epoch.observe('InProgress', { gameData: { gameId: 8 } }); expect(epoch.between).toBe(false);
  });
  it('the next match begins with play, once only (T851, T865)', () => {
    const epoch = new MatchEpoch(), s = (gameId: number) => ({ gameData: { gameId } });
    epoch.observe('InProgress', s(7)); epoch.observe('ChampSelect', s(7));
    expect(epoch.observe('GameStart', s(8))).toBe(false); expect(epoch.between).toBe(true); expect(epoch.observe('InProgress', s(8))).toBe(true); expect(epoch.observe('InProgress', s(8))).toBe(false); expect(epoch.value).toBe(2);
  });
  it('an id not known at loading waits for the match itself (T851)', () => {
    const epoch = new MatchEpoch(), s = (gameId: number) => ({ gameData: { gameId } });
    epoch.observe('InProgress', s(7)); epoch.observe('ChampSelect', s(7));
    expect(epoch.observe('GameStart', {})).toBe(false); expect(epoch.between).toBe(true); expect(epoch.observe('InProgress', s(8))).toBe(true); expect(epoch.value).toBe(2);
  });
  it('the last match is not brought back by a loading screen that still carries its id (T853)', () => {
    const epoch = new MatchEpoch(), s = (gameId: number) => ({ gameData: { gameId } });
    epoch.observe('InProgress', s(7)); epoch.observe('ChampSelect', s(7));
    expect(epoch.observe('GameStart', s(7))).toBe(false); expect(epoch.between).toBe(true);
    expect(epoch.observe('GameStart', s(8))).toBe(false); expect(epoch.between).toBe(true); expect(epoch.observe('InProgress', s(8))).toBe(true); expect(epoch.value).toBe(2);
  });
  it('a client that comes back without the id keeps the match until an id says otherwise (T853)', () => {
    const start = () => { const epoch = new MatchEpoch(); epoch.observe('InProgress', { gameData: { gameId: 7 } }); for (const phase of ['Disconnected', 'None', 'Reconnect', 'InProgress']) { expect(epoch.observe(phase, {}), phase).toBe(false); expect(epoch.between, phase).toBe(false); } return epoch; };
    const same = start(); expect(same.observe('InProgress', { gameData: { gameId: 7 } })).toBe(false); expect(same.value).toBe(1); expect(same.gameId).toBe(7);
    const other = start(); expect(other.observe('InProgress', { gameData: { gameId: 8 } })).toBe(true); expect(other.value).toBe(2);
  });
  it('a match that never gives its id is still a new one after a lobby (T853)', () => {
    const epoch = new MatchEpoch(); epoch.observe('InProgress', { gameData: { gameId: 7 } }); epoch.observe('Lobby', {});
    expect(epoch.observe('InProgress', {})).toBe(true); expect(epoch.between).toBe(false); expect(epoch.value).toBe(2); expect(epoch.gameId).toBeUndefined();
  });
  const game = (gameId?: number) => (gameId === undefined ? {} : { gameData: { gameId } });
  it('play that still carries the last match\'s id is a new match, and that id never becomes its own (T855)', () => {
    const epoch = new MatchEpoch();
    epoch.observe('InProgress', game(7)); epoch.observe('ChampSelect', game(7)); epoch.observe('GameStart', game(7));
    expect(epoch.observe('Reconnect', game(7))).toBe(false); expect(epoch.between).toBe(true); expect(epoch.stale).toBe(true);
    expect(epoch.observe('InProgress', game(7))).toBe(true); expect(epoch.value).toBe(2); expect(epoch.gameId).toBeUndefined(); expect(epoch.stale).toBe(true);
    expect(epoch.observe('InProgress', game(7))).toBe(false); expect(epoch.gameId).toBeUndefined();
    expect(epoch.observe('InProgress', game(8))).toBe(false); expect(epoch.value).toBe(2); expect(epoch.gameId).toBe(8); expect(epoch.stale).toBe(false);
  });
  it('a match whose id was never read survives a client that starts again (T855)', () => {
    for (const back of [undefined, 7]) {
      const epoch = new MatchEpoch(); expect(epoch.observe('InProgress', game())).toBe(true);
      for (const phase of ['Disconnected', 'None']) epoch.observe(phase, null);
      expect(epoch.observe('Reconnect', game(back))).toBe(false); expect(epoch.observe('InProgress', game(back))).toBe(false); expect(epoch.observe('InProgress', game(7))).toBe(false);
      expect(epoch.value).toBe(1); expect(epoch.gameId).toBe(7); expect(epoch.between).toBe(false);
    }
  });
  it('an id first read on the end screen belongs to the match that ended (T857)', () => {
    for (const end of ['PreEndOfGame', 'EndOfGame']) for (const opened of [true, false]) {
      const epoch = new MatchEpoch(), had = opened ? 0 : 1;
      if (!opened) epoch.observe('InProgress', game());
      epoch.observe(end, game(7)); expect(epoch.gameId).toBe(opened ? undefined : 7);
      epoch.observe('ChampSelect', game(7));
      expect(epoch.observe('GameStart', game(7))).toBe(false); expect(epoch.between).toBe(true);
      expect(epoch.observe('InProgress', game(7))).toBe(true); expect(epoch.gameId).toBeUndefined();
      expect(epoch.observe('InProgress', game(8))).toBe(false); expect(epoch.value).toBe(had + 1); expect(epoch.gameId).toBe(8);
    }
  });
  it('a match replaced by another id does not come back (T857)', () => {
    const epoch = new MatchEpoch(); epoch.observe('InProgress', game(7));
    expect(epoch.observe('InProgress', game(8))).toBe(true);
    expect(epoch.observe('InProgress', game(7))).toBe(false); expect(epoch.stale).toBe(true); expect(epoch.gameId).toBe(8);
    expect(epoch.observe('InProgress', game(8))).toBe(false); expect(epoch.value).toBe(2); expect(epoch.stale).toBe(false);
  });
  it('his champion of the match before is not taken for the next one, asked before or after the phase is observed (T857)', () => {
    const played = (gameId: number, championId: number) => ({ gameData: { gameId, teamOne: [{ championId, puuid: 'me' }], teamTwo: [] } });
    const epoch = new MatchEpoch(), mine = (phase: string, s: unknown) => (epoch.holdsEnded(phase, s) ? null : myChampionInGame(s, 'me'));
    epoch.observe('InProgress', played(7, 131)); expect(mine('InProgress', played(7, 131))).toBe(131);
    epoch.observe('EndOfGame', played(7, 131)); expect(mine('EndOfGame', played(7, 131))).toBe(131);
    epoch.observe('ChampSelect', played(7, 131));
    for (const phase of ['GameStart', 'Reconnect', 'InProgress']) { expect(mine(phase, played(7, 131)), phase).toBeNull(); epoch.observe(phase, played(7, 131)); expect(mine(phase, played(7, 131)), phase).toBeNull(); }
    expect(mine('InProgress', played(8, 222))).toBe(222); epoch.observe('InProgress', played(8, 222)); expect(mine('InProgress', played(8, 222))).toBe(222);
  });
  const team = (championId: number, foes: number[], gameId?: number) => ({ gameData: { ...(gameId === undefined ? {} : { gameId }), teamOne: [{ championId, puuid: 'me' }, { championId: 81, puuid: 'friend' }], teamTwo: foes.map((c) => ({ championId: c, puuid: 'foe' + c })) } });
  it('a session that lost its id is known by the players of the match before (T859)', () => {
    for (const now of [222, 131]) { // another champion, and the same one again with the same friend
      const epoch = new MatchEpoch(), mine = (phase: string, s: unknown) => (epoch.holdsEnded(phase, s) ? null : myChampionInGame(s, 'me'));
      epoch.observe('InProgress', {}); epoch.remember('InProgress', team(131, [1, 2, 3], 7)); epoch.observe('InProgress', team(131, [1, 2, 3], 7));
      epoch.observe('WaitingForStats', team(131, [1, 2, 3], 7)); epoch.observe('ChampSelect', {});
      expect(mine('InProgress', team(131, [1, 2, 3]))).toBeNull();
      expect(epoch.observe('InProgress', team(131, [1, 2, 3]))).toBe(true); expect(epoch.stale).toBe(true);
      expect(mine('InProgress', team(131, [1, 2, 3]))).toBeNull();
      expect(mine('InProgress', team(now, [4]))).toBe(now); // a new foe is enough, even before the id
      expect(epoch.observe('InProgress', team(now, [4, 5, 6], 8))).toBe(false); expect(epoch.stale).toBe(false); expect(epoch.gameId).toBe(8); expect(epoch.value).toBe(2);
    }
  });
  it('the players first listed on the end screen are known too (T861)', () => {
    const old = [1, 2, 3, 4, 5];
    for (const now of [222, 131]) for (const how of ['opened there', 'opened there, listed later', 'no players in play', 'some players in play']) {
      const epoch = new MatchEpoch(), opened = how.startsWith('opened');
      if (!opened) epoch.observe('InProgress', how.startsWith('some') ? team(131, [1, 2], 7) : game(7));
      epoch.observe('EndOfGame', how.endsWith('later') ? game(7) : team(131, old, 7)); epoch.remember('EndOfGame', team(131, old, 7));
      epoch.observe('ChampSelect', {});
      for (const phase of ['GameStart', 'InProgress']) { expect(epoch.holdsEnded(phase, team(131, old)), how).toBe(true); epoch.observe(phase, team(131, old)); expect(epoch.holdsEnded(phase, team(131, old)), how).toBe(true); }
      expect(epoch.value).toBe(opened ? 1 : 2); expect(epoch.holdsEnded('InProgress', team(now, [6, 7]))).toBe(false);
      expect(epoch.observe('InProgress', team(now, [6, 7], 8))).toBe(false); expect(epoch.gameId).toBe(8);
    }
  });
  it('the page is told when a match gets its id, and nothing between two (T861)', () => {
    const epoch = new MatchEpoch(); epoch.observe('InProgress', game()); const before = epoch.roster;
    epoch.observe('InProgress', game(8)); expect(epoch.roster).not.toBe(before); const known = epoch.roster;
    epoch.observe('InProgress', game()); epoch.observe('Disconnected', null); epoch.observe('Reconnect', game(8)); expect(epoch.roster).toBe(known);
    epoch.observe('Lobby', null); expect(epoch.roster).toBe('');
  });
  it('the same match seen without its id is its own, and so is an app opened in one (T859)', () => {
    const epoch = new MatchEpoch(); expect(epoch.observe('InProgress', team(131, [1, 2]))).toBe(true); expect(epoch.holdsEnded('InProgress', team(131, [1, 2]))).toBe(false);
    for (const phase of ['Disconnected', 'None', 'Reconnect', 'InProgress']) { expect(epoch.observe(phase, team(131, [1, 2])), phase).toBe(false); expect(epoch.holdsEnded(phase, team(131, [1, 2])), phase).toBe(false); }
  });
  it('the end screen gives a match without an id no id of an earlier one (T859)', () => {
    const epoch = new MatchEpoch(); epoch.observe('InProgress', game(7)); epoch.observe('ChampSelect', game(7)); epoch.observe('InProgress', game(7));
    epoch.observe('EndOfGame', game(7)); expect(epoch.gameId).toBeUndefined(); epoch.observe('EndOfGame', game(8)); expect(epoch.gameId).toBe(8);
  });
  it('an id seen only while loading or reconnecting never owns a match (T865)', () => {
    for (const phase of ['GameStart', 'Reconnect']) {
      const epoch = new MatchEpoch(); epoch.observe('ChampSelect', {});
      expect(epoch.observe(phase, game(7))).toBe(false); expect(epoch.between).toBe(true); expect(epoch.gameId).toBeUndefined();
      expect(epoch.observe('InProgress', game())).toBe(true); expect(epoch.gameId).toBeUndefined();
      expect(epoch.observe('InProgress', game(8))).toBe(false); expect(epoch.gameId).toBe(8); expect(epoch.value).toBe(1);
      expect(epoch.observe(phase, game(7))).toBe(false); expect(epoch.gameId).toBe(8); expect(epoch.between).toBe(false);
    }
  });
  it('a client lost across the end of a match: the next one is not taken for it before its id is read (T867)', () => {
    for (const phase of ['GameStart', 'Reconnect']) {
      const epoch = new MatchEpoch(); epoch.observe('InProgress', game(7)); epoch.observe('Disconnected', null); epoch.observe('None', null);
      expect(epoch.observe(phase, game(8))).toBe(false); expect(epoch.between).toBe(true);
      expect(epoch.observe('InProgress', game())).toBe(true); expect(epoch.gameId).toBeUndefined(); expect(epoch.value).toBe(2);
      expect(epoch.observe('InProgress', game(8))).toBe(false); expect(epoch.gameId).toBe(8); expect(epoch.value).toBe(2);
    }
    const same = new MatchEpoch(); same.observe('InProgress', game(7));
    for (const [phase, id] of [['Disconnected'], ['None'], ['Reconnect', 7], ['InProgress'], ['InProgress', 7]] as [string, number?][]) { expect(same.observe(phase, game(id)), phase).toBe(false); expect(same.between).toBe(false); expect(same.gameId).toBe(7); }
  });
  it('an app opened inside a match starts it once (T855)', () => {
    for (const first of ['None', 'GameStart', 'Reconnect']) { const epoch = new MatchEpoch(); epoch.observe(first, game()); expect(epoch.observe('InProgress', game(7)), first).toBe(true); expect(epoch.observe('InProgress', game(7))).toBe(false); expect(epoch.value).toBe(1); }
  });
  it('a client that starts again in a match comes back to the same match (T851)', () => {
    const epoch = new MatchEpoch(), s = { gameData: { gameId: 7 } };
    epoch.observe('InProgress', s);
    for (const phase of ['Disconnected', 'None', 'Reconnect', 'InProgress']) { expect(epoch.observe(phase, s), phase).toBe(false); expect(epoch.between, phase).toBe(false); }
    expect(epoch.value).toBe(1);
  });
});
