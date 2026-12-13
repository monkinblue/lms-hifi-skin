import { describe, expect, it } from 'vitest';
import {
  DEMO_INITIAL_PLAYER_ID,
  DemoLmsApi,
  isDemoQueryParamEnabled,
} from '../src/lms/demoMock';
import { getInitialPlayerQueryParam } from '../src/lms/urlParams';
import {
  isHiFiAudioAvailable,
  playLatchDetentClick,
  playProtectionRelayClick,
  resetHiFiAudioForTests,
  unlockHiFiAudio,
} from '../src/lms/hifiAudio';
import { LmsRpcError } from '../src/lms/jsonRpc';
import { computeReconnectDelayMs, evaluatePollFailure } from '../src/state/LmsContext';
import { buildSkinSwitchHref } from '../src/components/deck/SkinSwitcher';
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  loadPreferences,
  normalizePreferences,
  savePreferences,
  updatePreferences,
  type StorageLike,
} from '../src/state/preferences';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      store.set(key, val);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Audiophile Demo Core, HiFiPreferences Persistence & Reconnect Backoff', () => {
  it('activates demo mode ONLY when explicitly requested via ?demo=1 or ?demo=true', () => {
    expect(isDemoQueryParamEnabled('')).toBe(false);
    expect(isDemoQueryParamEnabled('?player=02:19:74:00:00:01')).toBe(false);
    expect(isDemoQueryParamEnabled('?demo=0')).toBe(false);
    expect(isDemoQueryParamEnabled('?demo=1')).toBe(true);
    expect(isDemoQueryParamEnabled('?foo=bar&demo=true')).toBe(true);
  });

  it('provides 4 realistic audiophile rooms and 6 Hi-Res reference albums with inline SVG sleeves', async () => {
    const demo = new DemoLmsApi();
    const srv = await demo.getServerStatus();
    expect(srv.players.map((p) => p.name)).toEqual([
      'Listening Room // Main Rack',
      'Living Room Credenza',
      'Study Nearfields',
      'Sunroom Monitors',
    ]);
    expect(srv.players.map((p) => p.modelName)).toEqual([
      'Squeezelite-JR',
      'WiiM Pro',
      'piCorePlayer',
      'Squeezebox Touch',
    ]);

    const albums = await demo.getAlbums();
    expect(albums.total).toBe(6);
    expect(albums.items.map((a) => a.title)).toEqual([
      'Aja',
      'Kind of Blue',
      'Random Access Memories',
      'Rumours',
      'Sunday at the Village Vanguard',
      'Wish You Were Here',
    ]);
    for (const album of albums.items) {
      expect(album.artworkUrl?.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    }

    // Verify 24/192 and 24/88.2 Hi-Res telemetry on reference albums
    const kobTracks = await demo.getAlbumTracks('alb-1');
    expect(kobTracks[0].telemetry.summary).toContain('24-BIT/192.0 KHZ');
    const ramTracks = await demo.getAlbumTracks('alb-6');
    expect(ramTracks[0].telemetry.summary).toContain('24-BIT/88.2 KHZ');
  });

  it('simulates multi-room sync, album Track N playback, XMLBrowser search/play, and CLI execution', async () => {
    const demo = new DemoLmsApi();

    // Sync Sunroom Monitors onto Listening Room // Main Rack
    const sunroomId = '02:19:74:00:00:04';
    await demo.syncPlayers(DEMO_INITIAL_PLAYER_ID, sunroomId);
    const sunStatus = await demo.getPlayerStatus(sunroomId);
    expect(sunStatus.syncMaster).toBe(DEMO_INITIAL_PLAYER_ID);
    expect(sunStatus.mode).toBe('play');

    // Play Steely Dan's Aja starting at Track #3 (Deacon Blues, index 2)
    await demo.playAlbumFromTrack(DEMO_INITIAL_PLAYER_ID, 'alb-2', 2);
    const deckStatus = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(deckStatus.playlistCurIndex).toBe(2);
    expect(deckStatus.currentTrack?.title).toBe('Deacon Blues');
    expect(deckStatus.playlistTracks).toBe(4);

    // Apps & Radios: Pyrrha, Radio Paradise, TuneIn with working search
    const apps = await demo.getAppsAndRadios();
    expect(apps.map((a) => a.cmd)).toEqual(['pyrrha', 'radioparadise', 'radiotime']);

    const pyrrhaRoot = await demo.browseXmlBrowser('pyrrha');
    const pyrrhaSearch = pyrrhaRoot.items.find((i) => i.isSearch);
    expect(pyrrhaSearch).toBeDefined();
    const pyrrhaResults = await demo.executeXmlBrowserAction(
      DEMO_INITIAL_PLAYER_ID,
      pyrrhaSearch!,
      'go',
      'Bill Evans',
    );
    expect(pyrrhaResults && 'items' in pyrrhaResults ? pyrrhaResults.items.length : 0).toBe(2);

    const rpPage = await demo.browseXmlBrowser('radioparadise', { searchTerm: 'Mellow' });
    expect(rpPage.items).toHaveLength(1);
    expect(rpPage.items[0].name).toContain('Mellow Mix');

    // Play Radio Paradise lossless mix and verify live FLAC stream telemetry
    await demo.executeXmlBrowserAction(DEMO_INITIAL_PLAYER_ID, rpPage.items[0], 'play');
    const streamStatus = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(streamStatus.isRemote).toBe(true);
    expect(streamStatus.currentTrack?.telemetry.codec).toBe('FLAC');
    expect(streamStatus.currentTrack?.telemetry.isLiveStream).toBe(true);

    // TuneIn browse subfolder & search
    const tuneInJazz = await demo.browseXmlBrowser('radiotime', { itemId: 'rt-jazz' });
    expect(tuneInJazz.items.length).toBe(3);
    const tuneInSearch = await demo.browseXmlBrowser('radiotime', { searchTerm: 'WBGO' });
    expect(tuneInSearch.items.length).toBe(2);

    // Execute raw CLI command
    const cli = await demo.executeRawCli('mixer volume 72', {
      activePlayerId: DEMO_INITIAL_PLAYER_ID,
    });
    expect(cli.result).toEqual({ _volume: 72 });
  });

  it('persists HiFiPreferences under lms-hifi-skin.preferences.v1 with defaults, validation, and clamping', () => {
    const storage = createMemoryStorage();
    expect(PREFERENCES_STORAGE_KEY).toBe('lms-hifi-skin.preferences.v1');
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      finish: 'silverface',
      lampColor: 'blue',
      woodCabinet: true,
      deckMechanism: 'vinyl',
      motionEffects: true,
      warmupSequence: true,
      screensaverEnabled: true,
      screensaverTimeoutSec: 60,
      relayAcoustics: false,
      vuSensitivity: 'auto',
      roomPresets: [],
      lastPlayerId: null,
    });

    const updated = updatePreferences(
      DEFAULT_PREFERENCES,
      {
        finish: 'blackglass',
        lampColor: 'amber',
        woodCabinet: false,
        deckMechanism: 'reel',
        motionEffects: false,
        warmupSequence: false,
        relayAcoustics: true,
        vuSensitivity: 'x01',
        screensaverTimeoutSec: 3, // clamps to >= 10s
        lastPlayerId: '02:19:74:00:00:01',
        roomPresets: [
          {
            id: 'p-1',
            name: 'Main + Credenza',
            leaderId: '02:19:74:00:00:01',
            memberIds: ['02:19:74:00:00:01', '02:19:74:00:00:02'],
            memberVolumes: { '02:19:74:00:00:01': 62 },
            createdAt: 123,
          },
        ],
      },
      storage,
    );

    expect(updated.finish).toBe('blackglass');
    expect(updated.lampColor).toBe('amber');
    expect(updated.woodCabinet).toBe(false);
    expect(updated.deckMechanism).toBe('reel');
    expect(updated.motionEffects).toBe(false);
    expect(updated.warmupSequence).toBe(false);
    expect(updated.relayAcoustics).toBe(true);
    expect(updated.vuSensitivity).toBe('x01');
    expect(updated.screensaverTimeoutSec).toBe(10);
    expect(loadPreferences(storage)).toEqual(updated);

    // Invalid enum values fall back safely to defaults
    const normalized = normalizePreferences({
      finish: 'brushed-gold',
      lampColor: 'neon-pink',
      deckMechanism: 'cassette',
      vuSensitivity: 'x100',
      relayAcoustics: 'yes',
      screensaverTimeoutSec: 99999,
    });
    expect(normalized.finish).toBe('silverface');
    expect(normalized.lampColor).toBe('blue');
    expect(normalized.deckMechanism).toBe('vinyl');
    expect(normalized.vuSensitivity).toBe('auto');
    expect(normalized.relayAcoustics).toBe(false);
    expect(normalized.screensaverTimeoutSec).toBe(3600);

    // Corrupted JSON falls back cleanly
    storage.setItem(PREFERENCES_STORAGE_KEY, '{broken-json');
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);

    savePreferences(updated, storage);
    expect(loadPreferences(storage).lastPlayerId).toBe('02:19:74:00:00:01');
  });

  it('computes exponential reconnect backoff capped at 30s', () => {
    expect(computeReconnectDelayMs(1)).toBe(3000);
    expect(computeReconnectDelayMs(2)).toBe(6000);
    expect(computeReconnectDelayMs(3)).toBe(12000);
    expect(computeReconnectDelayMs(4)).toBe(24000);
    expect(computeReconnectDelayMs(5)).toBe(30000);
    expect(computeReconnectDelayMs(9)).toBe(30000);
  });

  it('evaluates poll failures: invalidates session on offline backoff and halts retry on HTTP 401/403 AUTH', () => {
    const netErr = new LmsRpcError('Network error', 'NETWORK');
    expect(evaluatePollFailure({ err: netErr, consecutiveFailures: 0 })).toMatchObject({
      action: 'transient',
      invalidateSession: false,
      scheduleReconnect: false,
      nextFailures: 1,
    });
    expect(evaluatePollFailure({ err: netErr, consecutiveFailures: 1 })).toMatchObject({
      action: 'transient',
      invalidateSession: false,
      scheduleReconnect: false,
      nextFailures: 2,
    });
    // 3rd consecutive failure MUST invalidate poll sessionToken before scheduling reconnect
    expect(evaluatePollFailure({ err: netErr, consecutiveFailures: 2 })).toMatchObject({
      action: 'backoff',
      invalidateSession: true,
      scheduleReconnect: true,
      nextFailures: 3,
    });
    // Immediate failure (initial connect) invalidates session right away
    expect(
      evaluatePollFailure({ err: netErr, consecutiveFailures: 0, immediate: true }),
    ).toMatchObject({
      action: 'backoff',
      invalidateSession: true,
      scheduleReconnect: true,
      nextFailures: 1,
    });

    // HTTP 401/403 AUTH error sets auth_error, invalidates session, and HALTS auto-retry timers
    const authErr = new LmsRpcError('HTTP 401 Unauthorized', 'AUTH', { httpStatus: 401 });
    expect(evaluatePollFailure({ err: authErr, consecutiveFailures: 0 })).toMatchObject({
      action: 'auth_error',
      invalidateSession: true,
      scheduleReconnect: false,
      nextFailures: 0,
    });
  });

  it('parses ?player= startup query param and builds cross-skin quick-switcher URLs', () => {
    expect(getInitialPlayerQueryParam('')).toBeNull();
    expect(getInitialPlayerQueryParam('?demo=1')).toBeNull();
    expect(getInitialPlayerQueryParam('?player=02%3A19%3A74%3A00%3A00%3A02')).toBe(
      '02:19:74:00:00:02',
    );
    expect(getInitialPlayerQueryParam('?player=  02:19:74:00:00:03  ')).toBe(
      '02:19:74:00:00:03',
    );

    expect(buildSkinSwitchHref('/muthur/', '02:19:74:00:00:01', false)).toBe(
      '/muthur/?player=02%3A19%3A74%3A00%3A00%3A01',
    );
    expect(buildSkinSwitchHref('/lcars/', '02:19:74:00:00:01', true)).toBe('/lcars/');
    expect(buildSkinSwitchHref('/apollo/', null, false)).toBe('/apollo/');
  });

  it('supports demo playlist Track N playback and mutable read/write favorites', async () => {
    const demo = new DemoLmsApi();
    const playlists = await demo.getPlaylists();
    expect(playlists.items.length).toBeGreaterThan(0);

    await demo.playPlaylistFromTrack(DEMO_INITIAL_PLAYER_ID, playlists.items[0].id, 1);
    const status = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(status.playlistCurIndex).toBe(1);

    const beforeFavs = await demo.getFavorites();
    await demo.addFavorite('file:///demo/test-track.flac', 'Test Reference Track');
    const afterAdd = await demo.getFavorites();
    expect(afterAdd.length).toBe(beforeFavs.length + 1);
    const added = afterAdd.find((f) => f.url === 'file:///demo/test-track.flac');
    expect(added?.name).toBe('Test Reference Track');

    await demo.deleteFavorite(added!.id);
    const afterDelete = await demo.getFavorites();
    expect(afterDelete.length).toBe(beforeFavs.length);
  });

  it('guards hifiAudio Web Audio relay synthesis safely in SSR / Node runtimes', () => {
    resetHiFiAudioForTests();
    expect(isHiFiAudioAvailable()).toBe(false);
    expect(unlockHiFiAudio()).toBeNull();
    expect(playProtectionRelayClick()).toBe(false);
    expect(playLatchDetentClick()).toBe(false);
  });
});
