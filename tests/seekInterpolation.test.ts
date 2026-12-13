import { describe, expect, it } from 'vitest';
import {
  buildAudioTelemetry,
  computeInterpolatedTime,
  computeSeekProgress,
  createSeekClockState,
  formatDuration,
  formatLibraryDuration,
  formatRemainingTime,
  formatSleepCountdown,
  normalizeCodecLabel,
  reconcileSeekHeartbeat,
  recordPendingSeek,
  sampleSeekClock,
} from '../src/lms/seekInterpolation';

describe('Seek Interpolation, Anti-Jitter Clock & Audio Telemetry Formatters', () => {
  it('interpolates elapsed time cleanly across play, pause, stop, clamp, and live streams', () => {
    const base = { mode: 'play' as const, time: 30, duration: 100, rate: 1, updatedAt: 10_000 };
    expect(computeInterpolatedTime(base, 12_500)).toBeCloseTo(32.5, 4);
    expect(computeInterpolatedTime(base, 120_000)).toBe(100);
    expect(computeInterpolatedTime({ ...base, mode: 'pause' }, 25_000)).toBe(30);
    expect(computeInterpolatedTime({ ...base, duration: 0 }, 40_000)).toBeCloseTo(60, 4);

    expect(computeSeekProgress(50, 200)).toBe(25);
    expect(computeSeekProgress(50, 0)).toBe(0);
  });

  it('prevents backward playhead jitter on lagging heartbeats and honors seek guard', () => {
    let clock = createSeekClockState(
      {
        mode: 'play',
        time: 100,
        duration: 300,
        rate: 1,
        updatedAt: 10_000,
        playerId: 'p1',
        trackKey: 'trk-1',
      },
      10_000,
    );

    clock = reconcileSeekHeartbeat(
      clock,
      {
        mode: 'play',
        time: 101.7,
        duration: 300,
        rate: 1,
        updatedAt: 12_500,
        playerId: 'p1',
        trackKey: 'trk-1',
      },
      12_500,
    );
    expect(sampleSeekClock(clock, 12_500)).toBeCloseTo(102.5, 4);
    expect(clock.rate).toBeLessThan(1);
    expect(clock.rate).toBeGreaterThanOrEqual(0.72);

    clock = reconcileSeekHeartbeat(
      clock,
      {
        mode: 'play',
        time: 150,
        duration: 300,
        rate: 1,
        updatedAt: 13_000,
        playerId: 'p1',
        trackKey: 'trk-1',
      },
      13_000,
    );
    expect(sampleSeekClock(clock, 13_000)).toBe(150);

    clock = recordPendingSeek(clock, 210, 14_000);
    clock = reconcileSeekHeartbeat(
      clock,
      {
        mode: 'play',
        time: 151,
        duration: 300,
        rate: 1,
        updatedAt: 14_500,
        playerId: 'p1',
        trackKey: 'trk-1',
      },
      14_500,
    );
    expect(sampleSeekClock(clock, 14_500)).toBeCloseTo(210.5, 4);

    clock = reconcileSeekHeartbeat(
      clock,
      {
        mode: 'play',
        time: 0,
        duration: 240,
        rate: 1,
        updatedAt: 15_000,
        playerId: 'p1',
        trackKey: 'trk-2',
      },
      15_000,
    );
    expect(sampleSeekClock(clock, 15_000)).toBe(0);
  });

  it('formats durations, remaining time, sleep countdown, and audio telemetry summaries', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(185)).toBe('03:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatRemainingTime(40, 100)).toBe('-01:00');
    expect(formatRemainingTime(40, 0)).toBe('LIVE');
    expect(formatLibraryDuration(90060)).toBe('1D 01H 01M');
    expect(formatSleepCountdown(0)).toBe('OFF');
    expect(formatSleepCountdown(900)).toBe('15:00');

    const hiRes192 = buildAudioTelemetry({
      type: 'flc',
      bitrate: '5140kbps',
      sampleRate: 192000,
      sampleSize: 24,
      duration: 562,
    });
    expect(hiRes192.codec).toBe('FLAC');
    expect(hiRes192.isLossless).toBe(true);
    expect(hiRes192.isHiRes).toBe(true);
    expect(hiRes192.summary).toBe('FLAC // 24-BIT/192.0 KHZ // 5140 KBPS');

    const hiRes882 = buildAudioTelemetry({
      type: 'flc',
      bitrate: '2790kbps',
      sampleRate: 88200,
      sampleSize: 24,
      duration: 544,
    });
    expect(hiRes882.isHiRes).toBe(true);
    expect(hiRes882.summary).toBe('FLAC // 24-BIT/88.2 KHZ // 2790 KBPS');

    const radio = buildAudioTelemetry({
      type: 'mp3',
      bitrate: '256kbps',
      sampleRate: 44100,
      duration: 0,
      remote: true,
    });
    expect(radio.isLiveStream).toBe(true);
    expect(radio.isLossless).toBe(false);
    expect(radio.summary).toBe('MP3 // 44.1 KHZ // 256 KBPS // LIVE');
  });

  it('normalizes Opus, WavPack, and Apple Lossless codecs without misclassifying as OGG/WAV/AAC', () => {
    expect(normalizeCodecLabel('Ogg Opus')).toBe('OPUS');
    expect(normalizeCodecLabel('ops')).toBe('OPUS');
    expect(normalizeCodecLabel('ogg')).toBe('OGG');

    expect(normalizeCodecLabel('WavPack')).toBe('WV');
    expect(normalizeCodecLabel('wv')).toBe('WV');
    expect(normalizeCodecLabel('wav')).toBe('WAV');

    expect(normalizeCodecLabel('MP4 (Apple Lossless)')).toBe('ALAC');
    expect(normalizeCodecLabel('Apple Lossless')).toBe('ALAC');
    expect(normalizeCodecLabel('alac')).toBe('ALAC');
    expect(normalizeCodecLabel('m4a')).toBe('AAC');

    const wavpack = buildAudioTelemetry({
      type: 'WavPack',
      sampleRate: 96000,
      sampleSize: 24,
      duration: 240,
    });
    expect(wavpack.codec).toBe('WV');
    expect(wavpack.isLossless).toBe(true);
    expect(wavpack.isHiRes).toBe(true);

    const alac = buildAudioTelemetry({
      type: 'Apple Lossless',
      sampleRate: 44100,
      sampleSize: 16,
      duration: 210,
    });
    expect(alac.codec).toBe('ALAC');
    expect(alac.isLossless).toBe(true);
    expect(alac.isHiRes).toBe(false);

    const opus = buildAudioTelemetry({
      type: 'Ogg Opus',
      sampleRate: 48000,
      bitrate: '160kbps',
      duration: 180,
    });
    expect(opus.codec).toBe('OPUS');
    expect(opus.isLossless).toBe(false);
  });
});
