import { describe, expect, it, vi } from 'vitest';
import { LmsJsonRpcClient } from '../src/lms/jsonRpc';
import {
  LiveLmsApi,
  buildXmlBrowserActionCommand,
  buildXmlBrowserBrowseCommand,
  computeQueueWindowStart,
  parseRescanProgress,
} from '../src/lms/lmsApi';
import type { XmlBrowserItem } from '../src/lms/types';

function createMockApi(
  handler: (playerId: string, command: (string | number)[]) => Record<string, unknown>,
) {
  const calls: Array<[string, (string | number)[]]> = [];
  const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      id: number;
      params: [string, (string | number)[]];
    };
    const [playerId, command] = body.params;
    calls.push([playerId, command]);
    const result = handler(playerId, command);
    return new Response(JSON.stringify({ id: body.id, method: 'slim.request', result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const client = new LmsJsonRpcClient({ fetchImpl });
  return { api: new LiveLmsApi(client), calls };
}

describe('LiveLmsApi — Queue Windowing, Sync, Album Context, Rescan & XMLBrowser', () => {
  it('centers queue window around playlist_cur_index for large queues (>100 tracks)', () => {
    expect(computeQueueWindowStart(5, 50, 100)).toBe(0);
    expect(computeQueueWindowStart(40, 300, 100)).toBe(0);
    expect(computeQueueWindowStart(120, 300, 100)).toBe(100);
    expect(computeQueueWindowStart(295, 300, 100)).toBe(200);
  });

  it('fetches centered queue window, decodes muted negative volume, sleep timer, and Hi-Res telemetry', async () => {
    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'status' && cmd[1] === 0) {
        return {
          player_name: 'Listening Room // Main Rack',
          power: 1,
          mode: 'play',
          time: 82.4,
          duration: 562,
          'mixer volume': -42,
          'playlist shuffle': 1,
          'playlist repeat': 2,
          playlist_tracks: 250,
          playlist_cur_index: 150,
          will_sleep_in: 1199.6,
          sync_master: '02:19:74:00:00:01',
          sync_slaves: '02:19:74:00:00:02',
          playlist_loop: [],
        };
      }
      if (cmd[0] === 'status' && cmd[1] === 130) {
        return {
          playlist_loop: [
            {
              'playlist index': 150,
              id: 'trk-150',
              title: 'So What',
              artist: 'Miles Davis',
              album: 'Kind of Blue',
              duration: 562,
              coverid: 'cov999',
              type: 'flc',
              bitrate: '5140kbps',
              samplerate: '192000',
              samplesize: '24',
            },
          ],
        };
      }
      return {};
    });

    const status = await api.getPlayerStatus('02:19:74:00:00:01', 100);
    expect(calls[0][1].slice(0, 3)).toEqual(['status', 0, 100]);
    expect(calls[1][1].slice(0, 3)).toEqual(['status', 130, 100]);
    expect(status.muted).toBe(true);
    expect(status.volume).toBe(42);
    expect(status.sleepRemainingSec).toBe(1200);
    expect(status.queueWindowStart).toBe(130);
    expect(status.currentTrack?.title).toBe('So What');
    expect(status.currentTrack?.artworkUrl).toBe('/music/cov999/cover_600x600_o');
    expect(status.queue[0]?.artworkUrl).toBe('/music/cov999/cover_300x300_o');
    expect(status.currentTrack?.telemetry.codec).toBe('FLAC');
    expect(status.currentTrack?.telemetry.isHiRes).toBe(true);
    expect(status.syncedWith).toEqual(['02:19:74:00:00:02']);

    // Second poll reuses cached window start (130), eliminating the redundant 200-track fetch
    calls.length = 0;
    const secondStatus = await api.getPlayerStatus('02:19:74:00:00:01', 100);
    expect(calls).toHaveLength(1);
    expect(calls[0][1].slice(0, 3)).toEqual(['status', 130, 100]);
    expect(secondStatus.currentTrack?.title).toBe('So What');
  });

  it('sends atomic play_index for albums/playlists and exact RPC commands for sync, queue, favorites & rescan', async () => {
    const { api, calls } = createMockApi(() => ({}));
    const p1 = '02:19:74:00:00:01';
    const p2 = '02:19:74:00:00:02';

    await api.syncPlayers(p1, p2);
    await api.unsyncPlayer(p2);
    await api.playAlbumFromTrack(p1, 'alb-42', 3);
    await api.playAlbumFromTrack(p1, 'alb-42', 0);
    await api.playPlaylistFromTrack(p1, 'pl-9', 2);
    await api.playFavorite(p1, 'fav-1', 'load');
    await api.addFavorite('file:///music/so-what.flac', 'So What', { type: 'audio' });
    await api.deleteFavorite('fav-99');
    await api.moveQueueItem(p1, 5, 1);
    await api.removeQueueIndex(p1, 2);
    await api.clearQueue(p1);
    await api.setSleepTimer(p1, 1800);
    await api.triggerRescan('rescan');
    await api.triggerRescan('wipecache');

    expect(calls).toEqual([
      [p1, ['sync', p2]],
      [p2, ['sync', '-']],
      [p1, ['playlistcontrol', 'cmd:load', 'album_id:alb-42', 'play_index:3']],
      [p1, ['playlistcontrol', 'cmd:load', 'album_id:alb-42', 'play_index:0']],
      [p1, ['playlistcontrol', 'cmd:load', 'playlist_id:pl-9', 'play_index:2']],
      [p1, ['favorites', 'playlist', 'play', 'item_id:fav-1']],
      ['', ['favorites', 'add', 'url:file:///music/so-what.flac', 'title:So What', 'type:audio']],
      ['', ['favorites', 'delete', 'item_id:fav-99']],
      [p1, ['playlist', 'move', 5, 1]],
      [p1, ['playlist', 'delete', 2]],
      [p1, ['playlist', 'clear']],
      [p1, ['sleep', 1800]],
      ['', ['rescan']],
      ['', ['wipecache']],
    ]);
  });

  it('merges remoteMeta preserving mergedDuration and preferring remoteMeta.title over combined ICY current_title', async () => {
    const { api } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'status') {
        return {
          power: 1,
          mode: 'play',
          remote: 1,
          time: 44,
          duration: 215,
          playlist_tracks: 1,
          playlist_cur_index: 0,
          current_title: 'Miles Davis - So What (Combined ICY)',
          remoteMeta: {
            title: 'So What',
            artist: 'Miles Davis',
            album: 'Kind of Blue',
            duration: 215,
            type: 'flc',
            samplerate: '96000',
            samplesize: '24',
            artwork_url: 'imageproxy/http%3A%2F%2Fimg.test%2Frp.jpg/image.png',
          },
          playlist_loop: [
            {
              'playlist index': 0,
              id: 'stream-1',
              title: 'Radio Paradise FLAC',
              duration: 0,
              remote: 1,
            },
          ],
        };
      }
      return {};
    });

    const status = await api.getPlayerStatus('02:19:74:00:00:01');
    expect(status.currentTrack?.title).toBe('So What');
    expect(status.currentTrack?.artist).toBe('Miles Davis');
    expect(status.currentTrack?.duration).toBe(215);
    expect(status.currentTrack?.telemetry.codec).toBe('FLAC');
    expect(status.currentTrack?.telemetry.isHiRes).toBe(true);
  });

  it('caches libraryname once per connection across repeated getServerStatus polls', async () => {
    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'serverstatus') {
        return { version: '9.0.2', players_loop: [] };
      }
      if (cmd[0] === 'pref' && cmd[1] === 'libraryname') {
        return { _p2: 'Studio Master Library' };
      }
      return {};
    });

    const first = await api.getServerStatus();
    const second = await api.getServerStatus();
    expect(first.serverName).toBe('Studio Master Library');
    expect(second.serverName).toBe('Studio Master Library');

    const prefCalls = calls.filter(([, c]) => c[0] === 'pref' && c[1] === 'libraryname');
    expect(prefCalls).toHaveLength(1);

    api.resetConnectionCache();
    await api.getServerStatus();
    const prefCallsAfterReset = calls.filter(([, c]) => c[0] === 'pref' && c[1] === 'libraryname');
    expect(prefCallsAfterReset).toHaveLength(2);
  });

  it('parses serverstatus players and enriches connected zones with volume and sync topology', async () => {
    const { api } = createMockApi((playerId, cmd) => {
      if (cmd[0] === 'serverstatus') {
        return {
          version: '9.0.2',
          uuid: 'srv-uuid-1',
          server_name: 'Hi-Fi Reference Server',
          'info total songs': 4200,
          'info total albums': 310,
          'info total artists': 120,
          'info total genres': 18,
          'info total duration': 1234567,
          players_loop: [
            {
              playerid: '02:19:74:00:00:01',
              name: 'Listening Room',
              model: 'squeezelite',
              modelname: 'Squeezelite-JR',
              ip: '192.168.1.40:51234',
              connected: 1,
              power: 1,
              isplaying: 1,
            },
          ],
        };
      }
      if (playerId === '02:19:74:00:00:01' && cmd[0] === 'status') {
        return {
          power: 1,
          mode: 'play',
          'mixer volume': 64,
          'mixer muting': 0,
          sync_slaves: '02:19:74:00:00:02',
        };
      }
      return {};
    });

    const srv = await api.getServerStatus();
    expect(srv.serverName).toBe('Hi-Fi Reference Server');
    expect(srv.libraryStats.totalAlbums).toBe(310);
    expect(srv.players).toHaveLength(1);
    expect(srv.players[0].ip).toBe('192.168.1.40');
    expect(srv.players[0].volume).toBe(64);
    expect(srv.players[0].syncSlaves).toEqual(['02:19:74:00:00:02']);
  });

  it('parses rescanprogress payload into structured step progress with done/total counts', () => {
    const parsed = parseRescanProgress({
      rescan: 1,
      totaltime: '00:01:42',
      steps: 'discovering_files,directory,artwork',
      discovering_files: '100',
      directory: '45/100',
      artwork: '0',
      progressname: 'directory',
      progressdone: 45,
      progresstotal: 100,
    });

    expect(parsed.rescanning).toBe(true);
    expect(parsed.totalTime).toBe('00:01:42');
    expect(parsed.activeStep).toBe('directory');
    expect(parsed.percent).toBe(45);
    expect(parsed.steps).toEqual([
      { name: 'discovering_files', progress: 100 },
      { name: 'directory', progress: 45, done: 45, total: 100 },
      { name: 'artwork', progress: 0 },
    ]);
  });

  it('builds XMLBrowser SlimBrowse (menu:1) commands, substitutes __TAGGEDINPUT__ search, and resolves actions', async () => {
    expect(
      buildXmlBrowserBrowseCommand('pyrrha', {
        itemId: '0.2',
        useMenuMode: true,
        start: 0,
        limit: 50,
      }),
    ).toEqual(['pyrrha', 'items', 0, 50, 'want_url:1', 'menu:1', 'item_id:0.2']);

    const searchItem: XmlBrowserItem = {
      id: '0.1',
      name: 'Create Station',
      cmd: 'pyrrha',
      kind: 'item',
      type: 'search',
      hasItems: true,
      isAudio: false,
      isSearch: true,
      params: { item_id: '0.1' },
      actions: {
        go: {
          cmd: ['pyrrha', 'items'],
          params: { menu: 1, search: '__TAGGEDINPUT__' },
          itemsParams: 'params',
        },
      },
    };

    expect(
      buildXmlBrowserActionCommand(searchItem, 'go', { searchTerm: 'Steely Dan', limit: 40 }),
    ).toEqual([
      'pyrrha',
      'items',
      0,
      40,
      'menu:1',
      'search:Steely Dan',
      'item_id:0.1',
      'want_url:1',
    ]);

    const stationItem: XmlBrowserItem = {
      id: 'station-7',
      name: 'Steely Dan Radio',
      cmd: 'pyrrha',
      kind: 'item',
      type: 'audio',
      style: 'itemplay',
      hasItems: false,
      isAudio: true,
      isSearch: false,
      commonParams: { station_token: 'tok-77' },
      namedParamSets: { playParams: { item_id: '0.3' } },
      baseActions: {
        play: {
          cmd: ['pyrrha', 'playlist', 'play'],
          params: { menu: 1 },
          itemsParams: 'playParams',
        },
      },
    };

    expect(buildXmlBrowserActionCommand(stationItem, 'play')).toEqual([
      'pyrrha',
      'playlist',
      'play',
      'menu:1',
      'station_token:tok-77',
      'item_id:0.3',
    ]);

    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'pyrrha' && cmd[1] === 'items') {
        return {
          title: 'Pyrrha',
          count: 2,
          offset: 0,
          base: {
            actions: {
              go: { cmd: ['pyrrha', 'items'], params: { menu: 1 }, itemsParams: 'params' },
              play: {
                cmd: ['pyrrha', 'playlist', 'play'],
                params: { menu: 1 },
                itemsParams: 'params',
              },
            },
          },
          item_loop: [
            {
              text: 'Search Stations',
              input: { len: 1, title: 'Search Pandora' },
              params: { item_id: '0.0' },
              actions: {
                go: {
                  cmd: ['pyrrha', 'items'],
                  params: { menu: 1, search: '__TAGGEDINPUT__' },
                  itemsParams: 'params',
                },
              },
            },
            {
              text: 'Kind of Blue Radio\nPandora Station',
              style: 'itemplay',
              icon: 'plugins/Pyrrha/html/images/icon.png',
              params: { item_id: '0.1' },
            },
          ],
        };
      }
      return {};
    });

    const page = await api.browseXmlBrowser('pyrrha', { playerId: '02:19:74:00:00:01' });
    expect(calls[0]).toEqual([
      '02:19:74:00:00:01',
      ['pyrrha', 'items', 0, 120, 'want_url:1', 'menu:1'],
    ]);
    expect(page.items).toHaveLength(2);
    expect(page.items[0].isSearch).toBe(true);
    expect(page.items[0].inputPrompt).toBe('Search Pandora');
    expect(page.items[1].name).toBe('Kind of Blue Radio');
    expect(page.items[1].subtitle).toBe('Pandora Station');
    expect(page.items[1].isAudio).toBe(true);
    expect(page.items[1].icon).toBe('/plugins/Pyrrha/html/images/icon.png');
  });

  it('preserves Jive hasItems when both go and play exist, parses titles_loop/albums_loop, persists actionSpec pagination, and guards 0-player actions', async () => {
    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'spotty' && cmd[1] === 'items') {
        return {
          title: 'Spotty Albums',
          count: 150,
          offset: 0,
          base: {
            actions: {
              go: { cmd: ['spotty', 'tracks'], params: { menu: 1 }, itemsParams: 'params' },
              play: {
                cmd: ['spotty', 'playlist', 'play'],
                params: { menu: 1 },
                itemsParams: 'params',
              },
            },
          },
          albums_loop: [
            {
              text: 'Kind of Blue\nMiles Davis',
              textkey: 'K',
              presetParams: { favorites_url: 'spotify:album:123' },
              params: { album_id: 'alb-spot-1' },
            },
          ],
        };
      }
      if (cmd[0] === 'spotty' && cmd[1] === 'tracks') {
        return {
          title: 'Kind of Blue',
          count: 5,
          offset: Number(cmd[2] ?? 0),
          titles_loop: [
            {
              title: 'So What',
              artist: 'Miles Davis',
              type: 'audio',
              params: { track_id: 'trk-1' },
            },
          ],
        };
      }
      return {};
    });

    const albumsPage = await api.browseXmlBrowser('spotty', {
      playerId: '02:19:74:00:00:01',
    });
    expect(albumsPage.items).toHaveLength(1);
    const albumItem = albumsPage.items[0];
    // Jive album item has BOTH go (browsable) and play/favorites_url (playable)
    expect(albumItem.hasItems).toBe(true);
    expect(albumItem.isAudio).toBe(true);
    // textkey MUST NOT suppress subtitle!
    expect(albumItem.subtitle).toBe('Miles Davis');

    // Execute 'go' and verify returned page persists actionSpec & itemParams for Load More
    const tracksRes = await api.executeXmlBrowserAction('02:19:74:00:00:01', albumItem, 'go');
    expect(tracksRes && 'items' in tracksRes).toBe(true);
    const tracksPage = tracksRes as Exclude<typeof tracksRes, void>;
    expect(tracksPage.items).toHaveLength(1);
    expect(tracksPage.items[0].name).toBe('So What');
    expect(tracksPage.actionSpec?.cmd).toEqual(['spotty', 'tracks']);
    expect(tracksPage.itemParams).toEqual({ album_id: 'alb-spot-1' });

    // Paginating via persisted actionSpec replays ['spotty', 'tracks', 50, 50, ...]
    calls.length = 0;
    await api.browseXmlBrowser('spotty', {
      playerId: '02:19:74:00:00:01',
      start: 50,
      limit: 50,
      actionSpec: tracksPage.actionSpec,
      itemParams: tracksPage.itemParams,
      commonParams: tracksPage.commonParams,
    });
    expect(calls[0][1].slice(0, 4)).toEqual(['spotty', 'tracks', 50, 50]);
    expect(calls[0][1]).toContain('album_id:alb-spot-1');

    // 0-player guard on playback action must throw cleanly instead of sending ''
    await expect(api.executeXmlBrowserAction('', albumItem, 'play')).rejects.toThrow(
      /No active LMS player/i,
    );
  });
});
