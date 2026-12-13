import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LmsRpcError } from '../lms/jsonRpc';
import { LiveLmsApi, type LmsApi, type XmlBrowserBrowseOptions } from '../lms/lmsApi';
import {
  createSeekClockState,
  reconcileSeekHeartbeat,
  recordPendingSeek,
  sampleSeekClock,
  type SeekClockState,
} from '../lms/seekInterpolation';
import {
  buildSyncGroups,
  captureRoomPreset,
  computeProportionalGroupVolumes,
  planGroupAll,
  planLeaderSwitch,
  planPresetSyncOperations,
  planToggleSyncMember,
  planUngroupAll,
} from '../lms/syncMath';
import type {
  Album,
  AlbumQueryOptions,
  Artist,
  CliHistoryEntry,
  ConnectionStatus,
  Favorite,
  Genre,
  HiFiPreferences,
  MusicFolderItem,
  PagedResult,
  PlaybackAction,
  PlaybackStatus,
  Player,
  PlayerAudioPrefs,
  Playlist,
  QueueCommand,
  RepeatMode,
  RescanProgress,
  RoomPreset,
  SearchResults,
  ServerStatus,
  ShuffleMode,
  StatusLogEntry,
  StatusLogLevel,
  SyncGroup,
  SyncOperationPlan,
  Track,
  XmlBrowserActionKind,
  XmlBrowserItem,
  XmlBrowserPage,
} from '../lms/types';
import {
  DEMO_INITIAL_PLAYER_ID,
  getInitialPlayerQueryParam,
  isDemoQueryParamEnabled,
} from '../lms/urlParams';
import { PlaybackClockProvider } from './PlaybackClockContext';
import {
  loadPreferences,
  updatePreferences as persistUpdatedPreferences,
} from './preferences';

const POLL_STATUS_PLAYING_MS = 2500;
const POLL_STATUS_IDLE_MS = 5000;
const POLL_SERVER_NORMAL_MS = 10000;
const POLL_SERVER_SCANNING_MS = 2500;
const SEEK_TICK_MS = 250;
const MAX_CONSECUTIVE_POLL_FAILURES = 3;
const INITIAL_RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_DELAY_MS = 30000;
const MAX_CLI_HISTORY = 120;
const MAX_PERSISTED_CLI_HISTORY = 40;
const MAX_STATUS_LOGS = 80;
const MAX_TOASTS = 4;
const TOAST_TTL_MS = 4500;
const SCREENSAVER_ENGAGE_GRACE_MS = 350;
const ACTIVITY_THROTTLE_MS = 300;

export const CLI_HISTORY_STORAGE_KEY = 'lms-hifi-skin.cliHistory.v1';

const SERVER_REFRESH_CLI_VERBS = new Set([
  'sync',
  'power',
  'name',
  'rescan',
  'wipecache',
  'abortscan',
]);

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(
    MAX_RECONNECT_DELAY_MS,
    INITIAL_RECONNECT_DELAY_MS * Math.pow(2, safeAttempt - 1),
  );
}

export interface PollFailureOutcome {
  action: 'auth_error' | 'backoff' | 'transient';
  invalidateSession: boolean;
  scheduleReconnect: boolean;
  nextFailures: number;
  message: string;
}

/**
 * Pure poll failure state-transition evaluator (unit-tested for P0 offline poll storm
 * and HTTP 401/403 AUTH handling).
 */
export function evaluatePollFailure(input: {
  err: unknown;
  consecutiveFailures: number;
  immediate?: boolean;
  maxFailures?: number;
}): PollFailureOutcome {
  const message = formatError(input.err);
  if (input.err instanceof LmsRpcError && input.err.code === 'AUTH') {
    return {
      action: 'auth_error',
      invalidateSession: true,
      scheduleReconnect: false,
      nextFailures: 0,
      message,
    };
  }

  const nextFailures = input.consecutiveFailures + 1;
  const threshold = input.maxFailures ?? MAX_CONSECUTIVE_POLL_FAILURES;
  if (input.immediate || nextFailures >= threshold) {
    return {
      action: 'backoff',
      invalidateSession: true,
      scheduleReconnect: true,
      nextFailures,
      message,
    };
  }

  return {
    action: 'transient',
    invalidateSession: false,
    scheduleReconnect: false,
    nextFailures,
    message,
  };
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function trackKeyFromStatus(status: PlaybackStatus | null): string {
  if (!status?.currentTrack) return '';
  const t = status.currentTrack;
  return `${t.id}|${t.title}|${t.playlistIndex ?? ''}`;
}

function isEditableDomElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

function loadPersistedCliHistory(): CliHistoryEntry[] {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return [];
    }
    const raw = globalThis.localStorage.getItem(CLI_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CliHistoryEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.rawInput === 'string' &&
          typeof item.ok === 'boolean',
      )
      .slice(-MAX_PERSISTED_CLI_HISTORY);
  } catch {
    return [];
  }
}

function savePersistedCliHistory(entries: CliHistoryEntry[]): void {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return;
    }
    const compact = entries.slice(-MAX_PERSISTED_CLI_HISTORY).map((entry) => {
      // Avoid blowing up localStorage with huge serverstatus/tracks dumps
      let result = entry.result;
      if (result !== undefined) {
        try {
          const serialized = JSON.stringify(result);
          if (serialized.length > 4096) {
            result = { _truncated: true, preview: serialized.slice(0, 1024) };
          }
        } catch {
          result = undefined;
        }
      }
      return { ...entry, result };
    });
    globalThis.localStorage.setItem(CLI_HISTORY_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota/security errors
  }
}

export interface ToggleFavoriteInput {
  url: string;
  title: string;
  type?: string;
  icon?: string;
}

export interface LmsContextValue {
  // Connection & Server
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  isDemoMode: boolean;
  reconnectAttempt: number;
  nextRetryAt: number | null;
  serverStatus: ServerStatus | null;
  rescanProgress: RescanProgress | null;
  enableDemoMode: () => void;
  disableDemoMode: () => void;
  retryConnection: () => Promise<void>;
  refreshNow: () => Promise<void>;

  // Players & Multi-Room Sync
  players: Player[];
  syncGroups: SyncGroup[];
  activePlayerId: string | null;
  activePlayer: Player | null;
  activeGroup: SyncGroup | null;
  selectPlayer: (playerId: string) => void;
  syncRoomToLeader: (leaderId: string, joiningId: string) => Promise<void>;
  unsyncRoom: (playerId: string) => Promise<void>;
  toggleRoomSync: (leaderId: string, memberId: string) => Promise<void>;
  switchGroupLeader: (memberIds: string[], newLeaderId: string) => Promise<void>;
  groupAllRooms: (leaderId?: string) => Promise<void>;
  ungroupAllRooms: () => Promise<void>;
  setGroupMasterVolume: (
    baseVolumes: Record<string, number>,
    targetMasterVolume: number,
  ) => Promise<void>;
  setGroupMute: (memberIds: string[], muted: boolean) => Promise<void>;
  saveRoomPreset: (
    name: string,
    leaderId?: string,
    includeVolumes?: boolean,
  ) => RoomPreset | null;
  applyRoomPreset: (presetId: string) => Promise<void>;
  deleteRoomPreset: (presetId: string) => void;
  renamePlayer: (playerId: string, name: string) => Promise<void>;

  // Active Playback & Smooth Seek (Note: 4 Hz elapsedTime lives in PlaybackClockContext)
  status: PlaybackStatus | null;
  playbackControl: (action: PlaybackAction, playerId?: string) => Promise<void>;
  seek: (seconds: number, playerId?: string) => Promise<void>;
  setVolume: (volume: number, playerId?: string) => Promise<void>;
  adjustVolume: (delta: number, playerId?: string) => Promise<void>;
  setMute: (muted: boolean | 'toggle', playerId?: string) => Promise<void>;
  setPower: (power: boolean, playerId?: string) => Promise<void>;
  setShuffle: (mode: ShuffleMode, playerId?: string) => Promise<void>;
  cycleShuffle: (playerId?: string) => Promise<void>;
  setRepeat: (mode: RepeatMode, playerId?: string) => Promise<void>;
  cycleRepeat: (playerId?: string) => Promise<void>;
  setSleepTimer: (seconds: number, playerId?: string) => Promise<void>;
  getPlayerAudioPrefs: (playerId?: string) => Promise<PlayerAudioPrefs>;
  setPlayerAudioPrefs: (
    patch: Partial<PlayerAudioPrefs>,
    playerId?: string,
  ) => Promise<PlayerAudioPrefs>;

  // Queue Operations
  jumpToQueueIndex: (index: number, playerId?: string) => Promise<void>;
  moveQueueItem: (fromIndex: number, toIndex: number, playerId?: string) => Promise<void>;
  removeQueueIndex: (index: number, playerId?: string) => Promise<void>;
  clearQueue: (playerId?: string) => Promise<void>;
  saveQueueAsPlaylist: (name: string, playerId?: string) => Promise<void>;
  loadQueueSlice: (start: number, limit?: number, playerId?: string) => Promise<Track[]>;

  // Library / Record Shelf & XMLBrowser (Pyrrha, Radio Paradise, TuneIn, etc.)
  getAlbums: (options?: AlbumQueryOptions) => Promise<PagedResult<Album>>;
  getAlbumTracks: (albumId: string) => Promise<Track[]>;
  getArtists: (start?: number, limit?: number, search?: string) => Promise<PagedResult<Artist>>;
  getGenres: (start?: number, limit?: number) => Promise<PagedResult<Genre>>;
  getPlaylists: (start?: number, limit?: number) => Promise<PagedResult<Playlist>>;
  getPlaylistTracks: (playlistId: string) => Promise<Track[]>;
  getFavorites: (itemId?: string) => Promise<Favorite[]>;
  favoriteUrls: ReadonlySet<string>;
  addFavorite: (input: ToggleFavoriteInput) => Promise<void>;
  deleteFavorite: (itemId: string) => Promise<void>;
  toggleFavorite: (input: ToggleFavoriteInput) => Promise<boolean>;
  refreshFavorites: () => Promise<void>;
  getMusicFolder: (folderId?: string) => Promise<MusicFolderItem[]>;
  searchLibrary: (term: string, limit?: number) => Promise<SearchResults>;
  queueAlbum: (albumId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playAlbumFromTrack: (
    albumId: string,
    trackIndex: number,
    playerId?: string,
  ) => Promise<void>;
  queueArtist: (artistId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queueGenre: (genreId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queueTrack: (trackId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queuePlaylist: (playlistId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playPlaylistFromTrack: (
    playlistId: string,
    trackIndex: number,
    playerId?: string,
  ) => Promise<void>;
  playFavorite: (favoriteId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playFolderItem: (
    item: MusicFolderItem,
    cmd?: QueueCommand,
    playerId?: string,
  ) => Promise<void>;
  getAppsAndRadios: (playerId?: string) => Promise<XmlBrowserItem[]>;
  browseXmlBrowser: (
    cmd: string,
    options?: XmlBrowserBrowseOptions,
  ) => Promise<XmlBrowserPage>;
  executeXmlBrowserAction: (
    item: XmlBrowserItem,
    action: XmlBrowserActionKind,
    searchTerm?: string,
    playerId?: string,
  ) => Promise<XmlBrowserPage | void>;

  // Service Bay Utilities & CLI Console
  triggerRescan: (mode?: 'rescan' | 'wipecache') => Promise<void>;
  abortRescan: () => Promise<void>;
  cliHistory: CliHistoryEntry[];
  executeCli: (rawInput: string) => Promise<CliHistoryEntry>;
  clearCliHistory: () => void;

  // Preferences, Warmup, Screensaver & Status Feed
  preferences: HiFiPreferences;
  updatePreferences: (patch: Partial<HiFiPreferences>) => void;
  warmupActive: boolean;
  setWarmupActive: (active: boolean) => void;
  screensaverActive: boolean;
  engageScreensaver: () => void;
  dismissScreensaver: (immediate?: boolean) => void;
  toasts: StatusLogEntry[];
  statusLogs: StatusLogEntry[];
  pushLog: (
    level: StatusLogLevel,
    source: string,
    message: string,
    options?: { toast?: boolean },
  ) => void;
  dismissToast: (id: string) => void;
  clearStatusLogs: () => void;
}

const LmsContext = createContext<LmsContextValue | null>(null);

export interface LmsProviderProps {
  children: React.ReactNode;
  /** Optional custom live API instance (primarily for testing). */
  liveApi?: LmsApi;
  /** Optional custom demo API instance (primarily for testing). */
  demoApi?: LmsApi;
}

export const LmsProvider: React.FC<LmsProviderProps> = ({
  children,
  liveApi: injectedLiveApi,
  demoApi: injectedDemoApi,
}) => {
  const liveApiRef = useRef<LmsApi>(injectedLiveApi ?? new LiveLmsApi());
  const demoApiRef = useRef<LmsApi | null>(injectedDemoApi ?? null);
  const demoImportPromiseRef = useRef<Promise<LmsApi> | null>(null);

  const [preferences, setPreferencesState] = useState<HiFiPreferences>(() =>
    loadPreferences(),
  );
  const [warmupActive, setWarmupActiveState] = useState<boolean>(
    () => preferences.warmupSequence,
  );
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoQueryParamEnabled());
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    isDemoQueryParamEnabled() ? 'demo' : 'connecting',
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [nextRetryAt, setNextRetryAt] = useState<number | null>(null);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [rescanProgress, setRescanProgress] = useState<RescanProgress | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [activePlayerId, setActivePlayerId] = useState<string | null>(() => {
    if (isDemoQueryParamEnabled()) return DEMO_INITIAL_PLAYER_ID;
    return getInitialPlayerQueryParam() ?? preferences.lastPlayerId;
  });
  const [status, setStatus] = useState<PlaybackStatus | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);

  const [favoriteUrls, setFavoriteUrls] = useState<ReadonlySet<string>>(() => new Set());
  const favoriteIdByUrlRef = useRef<Map<string, string>>(new Map());

  const [cliHistory, setCliHistory] = useState<CliHistoryEntry[]>(() =>
    loadPersistedCliHistory(),
  );
  const [statusLogs, setStatusLogs] = useState<StatusLogEntry[]>([]);
  const [toasts, setToasts] = useState<StatusLogEntry[]>([]);
  const [screensaverActive, setScreensaverActive] = useState<boolean>(false);

  const activePlayerIdRef = useRef<string | null>(activePlayerId);
  activePlayerIdRef.current = activePlayerId;

  const playersRef = useRef<Player[]>(players);
  playersRef.current = players;

  const statusRef = useRef<PlaybackStatus | null>(status);
  statusRef.current = status;

  const elapsedTimeRef = useRef<number>(elapsedTime);
  elapsedTimeRef.current = elapsedTime;

  const preferencesRef = useRef<HiFiPreferences>(preferences);
  preferencesRef.current = preferences;

  const warmupActiveRef = useRef<boolean>(warmupActive);
  warmupActiveRef.current = warmupActive;

  const isDemoModeRef = useRef<boolean>(isDemoMode);
  isDemoModeRef.current = isDemoMode;

  const isScanningRef = useRef<boolean>(false);
  isScanningRef.current = Boolean(
    serverStatus?.libraryStats.scanning || rescanProgress?.rescanning,
  );

  const connectionStatusRef = useRef<ConnectionStatus>(connectionStatus);
  connectionStatusRef.current = connectionStatus;

  const seekClockRef = useRef<SeekClockState>(createSeekClockState(null));
  const consecutiveFailuresRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusPollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverPollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(true);
  const sessionTokenRef = useRef<number>(0);
  const statusReqSeqRef = useRef<number>(0);
  const serverReqSeqRef = useRef<number>(0);
  const favReqSeqRef = useRef<number>(0);

  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const logSeqRef = useRef<number>(0);
  const screensaverEngagedAtRef = useRef<number>(0);
  const screensaverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityMarkRef = useRef<number>(0);
  const rearmScreensaverRef = useRef<() => void>(() => {});
  const rescheduleServerPollRef = useRef<() => void>(() => {});

  const getElapsedTime = useCallback(() => elapsedTimeRef.current, []);

  const setWarmupActive = useCallback((active: boolean) => {
    warmupActiveRef.current = active;
    setWarmupActiveState(active);
  }, []);

  /**
   * Lazily resolves the active LmsApi implementation, dynamically code-splitting
   * `DemoLmsApi` so live LMS users never download the 2,300-line offline mock on boot.
   */
  const getActiveApi = useCallback(async (): Promise<LmsApi> => {
    if (!isDemoModeRef.current) {
      return liveApiRef.current;
    }
    if (demoApiRef.current) {
      return demoApiRef.current;
    }
    if (!demoImportPromiseRef.current) {
      demoImportPromiseRef.current = import('../lms/demoMock').then((mod) => {
        const instance = new mod.DemoLmsApi();
        demoApiRef.current = instance;
        return instance;
      });
    }
    return demoImportPromiseRef.current;
  }, []);

  // --------------------------------------------------------------------------
  // Status Log & Toast Announcer
  // --------------------------------------------------------------------------

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushLog = useCallback(
    (
      level: StatusLogLevel,
      source: string,
      message: string,
      options?: { toast?: boolean },
    ) => {
      logSeqRef.current += 1;
      const entry: StatusLogEntry = {
        id: `log-${Date.now()}-${logSeqRef.current}`,
        timestamp: Date.now(),
        level,
        source: source.toUpperCase(),
        message,
      };
      setStatusLogs((prev) => [...prev.slice(-(MAX_STATUS_LOGS - 1)), entry]);

      const shouldToast = options?.toast ?? (level === 'error' || level === 'warn');
      if (shouldToast) {
        setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), entry]);
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(entry.id);
          setToasts((prev) => prev.filter((t) => t.id !== entry.id));
        }, TOAST_TTL_MS);
        toastTimersRef.current.set(entry.id, timer);
      }
    },
    [],
  );

  const clearStatusLogs = useCallback(() => {
    setStatusLogs([]);
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  // --------------------------------------------------------------------------
  // Preferences Persistence
  // --------------------------------------------------------------------------

  const updatePreferences = useCallback((patch: Partial<HiFiPreferences>) => {
    setPreferencesState((prev) => persistUpdatedPreferences(prev, patch));
  }, []);

  // --------------------------------------------------------------------------
  // Derived Player & Speaker Zone Group Views
  // --------------------------------------------------------------------------

  const syncGroups = useMemo<SyncGroup[]>(
    () => buildSyncGroups(players, activePlayerId),
    [players, activePlayerId],
  );

  const activePlayer = useMemo<Player | null>(() => {
    if (players.length === 0) return null;
    if (activePlayerId) {
      const match = players.find(
        (p) => p.id.toLowerCase() === activePlayerId.toLowerCase(),
      );
      if (match) return match;
    }
    return players.find((p) => p.connected) ?? players[0] ?? null;
  }, [players, activePlayerId]);

  const activeGroup = useMemo<SyncGroup | null>(() => {
    if (!activePlayer) return null;
    const targetLower = activePlayer.id.toLowerCase();
    return (
      syncGroups.find((g) =>
        g.members.some((m) => m.id.toLowerCase() === targetLower),
      ) ?? null
    );
  }, [syncGroups, activePlayer]);

  // --------------------------------------------------------------------------
  // Timers & Reconcilers
  // --------------------------------------------------------------------------

  const clearPollTimers = useCallback(() => {
    if (statusPollTimerRef.current) {
      clearTimeout(statusPollTimerRef.current);
      statusPollTimerRef.current = null;
    }
    if (serverPollTimerRef.current) {
      clearTimeout(serverPollTimerRef.current);
      serverPollTimerRef.current = null;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const reconcileActivePlayerId = useCallback((nextPlayers: Player[]): string | null => {
    if (nextPlayers.length === 0) return null;
    const current = activePlayerIdRef.current;
    if (current) {
      const exact = nextPlayers.find((p) => p.id.toLowerCase() === current.toLowerCase());
      if (exact) return exact.id;
    }
    const saved = preferencesRef.current.lastPlayerId;
    if (saved) {
      const remembered = nextPlayers.find((p) => p.id.toLowerCase() === saved.toLowerCase());
      if (remembered) return remembered.id;
    }
    const playing = nextPlayers.find((p) => p.connected && p.isPlaying);
    if (playing) return playing.id;
    const connected = nextPlayers.find((p) => p.connected);
    return connected?.id ?? nextPlayers[0].id;
  }, []);

  const applyPlaybackSnapshot = useCallback((nextStatus: PlaybackStatus | null) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
    if (!nextStatus) {
      seekClockRef.current = createSeekClockState(null);
      elapsedTimeRef.current = 0;
      setElapsedTime(0);
      return;
    }
    const now = Date.now();
    seekClockRef.current = reconcileSeekHeartbeat(
      seekClockRef.current,
      {
        mode: nextStatus.mode,
        time: nextStatus.time,
        duration: nextStatus.duration,
        rate: nextStatus.rate,
        updatedAt: nextStatus.updatedAt,
        playerId: nextStatus.playerId,
        trackKey: trackKeyFromStatus(nextStatus),
      },
      now,
    );
    const sampled = sampleSeekClock(seekClockRef.current, now);
    elapsedTimeRef.current = sampled;
    setElapsedTime(sampled);

    // Keep player snapshot in sync immediately between serverstatus polls
    setPlayers((prev) => {
      const idx = prev.findIndex(
        (p) => p.id.toLowerCase() === nextStatus.playerId.toLowerCase(),
      );
      if (idx === -1) return prev;
      const existing = prev[idx];
      if (
        existing.power === nextStatus.power &&
        existing.mode === nextStatus.mode &&
        existing.volume === nextStatus.volume &&
        existing.muted === nextStatus.muted &&
        existing.name === nextStatus.playerName
      ) {
        return prev;
      }
      const next = [...prev];
      next[idx] = {
        ...existing,
        name: nextStatus.playerName || existing.name,
        power: nextStatus.power,
        mode: nextStatus.mode,
        isPlaying: nextStatus.mode === 'play',
        volume: nextStatus.volume,
        muted: nextStatus.muted,
      };
      return next;
    });
  }, []);

  const refreshFavorites = useCallback(async () => {
    const seq = ++favReqSeqRef.current;
    const session = sessionTokenRef.current;
    try {
      const activeApi = await getActiveApi();
      const rootItems = await activeApi.getFavorites();
      if (!mountedRef.current || seq !== favReqSeqRef.current || session !== sessionTokenRef.current) {
        return;
      }

      const idByUrl = new Map<string, string>();
      const register = (items: Favorite[]) => {
        for (const item of items) {
          if (item.url && item.id) {
            idByUrl.set(item.url, item.id);
          }
        }
      };
      register(rootItems);

      // Also scan first-level favorite folders so starred radio streams inside folders show as starred
      const folders = rootItems.filter((f) => f.hasItems && f.id).slice(0, 8);
      if (folders.length > 0) {
        const childrenResults = await Promise.allSettled(
          folders.map((folder) => activeApi.getFavorites(folder.id)),
        );
        if (
          !mountedRef.current ||
          seq !== favReqSeqRef.current ||
          session !== sessionTokenRef.current
        ) {
          return;
        }
        for (const res of childrenResults) {
          if (res.status === 'fulfilled') {
            register(res.value);
          }
        }
      }

      favoriteIdByUrlRef.current = idByUrl;
      setFavoriteUrls(new Set(idByUrl.keys()));
    } catch {
      // Optional favorites sync failure should not disrupt playback
    }
  }, [getActiveApi]);

  const fetchActiveStatus = useCallback(
    async (explicitPlayerId?: string, expectedSession?: number): Promise<PlaybackStatus | null> => {
      const session = expectedSession ?? sessionTokenRef.current;
      const targetId = explicitPlayerId ?? activePlayerIdRef.current;
      if (!targetId) {
        applyPlaybackSnapshot(null);
        return null;
      }

      const seq = ++statusReqSeqRef.current;
      const activeApi = await getActiveApi();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== statusReqSeqRef.current) {
        return null;
      }

      const prevStatus = statusRef.current;
      const hintStart =
        prevStatus && prevStatus.playerId.toLowerCase() === targetId.toLowerCase()
          ? prevStatus.queueWindowStart
          : undefined;

      const nextStatus = await activeApi.getPlayerStatus(targetId, undefined, hintStart);
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== statusReqSeqRef.current) {
        return null;
      }

      consecutiveFailuresRef.current = 0;
      applyPlaybackSnapshot(nextStatus);
      return nextStatus;
    },
    [applyPlaybackSnapshot, getActiveApi],
  );

  const scheduleReconnectRef = useRef<(reason: string) => void>(() => {});
  const startPollingLoopsRef = useRef<(session: number) => void>(() => {});

  const fetchServerAndPlayers = useCallback(
    async (
      expectedSession?: number,
      options?: { skipActiveStatus?: boolean },
    ): Promise<ServerStatus | null> => {
      const session = expectedSession ?? sessionTokenRef.current;
      const seq = ++serverReqSeqRef.current;
      const activeApi = await getActiveApi();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== serverReqSeqRef.current) {
        return null;
      }

      const srv = await activeApi.getServerStatus();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== serverReqSeqRef.current) {
        return null;
      }

      consecutiveFailuresRef.current = 0;
      reconnectAttemptRef.current = 0;
      setReconnectAttempt(0);
      setNextRetryAt(null);
      setConnectionError(null);
      const nextConn: ConnectionStatus = isDemoModeRef.current ? 'demo' : 'connected';
      connectionStatusRef.current = nextConn;
      setConnectionStatus(nextConn);
      setServerStatus(srv);
      setRescanProgress(srv.rescanProgress ?? null);
      isScanningRef.current = Boolean(srv.libraryStats.scanning || srv.rescanProgress?.rescanning);
      playersRef.current = srv.players;
      setPlayers(srv.players);

      const resolvedPlayerId = reconcileActivePlayerId(srv.players);
      const changedPlayer = resolvedPlayerId !== activePlayerIdRef.current;
      if (changedPlayer) {
        activePlayerIdRef.current = resolvedPlayerId;
        setActivePlayerId(resolvedPlayerId);
        if (resolvedPlayerId && !isDemoModeRef.current) {
          updatePreferences({ lastPlayerId: resolvedPlayerId });
        }
      }

      if (!options?.skipActiveStatus) {
        if (resolvedPlayerId && (!statusRef.current || changedPlayer)) {
          await fetchActiveStatus(resolvedPlayerId, session);
        } else if (!resolvedPlayerId) {
          applyPlaybackSnapshot(null);
        }
      } else if (!resolvedPlayerId) {
        applyPlaybackSnapshot(null);
      }

      return srv;
    },
    [applyPlaybackSnapshot, fetchActiveStatus, getActiveApi, reconcileActivePlayerId, updatePreferences],
  );

  const handlePollFailure = useCallback(
    (err: unknown, session: number, immediate = false) => {
      if (!mountedRef.current || session !== sessionTokenRef.current || isDemoModeRef.current) {
        return;
      }

      const outcome = evaluatePollFailure({
        err,
        consecutiveFailures: consecutiveFailuresRef.current,
        immediate,
      });
      consecutiveFailuresRef.current = outcome.nextFailures;

      if (outcome.action === 'auth_error') {
        // P0 HTTP 401/403: invalidate session FIRST, stop all timers, do NOT auto-retry
        sessionTokenRef.current += 1;
        clearPollTimers();
        clearReconnectTimer();
        reconnectAttemptRef.current = 0;
        setReconnectAttempt(0);
        setNextRetryAt(null);
        connectionStatusRef.current = 'auth_error';
        setConnectionStatus('auth_error');
        setConnectionError(outcome.message);
        pushLog('error', 'AUTH', `LMS authentication required: ${outcome.message}`);
        return;
      }

      if (outcome.action === 'backoff') {
        // P0 Offline Poll Storm Fix: increment sessionToken BEFORE clearing timers / scheduling backoff
        // so in-flight .finally() handlers see a stale session token and NEVER re-arm poll timers!
        sessionTokenRef.current += 1;
        clearPollTimers();
        connectionStatusRef.current = 'error';
        setConnectionStatus('error');
        setConnectionError(outcome.message);
        pushLog('error', 'LINK', `LMS signal lost: ${outcome.message}`);
        scheduleReconnectRef.current(outcome.message);
      }
    },
    [clearPollTimers, clearReconnectTimer, pushLog],
  );

  const connectAndStart = useCallback(
    async (isAutoRetry = false) => {
      const session = ++sessionTokenRef.current;
      clearPollTimers();
      clearReconnectTimer();

      if (!isAutoRetry) {
        reconnectAttemptRef.current = 0;
        setReconnectAttempt(0);
        setNextRetryAt(null);
        if (!isDemoModeRef.current) {
          liveApiRef.current.resetConnectionCache?.();
        }
      }

      const nextStatus: ConnectionStatus = isDemoModeRef.current ? 'demo' : 'connecting';
      connectionStatusRef.current = nextStatus;
      setConnectionStatus(nextStatus);
      setConnectionError(null);

      try {
        // Eliminate duplicate fetchActiveStatus(): skip inside fetchServerAndPlayers, then fetch once below
        const srv = await fetchServerAndPlayers(session, { skipActiveStatus: true });
        if (!mountedRef.current || session !== sessionTokenRef.current || !srv) return;
        if (activePlayerIdRef.current) {
          await fetchActiveStatus(activePlayerIdRef.current, session);
        }
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        void refreshFavorites();
        pushLog(
          'success',
          isDemoModeRef.current ? 'DEMO' : 'LMS',
          isDemoModeRef.current
            ? `Audiophile Demo Bench active (${srv.players.length} zones)`
            : `Locked to ${srv.serverName} v${srv.serverVersion || '?'} (${srv.players.length} zones)`,
          { toast: false },
        );
        startPollingLoopsRef.current(session);
      } catch (err) {
        handlePollFailure(err, session, true);
      }
    },
    [
      clearPollTimers,
      clearReconnectTimer,
      fetchActiveStatus,
      fetchServerAndPlayers,
      handlePollFailure,
      pushLog,
      refreshFavorites,
    ],
  );

  scheduleReconnectRef.current = (_reason: string) => {
    clearReconnectTimer();
    if (!mountedRef.current || isDemoModeRef.current) return;

    reconnectAttemptRef.current += 1;
    const attempt = reconnectAttemptRef.current;
    const delayMs = computeReconnectDelayMs(attempt);
    const retryAt = Date.now() + delayMs;

    setReconnectAttempt(attempt);
    setNextRetryAt(retryAt);

    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      if (!mountedRef.current || isDemoModeRef.current) return;
      void connectAndStart(true);
    }, delayMs);
  };

  startPollingLoopsRef.current = (session: number) => {
    const scheduleStatus = () => {
      if (statusPollTimerRef.current) {
        clearTimeout(statusPollTimerRef.current);
        statusPollTimerRef.current = null;
      }
      if (!mountedRef.current || session !== sessionTokenRef.current) return;
      // Suspend poll timers cleanly while tab is hidden (visibilitychange wakes & re-arms)
      if (typeof document !== 'undefined' && document.hidden) return;

      const delay =
        statusRef.current?.mode === 'play' ? POLL_STATUS_PLAYING_MS : POLL_STATUS_IDLE_MS;

      statusPollTimerRef.current = setTimeout(() => {
        statusPollTimerRef.current = null;
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;

        void fetchActiveStatus(undefined, session)
          .catch((err) => handlePollFailure(err, session, false))
          .finally(() => {
            if (mountedRef.current && session === sessionTokenRef.current) {
              scheduleStatus();
            }
          });
      }, delay);
    };

    const scheduleServer = () => {
      if (serverPollTimerRef.current) {
        clearTimeout(serverPollTimerRef.current);
        serverPollTimerRef.current = null;
      }
      if (!mountedRef.current || session !== sessionTokenRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const delay = isScanningRef.current ? POLL_SERVER_SCANNING_MS : POLL_SERVER_NORMAL_MS;

      serverPollTimerRef.current = setTimeout(() => {
        serverPollTimerRef.current = null;
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;

        void fetchServerAndPlayers(session)
          .catch((err) => handlePollFailure(err, session, false))
          .finally(() => {
            if (mountedRef.current && session === sessionTokenRef.current) {
              scheduleServer();
            }
          });
      }, delay);
    };

    rescheduleServerPollRef.current = () => {
      if (mountedRef.current && session === sessionTokenRef.current) {
        scheduleServer();
      }
    };

    scheduleStatus();
    scheduleServer();
  };

  // Lifecycle boot, mode switch, tab-wake & online recovery
  useEffect(() => {
    mountedRef.current = true;
    void connectAndStart(false);

    const onVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        clearPollTimers();
        return;
      }
      // Tab woke up
      rearmScreensaverRef.current();
      const conn = connectionStatusRef.current;
      if (conn === 'error' && !isDemoModeRef.current) {
        void connectAndStart(false);
        return;
      }
      if (conn === 'connected' || conn === 'demo') {
        const session = sessionTokenRef.current;
        void Promise.all([
          fetchServerAndPlayers(session, { skipActiveStatus: true }),
          fetchActiveStatus(undefined, session),
        ])
          .catch((err) => handlePollFailure(err, session, false))
          .finally(() => {
            if (mountedRef.current && session === sessionTokenRef.current) {
              startPollingLoopsRef.current(session);
            }
          });
      }
    };

    const onOnline = () => {
      if (isDemoModeRef.current) return;
      const conn = connectionStatusRef.current;
      if (conn === 'error' || conn === 'disconnected') {
        void connectAndStart(false);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }

    return () => {
      mountedRef.current = false;
      clearPollTimers();
      clearReconnectTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  // Smooth 250ms seek interpolation ticker (isolated in PlaybackClockContext, paused on error/auth_error)
  useEffect(() => {
    if (
      connectionStatus === 'error' ||
      connectionStatus === 'auth_error' ||
      connectionStatus === 'disconnected'
    ) {
      // Freeze seek clock at current sampled position while offline
      const frozen = sampleSeekClock(seekClockRef.current, Date.now());
      seekClockRef.current = {
        ...seekClockRef.current,
        baseTime: frozen,
        anchorMs: Date.now(),
        rate: 0,
      };
      elapsedTimeRef.current = frozen;
      setElapsedTime(frozen);
      return;
    }

    if (status?.mode !== 'play') return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const sampled = sampleSeekClock(seekClockRef.current, Date.now());
      elapsedTimeRef.current = sampled;
      setElapsedTime(sampled);
    }, SEEK_TICK_MS);
    return () => clearInterval(interval);
  }, [status?.mode, status?.playerId, status?.currentTrack?.id, connectionStatus]);

  // --------------------------------------------------------------------------
  // Screensaver (Auto-Engage on Inactivity While Playing + Guarded & Wake-Safe)
  // --------------------------------------------------------------------------

  const engageScreensaver = useCallback(() => {
    if (screensaverTimerRef.current) {
      clearTimeout(screensaverTimerRef.current);
      screensaverTimerRef.current = null;
    }
    screensaverEngagedAtRef.current = Date.now();
    setScreensaverActive(true);
  }, []);

  const dismissScreensaver = useCallback((immediate = false) => {
    if (!immediate && Date.now() - screensaverEngagedAtRef.current < SCREENSAVER_ENGAGE_GRACE_MS) {
      return;
    }
    setScreensaverActive(false);
    lastActivityMarkRef.current = Date.now();
  }, []);

  useEffect(() => {
    const clearTimer = () => {
      if (screensaverTimerRef.current) {
        clearTimeout(screensaverTimerRef.current);
        screensaverTimerRef.current = null;
      }
    };

    if (
      !preferences.screensaverEnabled ||
      status?.mode !== 'play' ||
      screensaverActive ||
      warmupActive ||
      typeof window === 'undefined'
    ) {
      clearTimer();
      rearmScreensaverRef.current = () => {};
      return clearTimer;
    }

    const timeoutMs = Math.max(10, preferences.screensaverTimeoutSec) * 1000;

    const armTimer = () => {
      clearTimer();
      screensaverTimerRef.current = setTimeout(() => {
        screensaverTimerRef.current = null;
        if (
          !mountedRef.current ||
          statusRef.current?.mode !== 'play' ||
          !preferencesRef.current.screensaverEnabled ||
          warmupActiveRef.current
        ) {
          return;
        }
        if (typeof document !== 'undefined') {
          if (document.hidden) {
            return;
          }
          // Skip auto-engage if a modal <dialog> is open or user is editing an input
          if (
            document.querySelector('dialog[open]') ||
            isEditableDomElement(document.activeElement)
          ) {
            armTimer();
            return;
          }
        }
        screensaverEngagedAtRef.current = Date.now();
        setScreensaverActive(true);
      }, timeoutMs);
    };

    rearmScreensaverRef.current = armTimer;

    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityMarkRef.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityMarkRef.current = now;
      armTimer();
    };

    armTimer();
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
    ];
    for (const evt of events) {
      window.addEventListener(evt, onUserActivity, { passive: true });
    }

    return () => {
      clearTimer();
      rearmScreensaverRef.current = () => {};
      for (const evt of events) {
        window.removeEventListener(evt, onUserActivity);
      }
    };
  }, [
    preferences.screensaverEnabled,
    preferences.screensaverTimeoutSec,
    status?.mode,
    screensaverActive,
    warmupActive,
  ]);

  // --------------------------------------------------------------------------
  // Mode & Connection Controls
  // --------------------------------------------------------------------------

  const enableDemoMode = useCallback(() => {
    sessionTokenRef.current += 1;
    clearPollTimers();
    clearReconnectTimer();
    isDemoModeRef.current = true;
    activePlayerIdRef.current = DEMO_INITIAL_PLAYER_ID;
    setActivePlayerId(DEMO_INITIAL_PLAYER_ID);
    setIsDemoMode(true);
    pushLog('info', 'DEMO', 'Switched to Silverface Hi-Fi Demo Bench', { toast: true });
  }, [clearPollTimers, clearReconnectTimer, pushLog]);

  const disableDemoMode = useCallback(() => {
    sessionTokenRef.current += 1;
    clearPollTimers();
    clearReconnectTimer();
    isDemoModeRef.current = false;
    // Demo hygiene: clear all mock state and reset seek clock cleanly before live reconnect
    statusRef.current = null;
    playersRef.current = [];
    setStatus(null);
    setPlayers([]);
    setServerStatus(null);
    setRescanProgress(null);
    favoriteIdByUrlRef.current = new Map();
    setFavoriteUrls(new Set());
    seekClockRef.current = createSeekClockState(null);
    elapsedTimeRef.current = 0;
    setElapsedTime(0);
    liveApiRef.current.resetConnectionCache?.();

    activePlayerIdRef.current = preferencesRef.current.lastPlayerId;
    setActivePlayerId(preferencesRef.current.lastPlayerId);
    setIsDemoMode(false);
    pushLog('info', 'LMS', 'Reconnecting live same-origin /jsonrpc.js signal', { toast: true });
  }, [clearPollTimers, clearReconnectTimer, pushLog]);

  const retryConnection = useCallback(async () => {
    await connectAndStart(false);
  }, [connectAndStart]);

  const refreshNow = useCallback(async () => {
    try {
      await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
      await fetchActiveStatus();
      void refreshFavorites();
    } catch (err) {
      pushLog('error', 'LINK', `Refresh failed: ${formatError(err)}`);
    }
  }, [fetchActiveStatus, fetchServerAndPlayers, pushLog, refreshFavorites]);

  // --------------------------------------------------------------------------
  // Helper: Require Player & Refresh After Mutation
  // --------------------------------------------------------------------------

  const resolveTargetPlayerId = useCallback((explicitPlayerId?: string): string => {
    const resolved = explicitPlayerId ?? activePlayerIdRef.current ?? playersRef.current[0]?.id;
    if (!resolved) {
      throw new Error('No active LMS player available');
    }
    return resolved;
  }, []);

  const refreshAfterMutation = useCallback(
    async (targetPlayerId?: string, includeServer = false) => {
      try {
        if (includeServer) {
          await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
        }
        const activeId = activePlayerIdRef.current;
        if (!targetPlayerId || (activeId && targetPlayerId.toLowerCase() === activeId.toLowerCase())) {
          await fetchActiveStatus();
        } else if (!includeServer) {
          await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
        }
      } catch {
        // Polling loop will reconcile on next tick
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers],
  );

  // --------------------------------------------------------------------------
  // Player Selection & Transport Actions
  // --------------------------------------------------------------------------

  const selectPlayer = useCallback(
    (playerId: string) => {
      activePlayerIdRef.current = playerId;
      setActivePlayerId(playerId);
      if (!isDemoModeRef.current) {
        updatePreferences({ lastPlayerId: playerId });
      }
      void fetchActiveStatus(playerId).catch((err) => {
        pushLog('error', 'ZONE', `Failed switching speaker zone: ${formatError(err)}`);
      });
    },
    [fetchActiveStatus, pushLog, updatePreferences],
  );

  const playbackControl = useCallback(
    async (action: PlaybackAction, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playbackControl(target, action);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'DECK', `Transport "${action}" failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const seek = useCallback(
    async (seconds: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        if (!playerId || playerId.toLowerCase() === activePlayerIdRef.current?.toLowerCase()) {
          const now = Date.now();
          seekClockRef.current = recordPendingSeek(seekClockRef.current, seconds, now);
          const sampled = sampleSeekClock(seekClockRef.current, now);
          elapsedTimeRef.current = sampled;
          setElapsedTime(sampled);
        }
        const activeApi = await getActiveApi();
        await activeApi.seek(target, seconds);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'DECK', `Seek failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setVolume = useCallback(
    async (volume: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const clamped = Math.min(100, Math.max(0, Math.round(volume)));
        setPlayers((prev) =>
          prev.map((p) =>
            p.id.toLowerCase() === target.toLowerCase()
              ? { ...p, volume: clamped, muted: clamped > 0 ? false : p.muted }
              : p,
          ),
        );
        if (statusRef.current?.playerId.toLowerCase() === target.toLowerCase()) {
          setStatus((prev) =>
            prev ? { ...prev, volume: clamped, muted: clamped > 0 ? false : prev.muted } : prev,
          );
        }
        const activeApi = await getActiveApi();
        await activeApi.setVolume(target, clamped);
      } catch (err) {
        pushLog('error', 'PREAMP', `Volume adjustment failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  const adjustVolume = useCallback(
    async (delta: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.adjustVolume(target, delta);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'PREAMP', `Volume step failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setMute = useCallback(
    async (muted: boolean | 'toggle', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setMute(target, muted);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'PREAMP', `Mute relay failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setPower = useCallback(
    async (power: boolean, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setPower(target, power);
        await refreshAfterMutation(target, true);
      } catch (err) {
        pushLog('error', 'POWER', `Power relay failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setShuffle = useCallback(
    async (mode: ShuffleMode, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setShuffle(target, mode);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'DECK', `Shuffle selector failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const cycleShuffle = useCallback(
    async (playerId?: string) => {
      const current = statusRef.current?.shuffle ?? 0;
      const next = ((current + 1) % 3) as ShuffleMode;
      await setShuffle(next, playerId);
    },
    [setShuffle],
  );

  const setRepeat = useCallback(
    async (mode: RepeatMode, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setRepeat(target, mode);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'DECK', `Repeat selector failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const cycleRepeat = useCallback(
    async (playerId?: string) => {
      const current = statusRef.current?.repeat ?? 0;
      const next = ((current + 1) % 3) as RepeatMode;
      await setRepeat(next, playerId);
    },
    [setRepeat],
  );

  const setSleepTimer = useCallback(
    async (seconds: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setSleepTimer(target, seconds);
        pushLog(
          'success',
          'TIMER',
          seconds > 0
            ? `Auto-standby armed: ${Math.round(seconds / 60)} min`
            : 'Auto-standby timer cleared',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'TIMER', `Sleep timer failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const renamePlayer = useCallback(
    async (playerId: string, name: string) => {
      try {
        const trimmed = name.trim();
        if (!trimmed) return;
        const activeApi = await getActiveApi();
        await activeApi.renamePlayer(playerId, trimmed);
        pushLog('success', 'ZONE', `Renamed speaker zone to ${trimmed}`, { toast: true });
        await refreshAfterMutation(playerId, true);
      } catch (err) {
        pushLog('error', 'ZONE', `Zone rename failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const getPlayerAudioPrefs = useCallback(
    async (playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      return activeApi.getPlayerAudioPrefs(target);
    },
    [getActiveApi, resolveTargetPlayerId],
  );

  const setPlayerAudioPrefs = useCallback(
    async (patch: Partial<PlayerAudioPrefs>, playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      const updated = await activeApi.setPlayerAudioPrefs(target, patch);
      pushLog('success', 'AUDIO', 'Zone audio preferences saved', { toast: true });
      return updated;
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  // --------------------------------------------------------------------------
  // Multi-Room Speaker Zone Sync & Presets
  // --------------------------------------------------------------------------

  const executeSyncPlan = useCallback(
    async (plan: SyncOperationPlan, label: string) => {
      const activeApi = await getActiveApi();
      for (const roomId of plan.toUnsync) {
        await activeApi.unsyncPlayer(roomId);
      }
      for (const op of plan.toSync) {
        await activeApi.syncPlayers(op.leaderPlayerId, op.joiningPlayerId);
      }
      pushLog('success', 'ZONE', label, { toast: true });
      await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
      await fetchActiveStatus();
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const syncRoomToLeader = useCallback(
    async (leaderId: string, joiningId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.syncPlayers(leaderId, joiningId);
        pushLog('success', 'ZONE', 'Zone linked to lead receiver', { toast: true });
        await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
        await fetchActiveStatus();
      } catch (err) {
        pushLog('error', 'ZONE', `Zone sync failed: ${formatError(err)}`);
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const unsyncRoom = useCallback(
    async (playerId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.unsyncPlayer(playerId);
        pushLog('info', 'ZONE', 'Speaker zone unlinked', { toast: true });
        await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
        await fetchActiveStatus();
      } catch (err) {
        pushLog('error', 'ZONE', `Zone unlink failed: ${formatError(err)}`);
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const toggleRoomSync = useCallback(
    async (leaderId: string, memberId: string) => {
      try {
        const plan = planToggleSyncMember(playersRef.current, leaderId, memberId);
        if (plan.toSync.length === 0 && plan.toUnsync.length === 0) return;
        const label =
          plan.toSync.length > 0 ? 'Zone linked to group' : 'Zone unlinked from group';
        await executeSyncPlan(plan, label);
      } catch (err) {
        pushLog('error', 'ZONE', `Toggle zone sync failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog],
  );

  const switchGroupLeader = useCallback(
    async (memberIds: string[], newLeaderId: string) => {
      try {
        const plan = planLeaderSwitch(playersRef.current, memberIds, newLeaderId);
        if (!plan.effectiveLeaderId) return;
        if (plan.toUnsync.length > 0 || plan.toSync.length > 0) {
          await executeSyncPlan(plan, 'Lead speaker zone updated');
        } else {
          const targetName =
            playersRef.current.find(
              (p) => p.id.toLowerCase() === plan.effectiveLeaderId!.toLowerCase(),
            )?.name ?? plan.effectiveLeaderId;
          pushLog(
            'success',
            'ZONE',
            `Active lead control switched to ${targetName} (playback preserved)`,
            { toast: true },
          );
        }
        selectPlayer(plan.effectiveLeaderId);
      } catch (err) {
        pushLog('error', 'ZONE', `Lead zone switch failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog, selectPlayer],
  );

  const groupAllRooms = useCallback(
    async (leaderId?: string) => {
      try {
        const plan = planGroupAll(playersRef.current, leaderId ?? activePlayerIdRef.current);
        if (!plan.effectiveLeaderId) return;
        await executeSyncPlan(plan, 'All speaker zones linked (whole-home sync)');
      } catch (err) {
        pushLog('error', 'ZONE', `Group all zones failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog],
  );

  const ungroupAllRooms = useCallback(async () => {
    try {
      const plan = planUngroupAll(playersRef.current);
      if (plan.toUnsync.length === 0) return;
      await executeSyncPlan(plan, 'All speaker zone groups separated');
    } catch (err) {
      pushLog('error', 'ZONE', `Ungroup all failed: ${formatError(err)}`);
    }
  }, [executeSyncPlan, pushLog]);

  const setGroupMasterVolume = useCallback(
    async (baseVolumes: Record<string, number>, targetMasterVolume: number) => {
      try {
        // Exclude muted members if at least one member in the group is unmuted
        const mutedSet = new Set(
          playersRef.current.filter((p) => p.muted).map((p) => p.id.toLowerCase()),
        );
        const hasAnyUnmuted = Object.keys(baseVolumes).some(
          (id) => !mutedSet.has(id.toLowerCase()),
        );
        const nextMap = computeProportionalGroupVolumes(
          baseVolumes,
          targetMasterVolume,
          hasAnyUnmuted ? mutedSet : undefined,
        );
        const entries = Object.entries(nextMap);
        if (entries.length === 0) return;

        const nextByLower = new Map(entries.map(([id, vol]) => [id.toLowerCase(), vol] as const));

        setPlayers((prev) =>
          prev.map((p) => {
            const nextVol = nextByLower.get(p.id.toLowerCase());
            if (nextVol === undefined) return p;
            return { ...p, volume: nextVol, muted: nextVol > 0 ? false : p.muted };
          }),
        );

        // Optimistically update status.volume if active player is in the scaled group
        const activeIdLower = statusRef.current?.playerId.toLowerCase();
        if (activeIdLower && nextByLower.has(activeIdLower)) {
          const nextVol = nextByLower.get(activeIdLower)!;
          setStatus((prev) =>
            prev && prev.playerId.toLowerCase() === activeIdLower
              ? { ...prev, volume: nextVol, muted: nextVol > 0 ? false : prev.muted }
              : prev,
          );
        }

        const activeApi = await getActiveApi();
        await Promise.all(entries.map(([id, vol]) => activeApi.setVolume(id, vol)));
      } catch (err) {
        pushLog('error', 'PREAMP', `Group master attenuator failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog],
  );

  const setGroupMute = useCallback(
    async (memberIds: string[], muted: boolean) => {
      try {
        const activeApi = await getActiveApi();
        await Promise.all(memberIds.map((id) => activeApi.setMute(id, muted)));
        await refreshAfterMutation(undefined, true);
      } catch (err) {
        pushLog('error', 'PREAMP', `Group mute failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const saveRoomPreset = useCallback(
    (name: string, leaderId?: string, includeVolumes = true): RoomPreset | null => {
      const targetLeader = leaderId ?? activePlayerIdRef.current;
      if (!targetLeader) return null;
      const preset = captureRoomPreset(name, playersRef.current, targetLeader, {
        includeVolumes,
      });
      if (!preset) return null;

      updatePreferences({
        roomPresets: [preset, ...preferencesRef.current.roomPresets],
      });
      pushLog('success', 'PRESET', `Stored zone preset "${preset.name}"`, { toast: true });
      return preset;
    },
    [pushLog, updatePreferences],
  );

  const applyRoomPreset = useCallback(
    async (presetId: string) => {
      const preset = preferencesRef.current.roomPresets.find((p) => p.id === presetId);
      if (!preset) return;
      try {
        const plan = planPresetSyncOperations(playersRef.current, preset);
        if (!plan.effectiveLeaderId) {
          pushLog('warn', 'PRESET', `No speaker zones from "${preset.name}" are online`, {
            toast: true,
          });
          return;
        }
        await executeSyncPlan(plan, `Recalled zone preset "${preset.name}"`);
        if (preset.memberVolumes) {
          const onlineByLower = new Map(
            playersRef.current
              .filter((p) => p.connected)
              .map((p) => [p.id.toLowerCase(), p.id] as const),
          );
          const activeApi = await getActiveApi();
          const volOps = Object.entries(preset.memberVolumes)
            .map(([id, vol]) => {
              const canonicalId = onlineByLower.get(id.toLowerCase());
              return canonicalId ? activeApi.setVolume(canonicalId, vol) : null;
            })
            .filter((op): op is Promise<void> => op !== null);
          if (volOps.length > 0) {
            await Promise.all(volOps);
            await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
          }
        }
        selectPlayer(plan.effectiveLeaderId);
      } catch (err) {
        pushLog('error', 'PRESET', `Preset recall failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, fetchServerAndPlayers, getActiveApi, pushLog, selectPlayer],
  );

  const deleteRoomPreset = useCallback(
    (presetId: string) => {
      updatePreferences({
        roomPresets: preferencesRef.current.roomPresets.filter((p) => p.id !== presetId),
      });
      pushLog('info', 'PRESET', 'Zone preset removed', { toast: true });
    },
    [pushLog, updatePreferences],
  );

  // --------------------------------------------------------------------------
  // Queue Operations
  // --------------------------------------------------------------------------

  const jumpToQueueIndex = useCallback(
    async (index: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.jumpToQueueIndex(target, index);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Cue track #${index + 1} failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const moveQueueItem = useCallback(
    async (fromIndex: number, toIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.moveQueueItem(target, fromIndex, toIndex);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Reorder queue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const removeQueueIndex = useCallback(
    async (index: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.removeQueueIndex(target, index);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Remove track failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const clearQueue = useCallback(
    async (playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.clearQueue(target);
        pushLog('info', 'QUEUE', 'Playback queue cleared', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Clear queue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const saveQueueAsPlaylist = useCallback(
    async (name: string, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.saveQueueAsPlaylist(target, name);
        pushLog('success', 'QUEUE', `Saved queue as playlist "${name.trim()}"`, {
          toast: true,
        });
      } catch (err) {
        pushLog('error', 'QUEUE', `Save playlist failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  const loadQueueSlice = useCallback(
    async (start: number, limit = 100, playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      return activeApi.getQueueSlice(target, start, limit);
    },
    [getActiveApi, resolveTargetPlayerId],
  );

  // --------------------------------------------------------------------------
  // Library / Record Shelf, Read/Write Favorites & XMLBrowser Actions
  // --------------------------------------------------------------------------

  const getAlbums = useCallback(
    async (options?: AlbumQueryOptions) => (await getActiveApi()).getAlbums(options),
    [getActiveApi],
  );
  const getAlbumTracks = useCallback(
    async (albumId: string) => (await getActiveApi()).getAlbumTracks(albumId),
    [getActiveApi],
  );
  const getArtists = useCallback(
    async (start?: number, limit?: number, search?: string) =>
      (await getActiveApi()).getArtists(start, limit, search),
    [getActiveApi],
  );
  const getGenres = useCallback(
    async (start?: number, limit?: number) => (await getActiveApi()).getGenres(start, limit),
    [getActiveApi],
  );
  const getPlaylists = useCallback(
    async (start?: number, limit?: number) => (await getActiveApi()).getPlaylists(start, limit),
    [getActiveApi],
  );
  const getPlaylistTracks = useCallback(
    async (playlistId: string) => (await getActiveApi()).getPlaylistTracks(playlistId),
    [getActiveApi],
  );
  const getFavorites = useCallback(
    async (itemId?: string) => (await getActiveApi()).getFavorites(itemId),
    [getActiveApi],
  );
  const getMusicFolder = useCallback(
    async (folderId?: string) => (await getActiveApi()).getMusicFolder(folderId),
    [getActiveApi],
  );
  const searchLibrary = useCallback(
    async (term: string, limit?: number) => (await getActiveApi()).search(term, limit),
    [getActiveApi],
  );

  const addFavorite = useCallback(
    async (input: ToggleFavoriteInput) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.addFavorite(input.url, input.title, {
          type: input.type,
          icon: input.icon,
        });
        pushLog('success', 'PRESET', `Added "${input.title}" to Favorites`, { toast: true });
        await refreshFavorites();
      } catch (err) {
        pushLog('error', 'PRESET', `Add favorite failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshFavorites],
  );

  const deleteFavorite = useCallback(
    async (itemId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.deleteFavorite(itemId);
        pushLog('info', 'PRESET', 'Removed item from Favorites', { toast: true });
        await refreshFavorites();
      } catch (err) {
        pushLog('error', 'PRESET', `Remove favorite failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshFavorites],
  );

  const toggleFavorite = useCallback(
    async (input: ToggleFavoriteInput): Promise<boolean> => {
      const cleanUrl = input.url.trim();
      if (!cleanUrl) return false;
      const existingId = favoriteIdByUrlRef.current.get(cleanUrl);
      if (existingId) {
        await deleteFavorite(existingId);
        return false;
      }
      await addFavorite(input);
      return true;
    },
    [addFavorite, deleteFavorite],
  );

  const queueAlbum = useCallback(
    async (albumId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueAlbum(target, albumId, cmd);
        pushLog(
          'success',
          'LIBRARY',
          cmd === 'load'
            ? 'Album cued on deck'
            : cmd === 'insert'
              ? 'Album queued next'
              : 'Album added to queue',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Album cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playAlbumFromTrack = useCallback(
    async (albumId: string, trackIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playAlbumFromTrack(target, albumId, trackIndex);
        pushLog('success', 'LIBRARY', `Cued album at track #${trackIndex + 1}`, {
          toast: true,
        });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Album track cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueArtist = useCallback(
    async (artistId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueArtist(target, artistId, cmd);
        pushLog('success', 'LIBRARY', 'Artist catalog queued', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Artist cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueGenre = useCallback(
    async (genreId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueGenre(target, genreId, cmd);
        pushLog('success', 'LIBRARY', 'Genre tracks queued', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Genre cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueTrack = useCallback(
    async (trackId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueTrack(target, trackId, cmd);
        pushLog(
          'success',
          'LIBRARY',
          cmd === 'load'
            ? 'Track cued on deck'
            : cmd === 'insert'
              ? 'Track queued next'
              : 'Track added to queue',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Track cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queuePlaylist = useCallback(
    async (playlistId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queuePlaylist(target, playlistId, cmd);
        pushLog('success', 'LIBRARY', 'Playlist loaded to deck', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Playlist load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playPlaylistFromTrack = useCallback(
    async (playlistId: string, trackIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playPlaylistFromTrack(target, playlistId, trackIndex);
        pushLog('success', 'LIBRARY', `Cued playlist at track #${trackIndex + 1}`, {
          toast: true,
        });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Playlist track cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playFavorite = useCallback(
    async (favoriteId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playFavorite(target, favoriteId, cmd);
        pushLog('success', 'PRESET', 'Favorite cued on deck', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'PRESET', `Favorite cue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playFolderItem = useCallback(
    async (item: MusicFolderItem, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playFolderItem(target, item, cmd);
        pushLog('success', 'LIBRARY', `Cued "${item.name}"`, { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'LIBRARY', `Folder playback failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const getAppsAndRadios = useCallback(
    async (playerId?: string) =>
      (await getActiveApi()).getAppsAndRadios(playerId ?? activePlayerIdRef.current ?? ''),
    [getActiveApi],
  );

  const browseXmlBrowser = useCallback(
    async (cmd: string, options?: XmlBrowserBrowseOptions) =>
      (await getActiveApi()).browseXmlBrowser(cmd, {
        ...options,
        playerId: options?.playerId ?? activePlayerIdRef.current ?? '',
      }),
    [getActiveApi],
  );

  const executeXmlBrowserAction = useCallback(
    async (
      item: XmlBrowserItem,
      action: XmlBrowserActionKind,
      searchTerm?: string,
      playerId?: string,
    ): Promise<XmlBrowserPage | void> => {
      try {
        // P0 0-player guard: playback actions MUST require an active player (never send '' with false green toast)
        const target =
          action !== 'go'
            ? resolveTargetPlayerId(playerId)
            : (playerId ?? activePlayerIdRef.current ?? '');
        const activeApi = await getActiveApi();
        const maybePage = await activeApi.executeXmlBrowserAction(
          target,
          item,
          action,
          searchTerm,
        );
        if (action !== 'go') {
          pushLog('success', 'TUNER', `${action.toUpperCase()}: ${item.name}`, { toast: true });
          await refreshAfterMutation(target || undefined);
        }
        return maybePage;
      } catch (err) {
        pushLog('error', 'TUNER', `Tuner action failed: ${formatError(err)}`);
        throw err;
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  // --------------------------------------------------------------------------
  // Service Bay Utilities: Rescan & Persistent Live CLI Console
  // --------------------------------------------------------------------------

  const triggerRescan = useCallback(
    async (mode: 'rescan' | 'wipecache' = 'rescan') => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.triggerRescan(mode);
        isScanningRef.current = true;
        // Reschedule server poll timer immediately to fast 2.5s scanning cadence
        rescheduleServerPollRef.current();
        pushLog(
          'warn',
          'SERVICE',
          mode === 'wipecache'
            ? 'Full library wipe & rebuild initiated'
            : 'Incremental library rescan initiated',
          { toast: true },
        );
        setTimeout(() => {
          void fetchServerAndPlayers(undefined, { skipActiveStatus: true }).catch(() => {});
        }, 400);
      } catch (err) {
        pushLog('error', 'SERVICE', `Rescan failed: ${formatError(err)}`);
      }
    },
    [fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const abortRescan = useCallback(async () => {
    try {
      const activeApi = await getActiveApi();
      await activeApi.abortRescan();
      pushLog('info', 'SERVICE', 'Library rescan aborted', { toast: true });
      await fetchServerAndPlayers(undefined, { skipActiveStatus: true });
    } catch (err) {
      pushLog('error', 'SERVICE', `Abort rescan failed: ${formatError(err)}`);
    }
  }, [fetchServerAndPlayers, getActiveApi, pushLog]);

  const executeCli = useCallback(
    async (rawInput: string): Promise<CliHistoryEntry> => {
      const startedAt = Date.now();
      const id = `cli-${startedAt}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        const activeApi = await getActiveApi();
        const res = await activeApi.executeRawCli(rawInput, {
          activePlayerId: activePlayerIdRef.current,
          knownPlayerIds: playersRef.current.map((p) => p.id),
        });
        if (res.warning) {
          pushLog('warn', 'CLI', res.warning, { toast: true });
        }
        const entry: CliHistoryEntry = {
          id,
          timestamp: Date.now(),
          rawInput,
          playerId: res.playerId,
          command: res.command,
          ok: true,
          result: res.result,
          durationMs: res.durationMs,
        };
        setCliHistory((prev) => {
          const next = [...prev.slice(-(MAX_CLI_HISTORY - 1)), entry];
          savePersistedCliHistory(next);
          return next;
        });
        const verb = String(res.command[0] ?? '').toLowerCase();
        const needsServerRefresh = SERVER_REFRESH_CLI_VERBS.has(verb);
        if (verb === 'rescan' || verb === 'wipecache') {
          isScanningRef.current = true;
          rescheduleServerPollRef.current();
        }
        void refreshAfterMutation(res.playerId || undefined, needsServerRefresh);
        return entry;
      } catch (err) {
        const entry: CliHistoryEntry = {
          id,
          timestamp: Date.now(),
          rawInput,
          playerId: activePlayerIdRef.current ?? '',
          command: [],
          ok: false,
          error: formatError(err),
          durationMs: Math.max(0, Date.now() - startedAt),
        };
        setCliHistory((prev) => {
          const next = [...prev.slice(-(MAX_CLI_HISTORY - 1)), entry];
          savePersistedCliHistory(next);
          return next;
        });
        return entry;
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const clearCliHistory = useCallback(() => {
    setCliHistory([]);
    savePersistedCliHistory([]);
  }, []);

  // --------------------------------------------------------------------------
  // Context Value Memo (ZERO 4 Hz elapsedTime dependency!)
  // --------------------------------------------------------------------------

  const value = useMemo<LmsContextValue>(
    () => ({
      connectionStatus,
      connectionError,
      isDemoMode,
      reconnectAttempt,
      nextRetryAt,
      serverStatus,
      rescanProgress,
      enableDemoMode,
      disableDemoMode,
      retryConnection,
      refreshNow,

      players,
      syncGroups,
      activePlayerId: activePlayer?.id ?? activePlayerId,
      activePlayer,
      activeGroup,
      selectPlayer,
      syncRoomToLeader,
      unsyncRoom,
      toggleRoomSync,
      switchGroupLeader,
      groupAllRooms,
      ungroupAllRooms,
      setGroupMasterVolume,
      setGroupMute,
      saveRoomPreset,
      applyRoomPreset,
      deleteRoomPreset,
      renamePlayer,

      status,
      playbackControl,
      seek,
      setVolume,
      adjustVolume,
      setMute,
      setPower,
      setShuffle,
      cycleShuffle,
      setRepeat,
      cycleRepeat,
      setSleepTimer,
      getPlayerAudioPrefs,
      setPlayerAudioPrefs,

      jumpToQueueIndex,
      moveQueueItem,
      removeQueueIndex,
      clearQueue,
      saveQueueAsPlaylist,
      loadQueueSlice,

      getAlbums,
      getAlbumTracks,
      getArtists,
      getGenres,
      getPlaylists,
      getPlaylistTracks,
      getFavorites,
      favoriteUrls,
      addFavorite,
      deleteFavorite,
      toggleFavorite,
      refreshFavorites,
      getMusicFolder,
      searchLibrary,
      queueAlbum,
      playAlbumFromTrack,
      queueArtist,
      queueGenre,
      queueTrack,
      queuePlaylist,
      playPlaylistFromTrack,
      playFavorite,
      playFolderItem,
      getAppsAndRadios,
      browseXmlBrowser,
      executeXmlBrowserAction,

      triggerRescan,
      abortRescan,
      cliHistory,
      executeCli,
      clearCliHistory,

      preferences,
      updatePreferences,
      warmupActive,
      setWarmupActive,
      screensaverActive,
      engageScreensaver,
      dismissScreensaver,
      toasts,
      statusLogs,
      pushLog,
      dismissToast,
      clearStatusLogs,
    }),
    [
      connectionStatus,
      connectionError,
      isDemoMode,
      reconnectAttempt,
      nextRetryAt,
      serverStatus,
      rescanProgress,
      enableDemoMode,
      disableDemoMode,
      retryConnection,
      refreshNow,
      players,
      syncGroups,
      activePlayer,
      activePlayerId,
      activeGroup,
      selectPlayer,
      syncRoomToLeader,
      unsyncRoom,
      toggleRoomSync,
      switchGroupLeader,
      groupAllRooms,
      ungroupAllRooms,
      setGroupMasterVolume,
      setGroupMute,
      saveRoomPreset,
      applyRoomPreset,
      deleteRoomPreset,
      renamePlayer,
      status,
      playbackControl,
      seek,
      setVolume,
      adjustVolume,
      setMute,
      setPower,
      setShuffle,
      cycleShuffle,
      setRepeat,
      cycleRepeat,
      setSleepTimer,
      getPlayerAudioPrefs,
      setPlayerAudioPrefs,
      jumpToQueueIndex,
      moveQueueItem,
      removeQueueIndex,
      clearQueue,
      saveQueueAsPlaylist,
      loadQueueSlice,
      getAlbums,
      getAlbumTracks,
      getArtists,
      getGenres,
      getPlaylists,
      getPlaylistTracks,
      getFavorites,
      favoriteUrls,
      addFavorite,
      deleteFavorite,
      toggleFavorite,
      refreshFavorites,
      getMusicFolder,
      searchLibrary,
      queueAlbum,
      playAlbumFromTrack,
      queueArtist,
      queueGenre,
      queueTrack,
      queuePlaylist,
      playPlaylistFromTrack,
      playFavorite,
      playFolderItem,
      getAppsAndRadios,
      browseXmlBrowser,
      executeXmlBrowserAction,
      triggerRescan,
      abortRescan,
      cliHistory,
      executeCli,
      clearCliHistory,
      preferences,
      updatePreferences,
      warmupActive,
      setWarmupActive,
      screensaverActive,
      engageScreensaver,
      dismissScreensaver,
      toasts,
      statusLogs,
      pushLog,
      dismissToast,
      clearStatusLogs,
    ],
  );

  return (
    <LmsContext.Provider value={value}>
      <PlaybackClockProvider elapsedTime={elapsedTime} getElapsedTime={getElapsedTime}>
        {children}
      </PlaybackClockProvider>
    </LmsContext.Provider>
  );
};

export function useLms(): LmsContextValue {
  const ctx = useContext(LmsContext);
  if (!ctx) {
    throw new Error('useLms() must be used inside <LmsProvider>');
  }
  return ctx;
}
