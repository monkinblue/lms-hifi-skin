import React, { useEffect, useRef } from 'react';
import type { LampColor, PlaybackMode } from '../../lms/types';

export interface VuMeterBankProps {
  mode: PlaybackMode;
  elapsedTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  trackId?: string;
  sampleRate?: number;
  bitrate?: string;
  codec?: string;
  lampColor: LampColor;
  motionEffects?: boolean;
  variant?: 'deck' | 'screensaver';
  className?: string;
}

interface MeterPalette {
  faceTop: string;
  faceMid: string;
  faceEdge: string;
  lampHalo: string;
  scaleInk: string;
  subInk: string;
  redInk: string;
  needleShaft: string;
  needleTip: string;
  needleShadow: string;
  pivotMetal: string;
  bezelInner: string;
}

const PALETTES: Record<LampColor, MeterPalette> = {
  blue: {
    faceTop: '#2498D9',
    faceMid: '#0F4D7B',
    faceEdge: '#051A2E',
    lampHalo: 'rgba(98, 214, 255, 0.34)',
    scaleInk: '#E3F6FF',
    subInk: '#8AD9FA',
    redInk: '#FF5252',
    needleShaft: '#F3FAFF',
    needleTip: '#FF6B42',
    needleShadow: 'rgba(2, 10, 20, 0.58)',
    pivotMetal: '#101B26',
    bezelInner: '#2B4B66',
  },
  amber: {
    faceTop: '#D98924',
    faceMid: '#82460B',
    faceEdge: '#211004',
    lampHalo: 'rgba(255, 188, 86, 0.36)',
    scaleInk: '#FFF2D6',
    subInk: '#F7C97E',
    redInk: '#FF4F45',
    needleShaft: '#1D130B',
    needleTip: '#FF5A2E',
    needleShadow: 'rgba(22, 9, 2, 0.45)',
    pivotMetal: '#1B120A',
    bezelInner: '#6E461C',
  },
};

// Authentic non-linear VU scale tick positions (normalized 0..1 across the arc)
const VU_TICKS: ReadonlyArray<{ label: string; norm: number; major: boolean; red: boolean }> = [
  { label: '-20', norm: 0.0, major: true, red: false },
  { label: '', norm: 0.08, major: false, red: false },
  { label: '-10', norm: 0.18, major: true, red: false },
  { label: '-7', norm: 0.3, major: true, red: false },
  { label: '-5', norm: 0.4, major: true, red: false },
  { label: '-3', norm: 0.51, major: true, red: false },
  { label: '-2', norm: 0.58, major: false, red: false },
  { label: '-1', norm: 0.64, major: true, red: false },
  { label: '0', norm: 0.71, major: true, red: true },
  { label: '+1', norm: 0.81, major: true, red: true },
  { label: '+2', norm: 0.91, major: true, red: true },
  { label: '+3', norm: 1.0, major: true, red: true },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Generates deterministic, musically natural stereo L/R target VU levels (0..1)
 * seeded by track metadata, playback progress, and gain setting.
 */
function computeStereoTargets(
  tSec: number,
  seed: number,
  volume: number,
  muted: boolean,
  isPlaying: boolean,
  hiResBoost: number,
): [number, number] {
  if (!isPlaying || muted || volume <= 0) {
    return [0, 0];
  }

  // Keep meters lively even at moderate late-night volume while rewarding louder gain
  const gainDrive = 0.34 + 0.66 * Math.pow(clamp01(volume / 100), 0.72);
  const bpmHz = 1.45 + seed * 0.85; // ~87..138 BPM musical cadence
  const phrase = 0.5 + 0.5 * Math.sin(tSec * (0.28 + seed * 0.14) + seed * 6.28);
  const beatPhase = tSec * bpmHz * Math.PI * 2;
  const kick = Math.pow(Math.max(0, Math.sin(beatPhase)), 3.2);
  const backbeat = Math.pow(Math.max(0, Math.sin(beatPhase * 0.5 + 1.35 + seed)), 4.0);
  const harmonicL =
    0.5 +
    0.26 * Math.sin(tSec * (3.1 + seed * 1.4) + 0.4) +
    0.16 * Math.sin(tSec * (6.7 + seed * 2.1) + 1.8) +
    0.08 * Math.cos(tSec * 11.3);
  const harmonicR =
    0.5 +
    0.26 * Math.sin(tSec * (3.15 + seed * 1.4) + 1.15) +
    0.16 * Math.sin(tSec * (6.45 + seed * 2.1) + 2.95) +
    0.08 * Math.cos(tSec * 10.8 + 0.7);

  // Subtle rhythmic peak swells without erratic jitter
  const transientL = kick * 0.24 + backbeat * 0.17 + phrase * 0.16;
  const transientR = kick * 0.22 + backbeat * 0.2 + phrase * 0.16;

  const rawL = (0.26 + harmonicL * 0.34 + transientL + hiResBoost * 0.03) * gainDrive;
  const rawR = (0.26 + harmonicR * 0.34 + transientR + hiResBoost * 0.03) * gainDrive;

  return [clamp01(rawL), clamp01(rawR)];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSingleVuWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  channelLabel: 'LEFT' | 'RIGHT',
  levelNorm: number,
  peakHold: number,
  palette: MeterPalette,
  isScreensaver: boolean,
): void {
  ctx.save();

  // Clip to recessed meter glass pane
  const corner = Math.max(4, Math.min(8, h * 0.05));
  drawRoundedRectPath(ctx, x, y, w, h, corner);
  ctx.clip();

  // Backlit incandescent / sapphire radial edge-lamp gradient
  const lampGrad = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.14,
    w * 0.06,
    x + w * 0.5,
    y + h * 0.55,
    Math.max(w * 0.72, h * 0.95),
  );
  lampGrad.addColorStop(0, palette.faceTop);
  lampGrad.addColorStop(0.54, palette.faceMid);
  lampGrad.addColorStop(1, palette.faceEdge);
  ctx.fillStyle = lampGrad;
  ctx.fillRect(x, y, w, h);

  // Subtle top incandescent diffuser glow
  const topGlow = ctx.createLinearGradient(x, y, x, y + h * 0.35);
  topGlow.addColorStop(0, palette.lampHalo);
  topGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(x, y, w, h * 0.35);

  // Scale typography computed upfront so outer dB labels (-20 / +3) reserve exact horizontal inset
  const fontSize = Math.max(8, Math.min(isScreensaver ? 14 : 11, w * 0.044, h * 0.095));

  // Arc geometry: pivot sits cleanly below the bottom bezel edge; tighter sweep on narrow mobile panes
  const cx = x + w * 0.5;
  const halfSweepDeg = w < 210 ? 37 : 41;
  const halfSweep = (halfSweepDeg * Math.PI) / 180;
  const startAngle = ((-90 - halfSweepDeg) * Math.PI) / 180;
  const endAngle = ((-90 + halfSweepDeg) * Math.PI) / 180;
  const labelMarginX = Math.max(18, fontSize * 2.15);
  const usableHalfW = Math.max(24, w * 0.5 - labelMarginX);
  const maxRadiusByWidth = Math.max(32, (usableHalfW - fontSize * 0.95) / Math.sin(halfSweep));
  const maxRadiusByHeight = h * 1.18;
  const radius = Math.max(32, Math.min(maxRadiusByWidth, maxRadiusByHeight));
  const cy = y + h * 0.28 + radius;

  const angleForNorm = (n: number): number => startAngle + clamp01(n) * (endAngle - startAngle);
  const zeroAngle = angleForNorm(0.71);

  // Main scale arc (-20 dB to 0 dB)
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, zeroAngle);
  ctx.strokeStyle = palette.scaleInk;
  ctx.lineWidth = Math.max(1.2, h * 0.011);
  ctx.stroke();

  // Overload red scale arc (0 dB to +3 dB)
  ctx.beginPath();
  ctx.arc(cx, cy, radius, zeroAngle, endAngle);
  ctx.strokeStyle = palette.redInk;
  ctx.lineWidth = Math.max(2.4, h * 0.024);
  ctx.stroke();

  // Secondary lower output-percentage arc
  const innerRadius = radius * 0.855;
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, startAngle, endAngle);
  ctx.strokeStyle = palette.subInk;
  ctx.globalAlpha = 0.48;
  ctx.lineWidth = Math.max(0.8, h * 0.006);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Tick marks & numeric dB legends
  ctx.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const tick of VU_TICKS) {
    const a = angleForNorm(tick.norm);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const tickLen = tick.major ? Math.max(4.5, radius * 0.072) : Math.max(2.8, radius * 0.044);

    ctx.beginPath();
    ctx.moveTo(cx + cos * (radius - tickLen * 0.25), cy + sin * (radius - tickLen * 0.25));
    ctx.lineTo(cx + cos * (radius + tickLen), cy + sin * (radius + tickLen));
    ctx.strokeStyle = tick.red ? palette.redInk : palette.scaleInk;
    ctx.lineWidth = tick.major ? Math.max(1.3, h * 0.01) : Math.max(0.9, h * 0.007);
    ctx.stroke();

    if (tick.label) {
      // Skip tight intermediate ticks on compact narrow widths so remaining legends stay crisp
      if (w < 195 && (tick.label === '-7' || tick.label === '-1' || tick.label === '+2')) {
        continue;
      }
      const labelR = radius + tickLen + fontSize * 0.72;
      ctx.fillStyle = tick.red ? palette.redInk : palette.scaleInk;
      ctx.fillText(tick.label, cx + cos * labelR, cy + sin * labelR);
    }
  }

  // Channel & VU emblem stamps inside the dial face
  const vuSize = Math.max(11, Math.min(isScreensaver ? 24 : 17, h * 0.145));
  ctx.font = `700 ${vuSize}px "Barlow Condensed", ui-sans-serif, sans-serif`;
  ctx.fillStyle = palette.scaleInk;
  ctx.globalAlpha = 0.92;
  ctx.fillText('VU', cx, y + h * 0.62);

  const chSize = Math.max(8, Math.min(isScreensaver ? 12 : 10, h * 0.08));
  ctx.font = `600 ${chSize}px "Barlow Condensed", ui-sans-serif, sans-serif`;
  ctx.fillStyle = palette.subInk;
  ctx.globalAlpha = 0.88;
  ctx.fillText(`${channelLabel} CH`, cx, y + h * 0.76);
  ctx.globalAlpha = 1;

  // PEAK overload LED jewel (top-right inside each meter bay)
  const peakRadius = Math.max(3, Math.min(isScreensaver ? 5.5 : 4.2, h * 0.032));
  const peakX = x + w - peakRadius * 3.1;
  const peakY = y + peakRadius * 3.1;
  const peakLit = peakHold > 0.06;

  if (peakLit) {
    const glow = ctx.createRadialGradient(peakX, peakY, 0, peakX, peakY, peakRadius * 3.4);
    glow.addColorStop(0, `rgba(255, 74, 74, ${0.82 * clamp01(peakHold)})`);
    glow.addColorStop(1, 'rgba(255, 74, 74, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(peakX, peakY, peakRadius * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(peakX, peakY, peakRadius, 0, Math.PI * 2);
  ctx.fillStyle = peakLit ? '#FF5252' : 'rgba(18, 26, 36, 0.72)';
  ctx.fill();
  ctx.strokeStyle = peakLit ? '#FFC2C2' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (w >= 165) {
    const pkFont = Math.max(7.5, Math.min(10, h * 0.068));
    ctx.font = `600 ${pkFont}px "Barlow Condensed", ui-sans-serif, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillStyle = peakLit ? '#FFD2D2' : palette.subInk;
    ctx.globalAlpha = peakLit ? 0.98 : 0.62;
    ctx.fillText('PEAK', peakX - peakRadius * 1.75, peakY + 0.5);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
  }

  // Tapered analog needle + subtle cast shadow
  const needleAngle = angleForNorm(levelNorm);
  const needleLen = radius + Math.max(4, radius * 0.055);
  const tipX = cx + Math.cos(needleAngle) * needleLen;
  const tipY = cy + Math.sin(needleAngle) * needleLen;
  const perpX = -Math.sin(needleAngle);
  const perpY = Math.cos(needleAngle);
  const baseHalfW = Math.max(1.5, h * 0.014);
  const tipHalfW = 0.55;

  // Cast needle shadow
  ctx.save();
  ctx.translate(2.2, 2.8);
  ctx.beginPath();
  ctx.moveTo(cx + perpX * baseHalfW, cy + perpY * baseHalfW);
  ctx.lineTo(tipX + perpX * tipHalfW, tipY + perpY * tipHalfW);
  ctx.lineTo(tipX - perpX * tipHalfW, tipY - perpY * tipHalfW);
  ctx.lineTo(cx - perpX * baseHalfW, cy - perpY * baseHalfW);
  ctx.closePath();
  ctx.fillStyle = palette.needleShadow;
  ctx.fill();
  ctx.restore();

  // Main tapered needle shaft
  ctx.beginPath();
  ctx.moveTo(cx + perpX * baseHalfW, cy + perpY * baseHalfW);
  ctx.lineTo(tipX + perpX * tipHalfW, tipY + perpY * tipHalfW);
  ctx.lineTo(tipX - perpX * tipHalfW, tipY - perpY * tipHalfW);
  ctx.lineTo(cx - perpX * baseHalfW, cy - perpY * baseHalfW);
  ctx.closePath();
  ctx.fillStyle = palette.needleShaft;
  ctx.fill();

  // Glowing incandescent orange-red needle tip accent
  const accentStart = radius * 0.72;
  ctx.beginPath();
  ctx.moveTo(
    cx + Math.cos(needleAngle) * accentStart,
    cy + Math.sin(needleAngle) * accentStart,
  );
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = palette.needleTip;
  ctx.lineWidth = Math.max(1.5, h * 0.012);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Lower dark anodized pivot shroud cap (hides pivot origin cleanly)
  const capRadius = Math.max(16, Math.min(w * 0.16, h * 0.19));
  ctx.beginPath();
  ctx.arc(cx, y + h + capRadius * 0.28, capRadius, Math.PI, 0);
  ctx.fillStyle = palette.pivotMetal;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Curved glass specular reflection sweep across top-left
  const glassSheen = ctx.createLinearGradient(x, y, x + w * 0.35, y + h * 0.6);
  glassSheen.addColorStop(0, 'rgba(255, 255, 255, 0.17)');
  glassSheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
  glassSheen.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glassSheen;
  ctx.fillRect(x, y, w, h);

  // Recessed inner bezel vignette shadow
  const innerShadow = ctx.createLinearGradient(x, y, x, y + h);
  innerShadow.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  innerShadow.addColorStop(0.14, 'rgba(0, 0, 0, 0)');
  innerShadow.addColorStop(0.86, 'rgba(0, 0, 0, 0)');
  innerShadow.addColorStop(1, 'rgba(0, 0, 0, 0.56)');
  ctx.fillStyle = innerShadow;
  ctx.fillRect(x, y, w, h);

  ctx.restore();

  // Crisp machined window border around the glass meter pane
  drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, corner);
  ctx.strokeStyle = palette.bezelInner;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export const VuMeterBank: React.FC<VuMeterBankProps> = ({
  mode,
  elapsedTime,
  duration,
  volume,
  muted,
  trackId,
  sampleRate,
  bitrate,
  codec,
  lampColor,
  motionEffects = true,
  variant = 'deck',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);

  // Mutable live telemetry refs so ResizeObserver / rAF never thrash React renders
  const propsRef = useRef({
    mode,
    elapsedTime,
    duration,
    volume,
    muted,
    trackId,
    sampleRate,
    bitrate,
    codec,
    lampColor,
    motionEffects,
    variant,
  });
  propsRef.current = {
    mode,
    elapsedTime,
    duration,
    volume,
    muted,
    trackId,
    sampleRate,
    bitrate,
    codec,
    lampColor,
    motionEffects,
    variant,
  };

  // Spring-damped needle ballistics & peak-LED state
  const stateRef = useRef({
    left: 0,
    right: 0,
    peakL: 0,
    peakR: 0,
    lastFrameMs: 0,
    cssWidth: 0,
    cssHeight: 0,
    dpr: 1,
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let disposed = false;

    const reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const shouldAnimate = (): boolean => {
      if (typeof document !== 'undefined' && document.hidden) return false;
      if (reducedMotionQuery?.matches) return false;
      if (!propsRef.current.motionEffects) return false;
      return true;
    };

    const drawCanvas = (nowMs: number, stepBallistics: boolean): boolean => {
      const st = stateRef.current;
      if (st.cssWidth <= 2 || st.cssHeight <= 2) return false;

      const p = propsRef.current;
      const isPlaying = p.mode === 'play';
      const seed = hashSeed(`${p.trackId ?? 'standby'}|${p.codec ?? ''}|${p.bitrate ?? ''}`);
      const hiResBoost = p.sampleRate && p.sampleRate > 48000 ? 1 : 0;

      if (stepBallistics) {
        const dtMs = st.lastFrameMs > 0 ? Math.min(64, Math.max(4, nowMs - st.lastFrameMs)) : 16;
        st.lastFrameMs = nowMs;
        const dtSec = dtMs / 1000;

        const [targetL, targetR] = computeStereoTargets(
          nowMs / 1000 + p.elapsedTime * 0.05,
          seed,
          p.volume,
          p.muted,
          isPlaying,
          hiResBoost,
        );

        const alphaL = 1 - Math.exp(-dtSec / (targetL > st.left ? 0.062 : 0.175));
        const alphaR = 1 - Math.exp(-dtSec / (targetR > st.right ? 0.062 : 0.175));

        st.left += (targetL - st.left) * alphaL;
        st.right += (targetR - st.right) * alphaR;

        if (st.left < 0.002 && targetL === 0) st.left = 0;
        if (st.right < 0.002 && targetR === 0) st.right = 0;

        // Smooth peak LED hold with gentle decay (zero strobing)
        if (st.left > 0.72) {
          st.peakL = 1;
        } else {
          st.peakL = Math.max(0, st.peakL - dtSec * 3.8);
        }

        if (st.right > 0.72) {
          st.peakR = 1;
        } else {
          st.peakR = Math.max(0, st.peakR - dtSec * 3.8);
        }
      } else {
        // Static calibrated posture when motion is disabled or reduced-motion is active
        st.lastFrameMs = nowMs;
        if (isPlaying && !p.muted && p.volume > 0) {
          const staticDrive = clamp01(0.28 + (p.volume / 100) * 0.36);
          st.left = staticDrive;
          st.right = clamp01(staticDrive * 0.94);
          st.peakL = 0;
          st.peakR = 0;
        } else {
          st.left = 0;
          st.right = 0;
          st.peakL = 0;
          st.peakR = 0;
        }
      }

      const w = st.cssWidth;
      const h = st.cssHeight;
      const dpr = st.dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Deep dark backing plate behind the twin glass meters
      ctx.fillStyle = '#060B11';
      ctx.fillRect(0, 0, w, h);

      const pad = w < 380 ? 6 : p.variant === 'screensaver' ? 14 : 10;
      const gap = w < 380 ? 6 : p.variant === 'screensaver' ? 14 : 10;
      const meterW = Math.max(20, (w - pad * 2 - gap) / 2);
      const meterH = Math.max(20, h - pad * 2);
      const palette = PALETTES[p.lampColor];
      const isScreensaver = p.variant === 'screensaver';

      drawSingleVuWindow(
        ctx,
        pad,
        pad,
        meterW,
        meterH,
        'LEFT',
        st.left,
        st.peakL,
        palette,
        isScreensaver,
      );
      drawSingleVuWindow(
        ctx,
        pad + meterW + gap,
        pad,
        meterW,
        meterH,
        'RIGHT',
        st.right,
        st.peakR,
        palette,
        isScreensaver,
      );

      // Center machined divider glint
      const divX = pad + meterW + gap / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(divX, pad + 6);
      ctx.lineTo(divX, pad + meterH - 6);
      ctx.stroke();

      ctx.restore();

      const stillSettling = st.left > 0.002 || st.right > 0.002 || st.peakL > 0 || st.peakR > 0;
      return (isPlaying && !p.muted && p.volume > 0) || stillSettling;
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (nowMs: number) => {
      rafId = null;
      if (disposed) return;

      if (!shouldAnimate()) {
        drawCanvas(nowMs, false);
        return;
      }

      const needsMore = drawCanvas(nowMs, true);
      if (needsMore && !disposed) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (disposed) return;
      if (!shouldAnimate()) {
        stopLoop();
        drawCanvas(performance.now(), false);
        return;
      }
      if (rafId === null) {
        stateRef.current.lastFrameMs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeRef.current = () => {
      if (disposed) return;
      if (!shouldAnimate()) {
        stopLoop();
        drawCanvas(performance.now(), false);
      } else {
        drawCanvas(performance.now(), true);
        scheduleTick();
      }
    };

    const syncCanvasSize = () => {
      const cssW = Math.round(container.clientWidth);
      const cssH = Math.round(container.clientHeight);
      if (cssW <= 0 || cssH <= 0) return;

      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      // CRITICAL: Only mutate canvas pixel dimensions when they actually change
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }

      stateRef.current.cssWidth = cssW;
      stateRef.current.cssHeight = cssH;
      stateRef.current.dpr = dpr;

      // Paint immediately after mount/resize so meters are never blank
      drawCanvas(performance.now(), false);
      scheduleTick();
    };

    syncCanvasSize();

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize();
          })
        : null;
    observer?.observe(container);

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        scheduleTick();
      }
    };

    const onReducedMotionChange = () => {
      scheduleTick();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

    return () => {
      disposed = true;
      wakeRef.current = null;
      stopLoop();
      observer?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
    };
  }, []);

  // Trigger immediate repaint & wake rAF when playback state, lamp color, or motion settings change
  useEffect(() => {
    wakeRef.current?.();
  }, [mode, volume, muted, lampColor, motionEffects, trackId, sampleRate, bitrate, codec, variant]);

  const heightClasses =
    variant === 'screensaver'
      ? 'h-[205px] sm:h-[255px] lg:h-[295px]'
      : 'h-[138px] sm:h-[164px]';

  const statusTag =
    mode === 'play'
      ? muted
        ? 'MUTED'
        : `SIGNAL LOCK · ${Math.round(volume)}%`
      : mode === 'pause'
        ? 'PAUSED'
        : 'STANDBY';

  const specSummary = [
    codec && codec !== '---' ? codec : null,
    sampleRate && sampleRate > 0
      ? `${(sampleRate / 1000).toFixed(sampleRate % 1000 === 0 ? 0 : 1)} KHZ`
      : null,
    bitrate ? bitrate.toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={`hifi-glass-bay overflow-hidden ${className}`}
      role="img"
      aria-label={`Twin analog VU meters, ${mode === 'play' ? (muted ? 'muted' : `playing at volume ${Math.round(volume)} percent`) : mode}`}
    >
      {/* Top Instrument Bezel Legend Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--hifi-glass-border)]/80 bg-[#05090E]/90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="hifi-jewel"
            data-color={mode === 'play' && !muted ? 'lamp' : mode === 'pause' ? 'amber' : 'off'}
            data-lit={mode === 'play' && !muted ? 'true' : mode === 'pause' ? 'true' : 'false'}
          />
          <span className="hifi-engraved truncate text-[11px] tracking-[0.14em] text-[var(--hifi-glass-text)]">
            TWIN POWER METER BANK // WATTS (8Ω)
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {specSummary && (
            <span className="hifi-mono hidden text-[10px] tracking-wider text-[var(--hifi-lamp-text-dark)] sm:inline">
              {specSummary}
            </span>
          )}
          <span className="hifi-mono text-[10px] tracking-wider text-[var(--hifi-glass-muted)]">
            {statusTag}
          </span>
        </div>
      </div>

      {/* CRITICAL Canvas Wrapper: relative overflow-hidden + absolute inset-0 canvas */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden bg-[#060B11] ${heightClasses}`}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 block h-full w-full"
        />
      </div>
    </div>
  );
};

export default VuMeterBank;
