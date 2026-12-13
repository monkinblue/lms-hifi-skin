import React, { useEffect, useState } from 'react';
import { Compass, ExternalLink } from 'lucide-react';
import { useLms } from '@/state';

export interface SiblingSkinDefinition {
  id: string;
  path: string;
  name: string;
  subtitle: string;
  isCurrent?: boolean;
}

export const KNOWN_LMS_SKINS: ReadonlyArray<SiblingSkinDefinition> = [
  {
    id: 'hifi',
    path: '/hifi/',
    name: 'Silverface SF-79',
    subtitle: '1970s Hi-Fi Receiver & Dual VU',
    isCurrent: true,
  },
  {
    id: 'muthur',
    path: '/muthur/',
    name: 'MU-TH-UR 6000',
    subtitle: 'Retro CRT Mainframe Console',
  },
  {
    id: 'lcars',
    path: '/lcars/',
    name: 'LCARS Deck',
    subtitle: 'Starfleet Library Computer UI',
  },
  {
    id: 'apollo',
    path: '/apollo/',
    name: 'Apollo DSKY',
    subtitle: 'Mission Control Telemetry Skin',
  },
  {
    id: 'material',
    path: '/material/',
    name: 'Material Skin',
    subtitle: 'Modern Responsive LMS Web UI',
  },
];

// Session-level cached HEAD probe results so reopening Settings never re-probes the network
let cachedAvailability: Record<string, boolean> | null = null;
let inflightProbe: Promise<Record<string, boolean>> | null = null;

async function probeSingleSkin(path: string, timeoutMs = 1500): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method: 'HEAD',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    return res.ok || res.status === 405;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function probeInstalledSkins(): Promise<Record<string, boolean>> {
  if (cachedAvailability) return cachedAvailability;
  if (!inflightProbe) {
    inflightProbe = Promise.all(
      KNOWN_LMS_SKINS.map(async (skin) => {
        if (skin.isCurrent) return [skin.id, true] as const;
        const ok = await probeSingleSkin(skin.path);
        return [skin.id, ok] as const;
      }),
    ).then((entries) => {
      const result: Record<string, boolean> = Object.fromEntries(entries);
      cachedAvailability = result;
      inflightProbe = null;
      return result;
    });
  }
  return inflightProbe;
}

export function buildSkinSwitchHref(
  skinPath: string,
  activePlayerId: string | null,
  isDemoMode: boolean,
): string {
  if (!activePlayerId || isDemoMode) {
    return skinPath;
  }
  return `${skinPath}?player=${encodeURIComponent(activePlayerId)}`;
}

export const SkinSwitcher: React.FC = () => {
  const { activePlayerId, isDemoMode } = useLms();
  const [availability, setAvailability] = useState<Record<string, boolean> | null>(
    () => cachedAvailability,
  );
  const [probing, setProbing] = useState<boolean>(false);

  useEffect(() => {
    if (cachedAvailability) {
      setAvailability(cachedAvailability);
      return;
    }
    let cancelled = false;
    setProbing(true);
    void probeInstalledSkins().then((result) => {
      if (!cancelled) {
        setAvailability(result);
        setProbing(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleSkins = KNOWN_LMS_SKINS.filter(
    (skin) => skin.isCurrent || Boolean(availability?.[skin.id]),
  );

  return (
    <section className="hifi-panel-recessed rounded-md p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[var(--hifi-text-muted)]" aria-hidden="true" />
          <h2 className="hifi-engraved text-xs font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
            Installed LMS Skins
          </h2>
        </div>
        <span className="hifi-mono text-[10px] text-[var(--hifi-text-muted)]">
          {probing
            ? 'PROBING...'
            : `${visibleSkins.length} DETECTED${activePlayerId && !isDemoMode ? ' · KEEPS ZONE' : ''}`}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visibleSkins.map((skin) => {
          if (skin.isCurrent) {
            return (
              <div
                key={skin.id}
                aria-current="page"
                className="hifi-btn hifi-btn-latch is-active min-h-[3rem] cursor-default justify-between gap-2 px-3 py-2 text-left whitespace-normal"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                    {skin.name}
                  </span>
                  <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                    {skin.subtitle}
                  </span>
                </span>
                <span className="hifi-mono shrink-0 text-[10px]">ACTIVE</span>
              </div>
            );
          }

          const href = buildSkinSwitchHref(skin.path, activePlayerId, isDemoMode);
          return (
            <a
              key={skin.id}
              href={href}
              className="hifi-btn min-h-[3rem] justify-between gap-2 px-3 py-2 text-left whitespace-normal no-underline"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="hifi-engraved text-xs font-bold tracking-wider uppercase">
                  {skin.name}
                </span>
                <span className="font-sans text-[11px] leading-snug font-normal tracking-normal normal-case opacity-85">
                  {skin.subtitle}
                </span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            </a>
          );
        })}
      </div>

      {!probing && visibleSkins.length === 1 && (
        <p className="mt-2 text-[11px] text-[var(--hifi-text-muted)]">
          No sibling skins detected at /muthur/, /lcars/, /apollo/, or /material/ on this origin.
        </p>
      )}
    </section>
  );
};
