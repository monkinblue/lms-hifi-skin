import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Crown,
  Link2,
  Power,
  Save,
  Speaker,
  Trash2,
  Unlink2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Player, SyncGroup } from '@/lms/types';
import { useCoalescedVolumeCommit, useLms } from '@/state';

interface ZoneVolumeFaderProps {
  zone: Player;
  onSetVolume: (vol: number, id: string) => Promise<void>;
  onSetMute: (muted: boolean | 'toggle', id: string) => Promise<void>;
  compact?: boolean;
}

/**
 * Per-zone fader with 85ms trailing-edge coalesced throttle + global pointerup flush
 * so dragging a zone slider never floods LMS with 200+ POST requests.
 */
const ZoneVolumeFader: React.FC<ZoneVolumeFaderProps> = ({
  zone,
  onSetVolume,
  onSetMute,
  compact = false,
}) => {
  const [draggingVol, setDraggingVol] = useState<number | null>(null);
  const throttle = useCoalescedVolumeCommit<number>((vol) => onSetVolume(vol, zone.id));

  const release = useCallback(() => {
    throttle.flush();
    setDraggingVol(null);
  }, [throttle]);

  useEffect(() => {
    if (draggingVol === null || typeof window === 'undefined') return;
    const onWinRelease = () => release();
    window.addEventListener('pointerup', onWinRelease);
    window.addEventListener('pointercancel', onWinRelease);
    return () => {
      window.removeEventListener('pointerup', onWinRelease);
      window.removeEventListener('pointercancel', onWinRelease);
    };
  }, [draggingVol, release]);

  const effectiveVol = draggingVol ?? zone.volume;
  const volDisplay = zone.muted && draggingVol === null ? 0 : effectiveVol;

  return (
    <div
      className={
        compact
          ? 'flex min-w-[11rem] flex-1 items-center gap-2 sm:max-w-[13.5rem] sm:flex-initial'
          : 'hifi-panel-recessed flex items-center gap-2 rounded p-2.5'
      }
    >
      <button
        type="button"
        onClick={() => void onSetMute('toggle', zone.id)}
        aria-pressed={zone.muted}
        aria-label={zone.muted ? `Unmute ${zone.name}` : `Mute ${zone.name}`}
        className={
          zone.muted
            ? 'hifi-btn hifi-btn-danger min-h-[2.1rem] min-w-[2.1rem] px-1.5'
            : 'hifi-btn min-h-[2.1rem] min-w-[2.1rem] px-1.5'
        }
      >
        {zone.muted ? (
          <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={volDisplay}
        aria-label={`${zone.name} volume`}
        aria-valuetext={
          zone.muted && draggingVol === null ? 'Muted' : `${effectiveVol} percent`
        }
        onChange={(e) => {
          const next = Math.max(0, Math.min(100, Math.round(Number(e.target.value))));
          setDraggingVol(next);
          throttle.schedule(next);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onBlur={release}
        className={compact ? 'hifi-fader w-full' : 'hifi-fader flex-1'}
        style={{ '--slider-progress': `${volDisplay}%` } as React.CSSProperties}
      />
      <span
        className={`hifi-mono shrink-0 text-right font-semibold text-[var(--hifi-text)] ${
          compact ? 'w-9 text-[11px]' : 'w-10 text-xs'
        }`}
      >
        {zone.muted && draggingVol === null ? 'MUTE' : `${effectiveVol}%`}
      </span>
    </div>
  );
};

interface SyncGroupCardProps {
  group: SyncGroup;
  activePlayerId: string | null;
  onSelectPlayer: (id: string) => void;
  onSetPower: (power: boolean, id: string) => Promise<void>;
  onSetVolume: (vol: number, id: string) => Promise<void>;
  onSetMute: (muted: boolean | 'toggle', id: string) => Promise<void>;
  onSwitchLeader: (memberIds: string[], newLeaderId: string) => Promise<void>;
  onUnlinkMember: (leaderId: string, memberId: string, isLeader: boolean) => Promise<void>;
  onSetGroupMasterVolume: (
    baseVolumes: Record<string, number>,
    targetMasterVolume: number,
  ) => Promise<void>;
  onSetGroupMute: (memberIds: string[], muted: boolean) => Promise<void>;
}

const SyncGroupCard: React.FC<SyncGroupCardProps> = ({
  group,
  activePlayerId,
  onSelectPlayer,
  onSetPower,
  onSetVolume,
  onSetMute,
  onSwitchLeader,
  onUnlinkMember,
  onSetGroupMasterVolume,
  onSetGroupMute,
}) => {
  const baseVolumesRef = useRef<Record<string, number> | null>(null);
  const [draggingMaster, setDraggingMaster] = useState<number | null>(null);

  const masterThrottle = useCoalescedVolumeCommit<{
    baseVolumes: Record<string, number>;
    target: number;
  }>(({ baseVolumes, target }) => onSetGroupMasterVolume(baseVolumes, target));

  const memberIds = useMemo(() => group.members.map((m) => m.id), [group.members]);
  const memberSig = group.members.map((m) => `${m.id}:${m.muted ? 1 : 0}`).join('|');

  useEffect(() => {
    baseVolumesRef.current = null;
    setDraggingMaster(null);
    masterThrottle.cancel();
  }, [memberSig, masterThrottle.cancel]);

  const captureSnapshot = useCallback(() => {
    if (!baseVolumesRef.current) {
      // Exclude muted members if at least one member is unmuted so nudging UP never slashes or unmutes them
      const unmuted = group.members.filter((m) => !m.muted);
      const pool = unmuted.length > 0 ? unmuted : group.members;
      const snap: Record<string, number> = {};
      for (const m of pool) {
        snap[m.id] = m.volume;
      }
      baseVolumesRef.current = snap;
    }
  }, [group.members]);

  const handleMasterChange = (val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    captureSnapshot();
    setDraggingMaster(clamped);
    if (baseVolumesRef.current) {
      masterThrottle.schedule({ baseVolumes: baseVolumesRef.current, target: clamped });
    }
  };

  const releaseMaster = useCallback(() => {
    masterThrottle.flush();
    baseVolumesRef.current = null;
    setDraggingMaster(null);
  }, [masterThrottle]);

  // Global window pointerup/pointercancel so dragging off the fader always commits & resets
  useEffect(() => {
    if (draggingMaster === null || typeof window === 'undefined') return;
    const onWinRelease = () => releaseMaster();
    window.addEventListener('pointerup', onWinRelease);
    window.addEventListener('pointercancel', onWinRelease);
    return () => {
      window.removeEventListener('pointerup', onWinRelease);
      window.removeEventListener('pointercancel', onWinRelease);
    };
  }, [draggingMaster, releaseMaster]);

  const displayMaster = group.allMuted && draggingMaster === null ? 0 : (draggingMaster ?? group.averageVolume);

  return (
    <article className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
      {/* Group Header & Proportional Master Fader */}
      <div className="flex flex-col gap-3 border-b border-[var(--hifi-border)] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
            <h3 className="hifi-engraved text-sm font-bold tracking-[0.12em] text-[var(--hifi-text)] uppercase">
              SYNC GROUP · {group.leader.name}
            </h3>
            <span className="hifi-badge hifi-badge-lamp hifi-mono px-1.5 py-0.5 text-[10px]">
              {group.members.length} ZONES
            </span>
            {group.isPlaying && (
              <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px] text-[var(--hifi-ok-text)]">
                PLAYING
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--hifi-text-muted)]">
            Proportional master attenuator preserves each unmuted zone&apos;s relative gain trim.
          </p>
        </div>

        {/* Group Master Fader & Group Mute */}
        <div className="flex w-full items-center gap-2 sm:w-72">
          <button
            type="button"
            onClick={() => void onSetGroupMute(memberIds, !group.allMuted)}
            aria-pressed={group.allMuted}
            aria-label={group.allMuted ? 'Unmute sync group' : 'Mute sync group'}
            className={
              group.allMuted
                ? 'hifi-btn hifi-btn-danger min-h-[2.2rem] min-w-[2.2rem] px-2'
                : 'hifi-btn min-h-[2.2rem] min-w-[2.2rem] px-2'
            }
          >
            {group.allMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between text-[10px]">
              <label
                htmlFor={`group-master-${group.id}`}
                className="hifi-engraved font-bold tracking-wider text-[var(--hifi-text-muted)] uppercase"
              >
                MASTER GAIN
              </label>
              <span className="hifi-mono font-semibold text-[var(--hifi-text)]">
                {group.allMuted && draggingMaster === null
                  ? 'MUTE'
                  : `${draggingMaster ?? group.averageVolume}%`}
              </span>
            </div>
            <input
              id={`group-master-${group.id}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={displayMaster}
              aria-label={`Master proportional gain for ${group.leader.name} group`}
              aria-valuetext={
                group.allMuted && draggingMaster === null
                  ? 'Group muted'
                  : `${draggingMaster ?? group.averageVolume} percent`
              }
              onPointerDown={captureSnapshot}
              onFocus={captureSnapshot}
              onChange={(e) => handleMasterChange(Number(e.target.value))}
              onPointerUp={releaseMaster}
              onPointerCancel={releaseMaster}
              onBlur={releaseMaster}
              className="hifi-fader-lamp w-full"
              style={{ '--slider-progress': `${displayMaster}%` } as React.CSSProperties}
            />
          </div>
        </div>
      </div>

      {/* Sync Group Members */}
      <ul className="flex flex-col gap-2">
        {group.members.map((member) => {
          const isLeader = member.id.toLowerCase() === group.leader.id.toLowerCase();
          const isActive =
            activePlayerId !== null &&
            member.id.toLowerCase() === activePlayerId.toLowerCase();

          return (
            <li
              key={member.id}
              className="hifi-panel-recessed flex flex-col gap-2.5 rounded-md p-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void onSetPower(!member.power, member.id)}
                  aria-pressed={member.power}
                  aria-label={`${member.power ? 'Power off' : 'Power on'} ${member.name}`}
                  title={member.power ? 'Power On (Click for Standby)' : 'Standby (Click to Power On)'}
                  className={
                    member.power
                      ? 'hifi-btn hifi-btn-lamp min-h-[2.2rem] min-w-[2.2rem] shrink-0 px-2'
                      : 'hifi-btn min-h-[2.2rem] min-w-[2.2rem] shrink-0 px-2'
                  }
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(member.id)}
                      className="truncate text-left text-sm font-bold text-[var(--hifi-text)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {member.name}
                    </button>
                    {isLeader && (
                      <span className="hifi-badge hifi-badge-lamp flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold uppercase">
                        <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                        MASTER
                      </span>
                    )}
                    {isActive && (
                      <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[9px] uppercase">
                        SELECTED
                      </span>
                    )}
                  </div>
                  <div className="hifi-mono mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--hifi-text-muted)]">
                    <span>{member.modelName || member.model}</span>
                    {member.ip && <span>· {member.ip}</span>}
                    <span>· {member.connected ? member.mode.toUpperCase() : 'OFFLINE'}</span>
                  </div>
                </div>
              </div>

              {/* Member Volume Fader + Actions */}
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                <ZoneVolumeFader
                  zone={member}
                  onSetVolume={onSetVolume}
                  onSetMute={onSetMute}
                  compact
                />

                {!isLeader && (
                  <button
                    type="button"
                    onClick={() => void onSwitchLeader(memberIds, member.id)}
                    className="hifi-btn min-h-[2.1rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
                    title="Focus this zone as active lead without interrupting synced playback"
                  >
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    <span>Set Master</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void onUnlinkMember(group.leader.id, member.id, isLeader)}
                  className="hifi-btn min-h-[2.1rem] px-2.5 text-[10px] font-bold tracking-wider uppercase"
                  title="Unlink zone from sync group"
                >
                  <Unlink2 className="h-3 w-3" aria-hidden="true" />
                  <span>Unlink</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
};

export const ZoneMatrixView: React.FC = () => {
  const {
    players,
    syncGroups,
    activePlayerId,
    activePlayer,
    preferences,
    selectPlayer,
    setPower,
    setVolume,
    setMute,
    toggleRoomSync,
    unsyncRoom,
    switchGroupLeader,
    groupAllRooms,
    ungroupAllRooms,
    setGroupMasterVolume,
    setGroupMute,
    saveRoomPreset,
    applyRoomPreset,
    deleteRoomPreset,
  } = useLms();

  const connectedPlayers = useMemo(() => players.filter((p) => p.connected), [players]);
  const [wholeHomeLeaderId, setWholeHomeLeaderId] = useState<string>(
    () => activePlayerId ?? connectedPlayers[0]?.id ?? '',
  );
  const [linkTargets, setLinkTargets] = useState<Record<string, string>>({});
  const [presetName, setPresetName] = useState<string>('');
  const [includeVolumes, setIncludeVolumes] = useState<boolean>(true);

  useEffect(() => {
    if (
      !wholeHomeLeaderId ||
      !connectedPlayers.some((p) => p.id.toLowerCase() === wholeHomeLeaderId.toLowerCase())
    ) {
      setWholeHomeLeaderId(activePlayer?.id ?? connectedPlayers[0]?.id ?? '');
    }
  }, [activePlayer?.id, connectedPlayers, wholeHomeLeaderId]);

  const groupedSets = useMemo(() => syncGroups.filter((g) => g.isGroup), [syncGroups]);
  const standaloneZones = useMemo(
    () => syncGroups.filter((g) => !g.isGroup).map((g) => g.leader),
    [syncGroups],
  );

  const playerNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of players) {
      map.set(p.id.toLowerCase(), p.name);
    }
    return map;
  }, [players]);

  const handleUnlinkMember = async (
    leaderId: string,
    memberId: string,
    isLeader: boolean,
  ) => {
    if (isLeader) {
      await unsyncRoom(memberId);
    } else {
      await toggleRoomSync(leaderId, memberId);
    }
  };

  const resolveLinkTarget = (zone: Player): string => {
    const explicit = linkTargets[zone.id];
    if (
      explicit &&
      explicit.toLowerCase() !== zone.id.toLowerCase() &&
      connectedPlayers.some((p) => p.id.toLowerCase() === explicit.toLowerCase())
    ) {
      return explicit;
    }
    if (activePlayer && activePlayer.id.toLowerCase() !== zone.id.toLowerCase()) {
      return activePlayer.id;
    }
    return (
      connectedPlayers.find((p) => p.id.toLowerCase() !== zone.id.toLowerCase())?.id ?? ''
    );
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    const saved = saveRoomPreset(trimmed, activePlayer?.id, includeVolumes);
    if (saved) {
      setPresetName('');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      {/* Whole-Home Speaker Selector Command Bar */}
      <section
        aria-label="Whole-Home Zone Sync Controls"
        className="hifi-panel flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5"
      >
        <div>
          <div className="flex items-center gap-2">
            <Speaker className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
            <h1 className="hifi-engraved text-sm font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
              SPEAKER ZONE SELECTOR BANK
            </h1>
            <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[10px]">
              {connectedPlayers.length} ONLINE / {players.length} TOTAL
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--hifi-text-muted)]">
            Link zones without interrupting the master receiver&apos;s playback queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="whole-home-leader-select"
              className="hifi-engraved text-[11px] font-bold tracking-wider text-[var(--hifi-text-muted)] uppercase"
            >
              Master:
            </label>
            <select
              id="whole-home-leader-select"
              value={wholeHomeLeaderId}
              onChange={(e) => setWholeHomeLeaderId(e.target.value)}
              disabled={connectedPlayers.length < 2}
              className="hifi-input min-h-[2.2rem] max-w-[14rem] px-2.5 text-xs"
            >
              {connectedPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={connectedPlayers.length < 2}
            onClick={() => void groupAllRooms(wholeHomeLeaderId || undefined)}
            className="hifi-btn hifi-btn-lamp min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Link All Zones</span>
          </button>

          <button
            type="button"
            disabled={groupedSets.length === 0}
            onClick={() => void ungroupAllRooms()}
            className="hifi-btn min-h-[2.2rem] px-3 text-xs font-semibold tracking-wider uppercase"
          >
            <Unlink2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Separate All</span>
          </button>
        </div>
      </section>

      {players.length === 0 ? (
        <div className="hifi-panel rounded-md p-8 text-center text-sm text-[var(--hifi-text-muted)]">
          No LMS players detected. Connect to a live server or launch the Audiophile Demo Bench.
        </div>
      ) : (
        <>
          {/* Synced Multi-Room Groups */}
          {groupedSets.length > 0 && (
            <section aria-label="Linked Sync Groups" className="flex flex-col gap-3">
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.16em] text-[var(--hifi-text-muted)] uppercase">
                LINKED MULTI-ROOM GROUPS ({groupedSets.length})
              </h2>
              {groupedSets.map((group) => (
                <SyncGroupCard
                  key={group.id}
                  group={group}
                  activePlayerId={activePlayerId}
                  onSelectPlayer={selectPlayer}
                  onSetPower={setPower}
                  onSetVolume={setVolume}
                  onSetMute={setMute}
                  onSwitchLeader={switchGroupLeader}
                  onUnlinkMember={handleUnlinkMember}
                  onSetGroupMasterVolume={setGroupMasterVolume}
                  onSetGroupMute={setGroupMute}
                />
              ))}
            </section>
          )}

          {/* Standalone Zones */}
          {standaloneZones.length > 0 && (
            <section aria-label="Standalone Speaker Zones" className="flex flex-col gap-3">
              <h2 className="hifi-engraved text-xs font-bold tracking-[0.16em] text-[var(--hifi-text-muted)] uppercase">
                STANDALONE ZONES ({standaloneZones.length})
              </h2>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {standaloneZones.map((zone) => {
                  const isActive =
                    activePlayerId !== null &&
                    zone.id.toLowerCase() === activePlayerId.toLowerCase();
                  const targetLeaderId = resolveLinkTarget(zone);
                  const otherTargets = connectedPlayers.filter(
                    (p) => p.id.toLowerCase() !== zone.id.toLowerCase(),
                  );

                  return (
                    <article
                      key={zone.id}
                      className="hifi-panel flex flex-col justify-between gap-3 rounded-md p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void setPower(!zone.power, zone.id)}
                            aria-pressed={zone.power}
                            aria-label={`${zone.power ? 'Power off' : 'Power on'} ${zone.name}`}
                            className={
                              zone.power
                                ? 'hifi-btn hifi-btn-lamp min-h-[2.2rem] min-w-[2.2rem] shrink-0 px-2'
                                : 'hifi-btn min-h-[2.2rem] min-w-[2.2rem] shrink-0 px-2'
                            }
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => selectPlayer(zone.id)}
                                className="truncate text-left text-sm font-bold text-[var(--hifi-text)] hover:underline"
                              >
                                {zone.name}
                              </button>
                              {isActive && (
                                <span className="hifi-badge hifi-badge-lamp hifi-mono px-1.5 py-0.5 text-[9px] uppercase">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <p className="hifi-mono truncate text-[11px] text-[var(--hifi-text-muted)]">
                              {zone.modelName || zone.model}
                              {zone.ip ? ` · ${zone.ip}` : ''} ·{' '}
                              {zone.connected ? zone.mode.toUpperCase() : 'OFFLINE'}
                            </p>
                          </div>
                        </div>

                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => selectPlayer(zone.id)}
                            className="hifi-btn min-h-[2rem] shrink-0 px-2.5 text-[10px] font-bold tracking-wider uppercase"
                          >
                            Select
                          </button>
                        )}
                      </div>

                      {/* Standalone Volume Fader (85ms coalesced throttle) */}
                      <ZoneVolumeFader
                        zone={zone}
                        onSetVolume={setVolume}
                        onSetMute={setMute}
                      />

                      {/* Link Zone Control (Preserving Leader Queue) */}
                      {otherTargets.length > 0 && zone.connected && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <select
                            aria-label={`Choose master receiver to link ${zone.name} onto`}
                            value={targetLeaderId}
                            onChange={(e) =>
                              setLinkTargets((prev) => ({
                                ...prev,
                                [zone.id]: e.target.value,
                              }))
                            }
                            className="hifi-input min-h-[2.1rem] min-w-0 flex-1 px-2.5 text-xs"
                          >
                            {otherTargets.map((target) => (
                              <option key={target.id} value={target.id}>
                                Master: {target.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!targetLeaderId}
                            onClick={() => void toggleRoomSync(targetLeaderId, zone.id)}
                            className="hifi-btn hifi-btn-lamp min-h-[2.1rem] px-3 text-[11px] font-semibold tracking-wider uppercase"
                          >
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Link Zone</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Local Room Presets Bank */}
      <section
        aria-label="Speaker Zone Presets"
        className="hifi-panel flex flex-col gap-3 rounded-md p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[var(--hifi-lamp-text)]" aria-hidden="true" />
            <h2 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
              MEMORY ZONE PRESETS
            </h2>
          </div>
          <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
            STORED LOCALLY IN THIS BROWSER
          </span>
        </div>

        <form
          onSubmit={handleSavePreset}
          className="hifi-panel-recessed flex flex-wrap items-center gap-2.5 rounded-md p-3"
        >
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            aria-label="New zone preset name"
            placeholder="Preset name (e.g. Evening Vinyl Pair, Whole-Home Jazz)..."
            className="hifi-input min-h-[2.25rem] min-w-[14rem] flex-1 px-3 text-xs"
          />
          <label className="flex items-center gap-1.5 text-xs text-[var(--hifi-text)]">
            <input
              type="checkbox"
              checked={includeVolumes}
              onChange={(e) => setIncludeVolumes(e.target.checked)}
              className="h-4 w-4"
            />
            <span>Capture gain levels</span>
          </label>
          <button
            type="submit"
            disabled={!activePlayer || presetName.trim().length === 0}
            className="hifi-btn hifi-btn-primary min-h-[2.25rem] px-3.5 text-xs font-semibold tracking-wider uppercase"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Active Group</span>
          </button>
        </form>

        {preferences.roomPresets.length === 0 ? (
          <p className="text-xs text-[var(--hifi-text-muted)]">
            No saved zone presets yet. Arrange your active sync group above and store it for
            one-touch recall.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {preferences.roomPresets.map((preset) => {
              const leaderName =
                playerNameMap.get(preset.leaderId.toLowerCase()) ?? preset.leaderId;
              return (
                <li
                  key={preset.id}
                  className="hifi-panel-recessed flex flex-col justify-between gap-2 rounded-md p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[var(--hifi-text)]">
                      {preset.name}
                    </div>
                    <p className="hifi-mono mt-0.5 truncate text-[11px] text-[var(--hifi-text-muted)]">
                      MASTER: {leaderName} · {preset.memberIds.length} ZONE
                      {preset.memberIds.length === 1 ? '' : 'S'}
                      {preset.memberVolumes ? ' · GAIN SAVED' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void applyRoomPreset(preset.id)}
                      className="hifi-btn hifi-btn-lamp min-h-[2rem] flex-1 px-2.5 text-[11px] font-semibold uppercase"
                    >
                      Recall
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRoomPreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="hifi-btn hifi-btn-danger min-h-[2rem] min-w-[2.2rem] px-2"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
