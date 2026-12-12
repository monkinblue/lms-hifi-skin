import { describe, expect, it } from 'vitest';
import {
  DEMO_INITIAL_PLAYER_ID,
  DemoLmsApi,
  isDemoQueryParamEnabled,
} from '../src/lms/demoMock';
import { computeReconnectDelayMs } from '../src/state/LmsContext';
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
    expect(updated.screensaverTimeoutSec).toBe(10);
    expect(loadPreferences(storage)).toEqual(updated);

    // Invalid enum values fall back safely to defaults
    const normalized = normalizePreferences({
      finish: 'brushed-gold',
      lampColor: 'neon-pink',
      deckMechanism: 'cassette',
      screensaverTimeoutSec: 99999,
    });
    expect(normalized.finish).toBe('silverface');
    expect(normalized.lampColor).toBe('blue');
    expect(normalized.deckMechanism).toBe('vinyl');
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
});
