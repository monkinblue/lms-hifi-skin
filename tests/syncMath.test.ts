import { describe, expect, it } from 'vitest';
import {
  buildSyncGroups,
  captureRoomPreset,
  computeProportionalGroupVolumes,
  getSyncedMemberIds,
  planGroupAll,
  planLeaderSwitch,
  planPresetSyncOperations,
  planToggleSyncMember,
  planUngroupAll,
} from '../src/lms/syncMath';
import type { Player, RoomPreset } from '../src/lms/types';

function makePlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    model: 'squeezelite',
    modelName: 'Squeezelite',
    ip: '192.168.1.40',
    connected: true,
    power: true,
    isPlaying: false,
    mode: 'stop',
    volume: 50,
    muted: false,
    syncMaster: null,
    syncSlaves: [],
    canPowerOff: true,
    ...overrides,
  };
}

describe('Multi-Room Speaker Zone Sync, Proportional Volume & Room Presets', () => {
  it('merges synced zones case-insensitively and picks the root playing leader', () => {
    const players: Player[] = [
      makePlayer({
        id: 'aa:bb:cc:00:00:01',
        name: 'Listening Room',
        isPlaying: true,
        mode: 'play',
        volume: 60,
        syncSlaves: ['AA:BB:CC:00:00:02', 'aa:bb:cc:00:00:03'],
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:02',
        name: 'Living Room',
        isPlaying: true,
        mode: 'play',
        volume: 40,
        syncMaster: 'aa:bb:cc:00:00:01',
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:03',
        name: 'Dining Room',
        isPlaying: true,
        mode: 'play',
        volume: 50,
        syncMaster: 'aa:bb:cc:00:00:01',
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:04',
        name: 'Study Nearfields',
        isPlaying: false,
        mode: 'stop',
        volume: 30,
      }),
    ];

    const groups = buildSyncGroups(players, 'aa:bb:cc:00:00:01');
    expect(groups).toHaveLength(2);

    const cluster = groups[0];
    expect(cluster.isGroup).toBe(true);
    expect(cluster.leader.id).toBe('aa:bb:cc:00:00:01');
    expect(cluster.members.map((m) => m.name)).toEqual([
      'Listening Room',
      'Dining Room',
      'Living Room',
    ]);
    expect(cluster.averageVolume).toBe(50);

    expect(groups[1].isGroup).toBe(false);
    expect(groups[1].leader.name).toBe('Study Nearfields');
  });

  it('plans toggle sync/unsync preserving leader playback and leader switching cleanly', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Listening Room',
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Living Room', syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Sunroom' }),
    ];

    const addPlan = planToggleSyncMember(players, 'p1', 'p3');
    expect(addPlan.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(addPlan.toUnsync).toEqual([]);

    const removePlan = planToggleSyncMember(players, 'p1', 'p2');
    expect(removePlan.toUnsync).toEqual(['p2']);
    expect(removePlan.toSync).toEqual([]);

    const switchPlan = planLeaderSwitch(players, ['p1', 'p2'], 'p2');
    // P0 non-disruptive leader switch: never unsyncs or interrupts already-synced peers!
    expect(switchPlan.effectiveLeaderId).toBe('p2');
    expect(switchPlan.toUnsync).toEqual([]);
    expect(switchPlan.toSync).toEqual([]);

    // Including an unsynced member syncs ONLY that member onto the new leader without unsyncing p1/p2
    const expandSwitchPlan = planLeaderSwitch(players, ['p1', 'p2', 'p3'], 'p2');
    expect(expandSwitchPlan.effectiveLeaderId).toBe('p2');
    expect(expandSwitchPlan.toUnsync).toEqual([]);
    expect(expandSwitchPlan.toSync).toEqual([{ leaderPlayerId: 'p2', joiningPlayerId: 'p3' }]);
  });

  it('plans Group All and Ungroup All operations cleanly', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Listening Room',
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Living Room', syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Study' }),
      makePlayer({ id: 'p4', name: 'Patio', connected: false }),
    ];

    const groupAll = planGroupAll(players, 'p1');
    expect(groupAll.effectiveLeaderId).toBe('p1');
    expect(groupAll.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(groupAll.missingIds).toEqual(['p4']);

    const ungroupAll = planUngroupAll(players);
    expect(ungroupAll.toUnsync).toEqual(['p2']);
  });

  it('scales group volumes proportionally while preserving relative room offsets', () => {
    const base = { listening: 60, living: 30 };

    expect(computeProportionalGroupVolumes(base, 22.5)).toEqual({
      listening: 30,
      living: 15,
    });

    expect(computeProportionalGroupVolumes(base, 0)).toEqual({ listening: 0, living: 0 });
    expect(computeProportionalGroupVolumes(base, 100)).toEqual({ listening: 100, living: 100 });

    const up = computeProportionalGroupVolumes(base, 72.5);
    expect(up.listening).toBeGreaterThan(60);
    expect(up.living).toBeGreaterThan(30);
    expect(up.listening).toBeGreaterThan(up.living);

    expect(computeProportionalGroupVolumes({ listening: 0, living: 0 }, 40)).toEqual({
      listening: 40,
      living: 40,
    });

    // P1 muted-member exclusion: muted room excluded so nudging master UP never slashes unmuted rooms or unmutes muted rooms
    const withMuted = computeProportionalGroupVolumes(
      { listening: 60, living: 40, mutedRoom: 10 },
      55,
      new Set(['mutedRoom']),
    );
    expect(withMuted).toEqual({
      listening: 64,
      living: 46,
    });
    expect('mutedRoom' in withMuted).toBe(false);
  });

  it('excludes muted members from buildSyncGroups averageVolume', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Listening Room',
        volume: 60,
        muted: false,
        syncSlaves: ['p2', 'p3'],
      }),
      makePlayer({
        id: 'p2',
        name: 'Living Room',
        volume: 40,
        muted: false,
        syncMaster: 'p1',
      }),
      makePlayer({
        id: 'p3',
        name: 'Dining Room',
        volume: 0,
        muted: true,
        syncMaster: 'p1',
      }),
    ];
    const groups = buildSyncGroups(players, 'p1');
    // Average of unmuted members (60, 40) = 50, NOT diluted by muted 0% room
    expect(groups[0].averageVolume).toBe(50);
  });

  it('captures and applies room presets with leader-first sync ordering and offline tracking', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Listening Room',
        volume: 64,
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Living Room', volume: 48, syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Study', volume: 38 }),
      makePlayer({ id: 'p4', name: 'Garage', connected: false }),
    ];

    const captured = captureRoomPreset('Evening Jazz', players, 'p1', {
      includeVolumes: true,
      id: 'preset-jazz',
      now: 1000,
    });
    expect(captured).toEqual({
      id: 'preset-jazz',
      name: 'Evening Jazz',
      leaderId: 'p1',
      memberIds: ['p1', 'p2'],
      memberVolumes: { p1: 64, p2: 48 },
      createdAt: 1000,
    });

    const preset: RoomPreset = {
      id: 'preset-2',
      name: 'Listening + Study',
      leaderId: 'p1',
      memberIds: ['p1', 'p3', 'p4'],
      createdAt: 2000,
    };

    expect(Array.from(getSyncedMemberIds(players, 'p1')).sort()).toEqual(['p1', 'p2']);

    const plan = planPresetSyncOperations(players, preset);
    expect(plan.effectiveLeaderId).toBe('p1');
    expect(plan.toUnsync).toEqual(['p2']);
    expect(plan.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(plan.missingIds).toEqual(['p4']);
  });
});
