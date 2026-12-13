// ============================================================================
// Silverface Hi-Fi // Lightweight Startup Query Param & Demo Constants
// Kept separate from demoMock.ts so DemoLmsApi can be dynamically code-split.
// ============================================================================

export const DEMO_INITIAL_PLAYER_ID = '02:19:74:00:00:01';

/**
 * Checks whether `?demo=1`, `?demo=true`, or `?demo=yes` is explicitly present.
 * Default skin behavior is ALWAYS live same-origin `/jsonrpc.js` unless explicitly opted in.
 */
export function isDemoQueryParamEnabled(search?: string): boolean {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!query) return false;
  try {
    const params = new URLSearchParams(query);
    const val = params.get('demo')?.trim().toLowerCase();
    return val === '1' || val === 'true' || val === 'yes';
  } catch {
    return false;
  }
}

/**
 * Reads an optional `?player=<id>` query parameter on initial load
 * (used by the cross-skin quick-switcher to preserve the active zone across skins).
 */
export function getInitialPlayerQueryParam(search?: string): string | null {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!query) return null;
  try {
    const params = new URLSearchParams(query);
    const raw = params.get('player')?.trim();
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}
