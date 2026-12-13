import type {
  ChassisFinish,
  DeckMechanism,
  HiFiPreferences,
  LampColor,
  RoomPreset,
  VuSensitivity,
} from '../lms/types';

export const PREFERENCES_STORAGE_KEY = 'lms-hifi-skin.preferences.v1';

export const DEFAULT_PREFERENCES: HiFiPreferences = {
  finish: 'silverface',
  lampColor: 'blue',
  woodCabinet: true,
  deckMechanism: 'vinyl',
  motionEffects: true,
  warmupSequence: true,
  relayAcoustics: false,
  vuSensitivity: 'auto',
  screensaverEnabled: true,
  screensaverTimeoutSec: 60,
  roomPresets: [],
  lastPlayerId: null,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage disabled (e.g. private browsing / sandbox)
  }
  return null;
}

function isChassisFinish(value: unknown): value is ChassisFinish {
  return value === 'silverface' || value === 'blackglass';
}

function isLampColor(value: unknown): value is LampColor {
  return value === 'blue' || value === 'amber';
}

function isDeckMechanism(value: unknown): value is DeckMechanism {
  return value === 'vinyl' || value === 'reel';
}

function isVuSensitivity(value: unknown): value is VuSensitivity {
  return value === 'auto' || value === 'x1' || value === 'x01';
}

function sanitizeRoomPreset(raw: unknown): RoomPreset | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const leaderId = typeof obj.leaderId === 'string' ? obj.leaderId.trim() : '';
  const memberIds = Array.isArray(obj.memberIds)
    ? obj.memberIds.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      )
    : [];

  if (!id || !name || !leaderId || memberIds.length === 0) return null;

  let memberVolumes: Record<string, number> | undefined;
  if (
    typeof obj.memberVolumes === 'object' &&
    obj.memberVolumes !== null &&
    !Array.isArray(obj.memberVolumes)
  ) {
    const cleanVols: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj.memberVolumes as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        cleanVols[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
    if (Object.keys(cleanVols).length > 0) {
      memberVolumes = cleanVols;
    }
  }

  return {
    id,
    name,
    leaderId,
    memberIds,
    ...(memberVolumes ? { memberVolumes } : {}),
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now(),
  };
}

export function normalizePreferences(raw: unknown): HiFiPreferences {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_PREFERENCES, roomPresets: [] };
  }
  const obj = raw as Record<string, unknown>;
  const timeoutRaw =
    typeof obj.screensaverTimeoutSec === 'number' && Number.isFinite(obj.screensaverTimeoutSec)
      ? Math.round(obj.screensaverTimeoutSec)
      : DEFAULT_PREFERENCES.screensaverTimeoutSec;
  const screensaverTimeoutSec = Math.max(10, Math.min(3600, timeoutRaw));

  const roomPresets = Array.isArray(obj.roomPresets)
    ? obj.roomPresets.map(sanitizeRoomPreset).filter((p): p is RoomPreset => p !== null)
    : [];

  return {
    finish: isChassisFinish(obj.finish) ? obj.finish : DEFAULT_PREFERENCES.finish,
    lampColor: isLampColor(obj.lampColor) ? obj.lampColor : DEFAULT_PREFERENCES.lampColor,
    woodCabinet:
      typeof obj.woodCabinet === 'boolean' ? obj.woodCabinet : DEFAULT_PREFERENCES.woodCabinet,
    deckMechanism: isDeckMechanism(obj.deckMechanism)
      ? obj.deckMechanism
      : DEFAULT_PREFERENCES.deckMechanism,
    motionEffects:
      typeof obj.motionEffects === 'boolean'
        ? obj.motionEffects
        : DEFAULT_PREFERENCES.motionEffects,
    warmupSequence:
      typeof obj.warmupSequence === 'boolean'
        ? obj.warmupSequence
        : DEFAULT_PREFERENCES.warmupSequence,
    relayAcoustics:
      typeof obj.relayAcoustics === 'boolean'
        ? obj.relayAcoustics
        : DEFAULT_PREFERENCES.relayAcoustics,
    vuSensitivity: isVuSensitivity(obj.vuSensitivity)
      ? obj.vuSensitivity
      : DEFAULT_PREFERENCES.vuSensitivity,
    screensaverEnabled:
      typeof obj.screensaverEnabled === 'boolean'
        ? obj.screensaverEnabled
        : DEFAULT_PREFERENCES.screensaverEnabled,
    screensaverTimeoutSec,
    roomPresets,
    lastPlayerId:
      typeof obj.lastPlayerId === 'string' && obj.lastPlayerId.trim().length > 0
        ? obj.lastPlayerId.trim()
        : null,
  };
}

export function loadPreferences(storage?: StorageLike | null): HiFiPreferences {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) {
    return { ...DEFAULT_PREFERENCES, roomPresets: [] };
  }
  try {
    const raw = store.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_PREFERENCES, roomPresets: [] };
    }
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES, roomPresets: [] };
  }
}

export function savePreferences(
  prefs: HiFiPreferences,
  storage?: StorageLike | null,
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or security errors
  }
}

export function updatePreferences(
  current: HiFiPreferences,
  patch: Partial<HiFiPreferences>,
  storage?: StorageLike | null,
): HiFiPreferences {
  const next = normalizePreferences({
    ...current,
    ...patch,
  });
  savePreferences(next, storage);
  return next;
}
