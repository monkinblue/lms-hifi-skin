import React, { useEffect, useId, useState } from 'react';
import type { DeckMechanism, PlaybackMode } from '../../lms/types';
import { usePlaybackClock } from '../../state/PlaybackClockContext';

export interface TurntableDeckProps {
  mode: PlaybackMode;
  mechanism: DeckMechanism;
  artworkUrl?: string;
  trackTitle?: string;
  artistName?: string;
  /** Optional explicit elapsed seconds (e.g. during seek scrub); defaults to PlaybackClockContext. */
  elapsedTime?: number;
  duration: number;
  isHiRes?: boolean;
  isSeeking?: boolean;
  motionEffects?: boolean;
  disabled?: boolean;
  onTogglePlay?: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'max-w-[230px]',
  md: 'max-w-[310px]',
  lg: 'max-w-[390px]',
};

// Strobe timing dots distributed around the chamfered direct-drive platter rim (center 126,104)
const STROBE_DOTS = Array.from({ length: 48 }, (_, i) => {
  const angle = (i / 48) * Math.PI * 2;
  return {
    i,
    x: 126 + Math.cos(angle) * 87.5,
    y: 104 + Math.sin(angle) * 87.5,
  };
});

// 3-window NAB aluminum flange cutout paths (centered at 0,0)
const NAB_WINDOWS = [0, 120, 240];

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

export const TurntableDeck: React.FC<TurntableDeckProps> = ({
  mode,
  mechanism,
  artworkUrl,
  trackTitle,
  artistName,
  elapsedTime: elapsedProp,
  duration,
  isHiRes = false,
  isSeeking = false,
  motionEffects = true,
  disabled = false,
  onTogglePlay,
  size = 'md',
  className = '',
}) => {
  const { elapsedTime: clockElapsed } = usePlaybackClock();
  const elapsedTime = elapsedProp !== undefined ? elapsedProp : clockElapsed;

  const uid = useId().replace(/:/g, '');
  const [labelImgFailed, setLabelImgFailed] = useState(false);

  useEffect(() => {
    setLabelImgFailed(false);
  }, [artworkUrl]);

  const isPlaying = mode === 'play';
  const shouldSpin = (isPlaying || isSeeking) && motionEffects;
  const progress = duration > 0 ? clamp01(elapsedTime / duration) : isPlaying ? 0.35 : 0;

  // Tonearm sweep geometry:
  // Pivot at (266, 54), platter center (126, 104) -> 2deg parked, 38deg outer groove, 57deg inner runout
  const tonearmDeg = isPlaying || isSeeking ? 38 + progress * 19 : 2;
  const showLabelArtwork = Boolean(artworkUrl && artworkUrl.trim().length > 0 && !labelImgFailed);

  // Open-reel tape pack radii shift organically from left supply reel to right take-up reel
  const leftPackR = 54 - progress * 19; // 54 -> 35
  const rightPackR = 35 + progress * 19; // 35 -> 54

  // Keep animation classes attached and toggle animation-play-state so vinyl/reels pause naturally in place!
  const vinylSpinClass = motionEffects
    ? isHiRes
      ? 'hifi-vinyl-spinning-45'
      : 'hifi-vinyl-spinning'
    : '';
  const reelSpinClass = motionEffects
    ? isSeeking
      ? 'hifi-reel-spinning-fast'
      : isHiRes
        ? 'hifi-reel-spinning-15ips'
        : 'hifi-reel-spinning'
    : '';

  const rpmLabel = isHiRes ? '45 RPM' : '33⅓ RPM';
  const ipsLabel = isHiRes ? '15 IPS' : '7½ IPS';

  const interactive = Boolean(onTogglePlay) && !disabled;
  const deckAriaLabel =
    mechanism === 'vinyl'
      ? `Direct-drive vinyl turntable deck (${rpmLabel}), ${isPlaying ? 'playing' : mode}${trackTitle ? `, ${trackTitle}` : ''}${artistName ? ` by ${artistName}` : ''}${interactive ? ` — press to ${isPlaying ? 'pause' : 'play'}` : ''}`
      : `Brushed aluminum open-reel tape deck (${ipsLabel}), ${isPlaying ? 'playing' : mode}${trackTitle ? `, ${trackTitle}` : ''}${interactive ? ` — press to ${isPlaying ? 'pause' : 'play'}` : ''}`;

  const svgContent =
    mechanism === 'vinyl' ? (
      <svg
        viewBox="0 0 320 230"
        className="block h-auto w-full select-none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={`${uid}-plinth`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1B232D" />
            <stop offset="50%" stopColor="#10161E" />
            <stop offset="100%" stopColor="#090E14" />
          </linearGradient>
          <radialGradient id={`${uid}-platter`} cx="45%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#E6ECF2" />
            <stop offset="68%" stopColor="#A5B0BC" />
            <stop offset="92%" stopColor="#6D7885" />
            <stop offset="100%" stopColor="#3B444F" />
          </radialGradient>
          <radialGradient id={`${uid}-vinyl`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#171A20" />
            <stop offset="35%" stopColor="#0E1115" />
            <stop offset="58%" stopColor="#1C2028" />
            <stop offset="82%" stopColor="#0C0E12" />
            <stop offset="100%" stopColor="#191D24" />
          </radialGradient>
          <radialGradient id={`${uid}-fallbackLabel`} cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#E5C07B" />
            <stop offset="65%" stopColor="#B8873D" />
            <stop offset="100%" stopColor="#7C541C" />
          </radialGradient>
          <linearGradient id={`${uid}-chrome`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5F8FB" />
            <stop offset="45%" stopColor="#B8C4D0" />
            <stop offset="75%" stopColor="#6F7D8C" />
            <stop offset="100%" stopColor="#DCE4EC" />
          </linearGradient>
          <clipPath id={`${uid}-labelClip`}>
            <circle cx="126" cy="104" r="29.5" />
          </clipPath>
        </defs>

        {/* Dark Machined Turntable Plinth Base */}
        <rect
          x="2"
          y="2"
          width="316"
          height="226"
          rx="6"
          fill={`url(#${uid}-plinth)`}
          stroke="#2B3B4D"
          strokeWidth="1"
        />

        {/* Deck Spec Stamp + Hi-Res 45 RPM Strobe Indicator Lamp */}
        <text
          x="16"
          y="217"
          fill="#9BB0C5"
          fontSize="8.5"
          fontFamily="'Barlow Condensed', sans-serif"
          fontWeight="600"
          letterSpacing="1.6"
        >
          DIRECT DRIVE · QUARTZ LOCK {rpmLabel}
        </text>

        {/* Hi-Res 45 RPM Indicator Lamp (bottom-right plinth) */}
        <g>
          <rect
            x="230"
            y="204"
            width="76"
            height="16"
            rx="2.5"
            fill={isHiRes ? '#0B2030' : '#101720'}
            stroke={isHiRes ? '#38C6FF' : '#314050'}
            strokeWidth="0.9"
          />
          <circle
            cx="239"
            cy="212"
            r="2.8"
            fill={isHiRes ? '#38C6FF' : '#3D4957'}
          />
          {isHiRes && <circle cx="239" cy="212" r="6" fill="#38C6FF" fillOpacity="0.28" />}
          <text
            x="246"
            y="215"
            fill={isHiRes ? '#9CE4FF' : '#738598'}
            fontSize="7"
            fontFamily="'IBM Plex Mono', monospace"
            fontWeight="600"
            letterSpacing="0.4"
          >
            {isHiRes ? 'HI-RES 45' : 'STD 33⅓'}
          </text>
        </g>

        {/* Strobe Pilot Lamp (bottom-left bezel, glows warm orange when platter runs) */}
        <g>
          <rect
            x="14"
            y="178"
            width="20"
            height="12"
            rx="2"
            fill="#19212A"
            stroke="#4A5A6C"
            strokeWidth="1"
          />
          <circle
            cx="24"
            cy="184"
            r="3.2"
            fill={isPlaying ? (isHiRes ? '#38C6FF' : '#FF6A38') : '#3C4652'}
          />
          {isPlaying && (
            <circle
              cx="24"
              cy="184"
              r="8"
              fill={isHiRes ? '#38C6FF' : '#FF6A38'}
              fillOpacity="0.28"
            />
          )}
        </g>

        {/* Direct-Drive Platter & Spinning LP Assembly (pauses cleanly in place via animationPlayState) */}
        <g
          className={vinylSpinClass}
          style={{
            transformOrigin: '126px 104px',
            animationPlayState: shouldSpin ? 'running' : 'paused',
          }}
        >
          {/* Chamfered Aluminum Platter Rim */}
          <circle
            cx="126"
            cy="104"
            r="90"
            fill={`url(#${uid}-platter)`}
            stroke="#2C3540"
            strokeWidth="1.5"
          />

          {/* Precision Strobe Dots around Rim */}
          {STROBE_DOTS.map((dot) => (
            <circle
              key={dot.i}
              cx={dot.x}
              cy={dot.y}
              r="1.1"
              fill={dot.i % 2 === 0 ? '#1C222A' : '#E5ECF2'}
              fillOpacity={dot.i % 2 === 0 ? '0.8' : '0.65'}
            />
          ))}

          {/* 12-inch Micro-Grooved Black Vinyl LP */}
          <circle
            cx="126"
            cy="104"
            r="83"
            fill={`url(#${uid}-vinyl)`}
            stroke="#07090C"
            strokeWidth="1"
          />

          {/* Fine Concentric Record Grooves */}
          {[77, 70, 63, 56, 49, 42, 35].map((r) => (
            <circle
              key={r}
              cx="126"
              cy="104"
              r={r}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={r === 35 ? '0.16' : '0.075'}
              strokeWidth={r === 35 ? '1' : '0.65'}
            />
          ))}

          {/* Subtle Rotating Vinyl Specular Gleam */}
          <path
            d="M 126 104 L 61 52 A 82 82 0 0 1 104 25 Z"
            fill="#FFFFFF"
            fillOpacity="0.06"
          />
          <path
            d="M 126 104 L 191 156 A 82 82 0 0 1 148 183 Z"
            fill="#FFFFFF"
            fillOpacity="0.05"
          />

          {/* Circular Center Record Label (Spinning Track Artwork or Vintage Gold Fallback) */}
          <circle
            cx="126"
            cy="104"
            r="30"
            fill={`url(#${uid}-fallbackLabel)`}
            stroke="#E9CFA0"
            strokeOpacity="0.45"
            strokeWidth="1"
          />

          {showLabelArtwork ? (
            <image
              href={artworkUrl}
              x="96.5"
              y="74.5"
              width="59"
              height="59"
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${uid}-labelClip)`}
              onError={() => setLabelImgFailed(true)}
            />
          ) : (
            <g>
              <circle
                cx="126"
                cy="104"
                r="23.5"
                fill="none"
                stroke="#32200A"
                strokeOpacity="0.45"
                strokeWidth="0.9"
              />
              <text
                x="126"
                y="92"
                textAnchor="middle"
                fill="#231405"
                fontSize="6.2"
                fontWeight="700"
                fontFamily="'Barlow Condensed', sans-serif"
                letterSpacing="1.1"
              >
                HI-FI STEREO
              </text>
              <text
                x="126"
                y="121"
                textAnchor="middle"
                fill="#231405"
                fontSize="5.8"
                fontWeight="600"
                fontFamily="'IBM Plex Mono', monospace"
              >
                {rpmLabel}
              </text>
            </g>
          )}

          {/* Inner Label Rim Highlight + Chrome Center Spindle */}
          <circle
            cx="126"
            cy="104"
            r="29.5"
            fill="none"
            stroke="#000000"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
          <circle
            cx="126"
            cy="104"
            r="5"
            fill="#11161C"
            stroke="#C8D3DF"
            strokeWidth="1"
          />
          <circle cx="126" cy="104" r="2.5" fill={`url(#${uid}-chrome)`} />
        </g>

        {/* Chrome Tonearm Rest Post */}
        <g>
          <circle
            cx="263"
            cy="152"
            r="6"
            fill="#1E2732"
            stroke="#6E7D8E"
            strokeWidth="1"
          />
          <rect x="259" y="149" width="8" height="4" rx="1" fill="#A5B3C2" />
        </g>

        {/* Pitch / Speed Slider Trim on Far Right */}
        <g opacity="0.85">
          <rect
            x="295"
            y="116"
            width="6"
            height="68"
            rx="2"
            fill="#070B10"
            stroke="#3B4C5E"
            strokeWidth="0.9"
          />
          <rect
            x="292.5"
            y={isHiRes ? '132' : '146'}
            width="11"
            height="8"
            rx="1.5"
            fill={`url(#${uid}-chrome)`}
            stroke="#242E38"
            strokeWidth="0.8"
          />
          <line
            x1="294"
            y1={isHiRes ? '136' : '150'}
            x2="302"
            y2={isHiRes ? '136' : '150'}
            stroke="#182028"
            strokeWidth="1"
          />
        </g>

        {/* Articulated S-Shaped Chrome Tonearm & Gimbal Assembly */}
        <g>
          <circle
            cx="266"
            cy="54"
            r="24"
            fill="#141C25"
            stroke="#5A6B7D"
            strokeWidth="1.3"
          />
          <circle
            cx="266"
            cy="54"
            r="18"
            fill="#0C1118"
            stroke="#8B9BAE"
            strokeWidth="0.9"
          />
          <circle
            cx="293"
            cy="66"
            r="6.5"
            fill="#1C2632"
            stroke="#7A8B9D"
            strokeWidth="1"
          />
          <line x1="293" y1="61" x2="293" y2="66" stroke="#DCE6F0" strokeWidth="1.2" />

          {/* Rotating S-Shaped Tonearm Group */}
          <g
            style={{
              transformOrigin: '266px 54px',
              transform: `rotate(${tonearmDeg.toFixed(2)}deg)`,
              transition: motionEffects
                ? 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
            }}
          >
            <rect
              x="258"
              y="22"
              width="16"
              height="16"
              rx="2.5"
              fill={`url(#${uid}-chrome)`}
              stroke="#222B35"
              strokeWidth="1"
            />
            <line x1="258" y1="27" x2="274" y2="27" stroke="#1F2833" strokeWidth="1.2" />
            <line x1="258" y1="33" x2="274" y2="33" stroke="#1F2833" strokeWidth="1.2" />
            <rect x="263.5" y="38" width="5" height="18" fill={`url(#${uid}-chrome)`} />
            <rect
              x="257"
              y="47"
              width="18"
              height="14"
              rx="3"
              fill="#202B38"
              stroke="#9FB0C2"
              strokeWidth="1"
            />
            <circle cx="266" cy="54" r="5" fill={`url(#${uid}-chrome)`} />

            {/* S-Shaped Tubular Chrome Tonearm Shadow */}
            <path
              d="M 268 62 C 272 95, 279 112, 274 134 C 270 150, 265 162, 268 176"
              fill="none"
              stroke="rgba(0,0,0,0.52)"
              strokeWidth="5.2"
              strokeLinecap="round"
            />
            {/* S-Shaped Tubular Chrome Tonearm */}
            <path
              d="M 266 60 C 270 93, 277 110, 272 132 C 268 148, 263 160, 266 174"
              fill="none"
              stroke={`url(#${uid}-chrome)`}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 266 60 C 270 93, 277 110, 272 132 C 268 148, 263 160, 266 174"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeLinecap="round"
            />

            {/* SME-Style Headshell & Finger Lift + Cartridge */}
            <g transform="translate(266, 174) rotate(12)">
              <rect
                x="-5.5"
                y="0"
                width="11"
                height="19"
                rx="2"
                fill="#192028"
                stroke="#90A2B5"
                strokeWidth="1"
              />
              <path
                d="M 5.5 7 L 11 11 L 10.5 14"
                fill="none"
                stroke="#D2DDE8"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <circle cx="-2" cy="7" r="1.1" fill="#C4D0DC" />
              <circle cx="2" cy="7" r="1.1" fill="#C4D0DC" />
              <rect x="-3" y="16" width="6" height="4.5" rx="1" fill="#FF6B42" />
            </g>
          </g>
        </g>
      </svg>
    ) : (
      /* Brushed Aluminum 3-Window NAB Twin Open-Reel Tape Deck */
      <svg
        viewBox="0 0 320 230"
        className="block h-auto w-full select-none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={`${uid}-deckFace`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#202934" />
            <stop offset="58%" stopColor="#141B24" />
            <stop offset="100%" stopColor="#0C1118" />
          </linearGradient>
          <radialGradient id={`${uid}-reelMetal`} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#F0F4F8" />
            <stop offset="48%" stopColor="#C1CAD4" />
            <stop offset="85%" stopColor="#8A96A4" />
            <stop offset="100%" stopColor="#5C6773" />
          </radialGradient>
          <linearGradient id={`${uid}-headblock`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8E9AA7" />
            <stop offset="50%" stopColor="#DDE4EC" />
            <stop offset="100%" stopColor="#7C8896" />
          </linearGradient>
        </defs>

        <rect
          x="2"
          y="2"
          width="316"
          height="226"
          rx="6"
          fill={`url(#${uid}-deckFace)`}
          stroke="#2B3B4D"
          strokeWidth="1"
        />

        <circle cx="90" cy="92" r="70" fill="#070B10" stroke="#2D3D4F" strokeWidth="1" />
        <circle cx="230" cy="92" r="70" fill="#070B10" stroke="#2D3D4F" strokeWidth="1" />

        {/* Magnetic Oxide Tape Path Ribbon */}
        <path
          d={`M ${(90 - leftPackR * 0.94).toFixed(1)} ${(92 + leftPackR * 0.34).toFixed(1)} L 54 184 L 116 196 L 204 196 L 266 184 L ${(230 + rightPackR * 0.94).toFixed(1)} ${(92 + rightPackR * 0.34).toFixed(1)}`}
          fill="none"
          stroke="#543622"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {[
          { cx: 90, packR: leftPackR, label: 'SUPPLY' },
          { cx: 230, packR: rightPackR, label: 'TAKE-UP' },
        ].map((reel) => {
          const tapeX = (reel.packR * 0.342).toFixed(2);
          const tapeY = (-reel.packR * 0.94).toFixed(2);
          return (
            <g key={reel.label}>
              <circle
                cx={reel.cx}
                cy="92"
                r={reel.packR}
                fill="#352013"
                stroke="#5A3924"
                strokeWidth="1"
              />
              <circle
                cx={reel.cx}
                cy="92"
                r={Math.max(24, reel.packR - 7)}
                fill="none"
                stroke="#6C472F"
                strokeOpacity="0.45"
                strokeWidth="0.8"
              />

              {/* Rotating 3-Window NAB Aluminum Reel Flange (pauses naturally in place) */}
              <g
                className={reelSpinClass}
                style={{
                  transformOrigin: `${reel.cx}px 92px`,
                  animationPlayState: shouldSpin ? 'running' : 'paused',
                }}
              >
                <circle
                  cx={reel.cx}
                  cy="92"
                  r="64"
                  fill={`url(#${uid}-reelMetal)`}
                  fillOpacity="0.92"
                  stroke="#3E4956"
                  strokeWidth="1.2"
                />

                {NAB_WINDOWS.map((deg) => (
                  <g key={deg} transform={`translate(${reel.cx}, 92) rotate(${deg})`}>
                    <path
                      d="M -9.6 -25.2 L 9.6 -25.2 L 20.4 -54.3 A 58 58 0 0 0 -20.4 -54.3 Z"
                      fill="#120C08"
                      fillOpacity="0.86"
                      stroke="#55616E"
                      strokeWidth="0.9"
                    />
                    <path
                      d={`M -9.2 -25.4 L 9.2 -25.4 L ${tapeX} ${tapeY} A ${reel.packR.toFixed(2)} ${reel.packR.toFixed(2)} 0 0 0 -${tapeX} ${tapeY} Z`}
                      fill="#4B2E1B"
                    />
                  </g>
                ))}

                <circle
                  cx={reel.cx}
                  cy="92"
                  r="23"
                  fill="#B4C0CC"
                  stroke="#4B5663"
                  strokeWidth="1"
                />
                {[60, 180, 300].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  return (
                    <circle
                      key={deg}
                      cx={reel.cx + Math.cos(rad) * 18}
                      cy={92 + Math.sin(rad) * 18}
                      r="1.8"
                      fill="#2B343E"
                    />
                  );
                })}

                <circle
                  cx={reel.cx}
                  cy="92"
                  r="12"
                  fill="#182028"
                  stroke="#DCE5EE"
                  strokeWidth="1.4"
                />
                {[0, 120, 240].map((deg) => (
                  <rect
                    key={deg}
                    x={reel.cx - 2}
                    y="81"
                    width="4"
                    height="7"
                    rx="1"
                    fill="#E3EBF3"
                    transform={`rotate(${deg} ${reel.cx} 92)`}
                  />
                ))}
                <circle cx={reel.cx} cy="92" r="4.5" fill="#9AA7B5" />
              </g>
            </g>
          );
        })}

        {/* Lower Transport Deck Plate */}
        <rect
          x="16"
          y="168"
          width="288"
          height="50"
          rx="4"
          fill="#101720"
          stroke="#36475A"
          strokeWidth="1"
        />

        {[54, 266].map((rx) => (
          <g key={rx}>
            <circle cx={rx} cy="184" r="9.5" fill="#1D2631" stroke="#99A8B8" strokeWidth="1.4" />
            <circle cx={rx} cy="184" r="3.5" fill="#E1E9F2" />
          </g>
        ))}

        {/* Brushed Aluminum 3-Head Magnetic Shield Block */}
        <rect
          x="108"
          y="174"
          width="104"
          height="34"
          rx="3"
          fill={`url(#${uid}-headblock)`}
          stroke="#2E3A47"
          strokeWidth="1"
        />
        <rect x="113" y="179" width="94" height="10" rx="1.5" fill="#151C25" />
        <text
          x="160"
          y="186"
          textAnchor="middle"
          fill={isHiRes ? '#9CE4FF' : '#DCE7F2'}
          fontSize="5.6"
          fontWeight="600"
          fontFamily="'Barlow Condensed', sans-serif"
          letterSpacing="0.8"
        >
          {isHiRes ? '3-HEAD · 15 IPS HI-RES' : '3-HEAD · 7½ IPS STEREO'}
        </text>
        <text
          x="160"
          y="201"
          textAnchor="middle"
          fill="#1E2731"
          fontSize="5.8"
          fontWeight="700"
          fontFamily="'IBM Plex Mono', monospace"
          letterSpacing="0.8"
        >
          ERASE · REC · PLAY
        </text>

        {/* Chrome Capstan & Engaging Rubber Pinch Roller */}
        <circle cx="226" cy="184" r="3.5" fill="#E8EFF6" stroke="#364352" strokeWidth="0.9" />
        <g
          style={{
            transform: isPlaying ? 'translateY(-3px)' : 'translateY(1px)',
            transition: motionEffects ? 'transform 260ms ease' : 'none',
          }}
        >
          <circle cx="226" cy="199" r="9" fill="#181C20" stroke="#4D5A68" strokeWidth="1.2" />
          <circle cx="226" cy="199" r="3.2" fill="#B6C3D0" />
        </g>

        {/* Tape Run Status Jewel & Hi-Res 15 IPS Indicator Lamp */}
        <circle
          cx="88"
          cy="185"
          r="3.3"
          fill={isPlaying ? '#18C964' : isSeeking ? '#FFA834' : '#394552'}
        />
        {isPlaying && <circle cx="88" cy="185" r="7" fill="#18C964" fillOpacity="0.28" />}

        <circle
          cx="88"
          cy="201"
          r="2.8"
          fill={isHiRes ? '#38C6FF' : '#394552'}
        />
        {isHiRes && <circle cx="88" cy="201" r="6" fill="#38C6FF" fillOpacity="0.3" />}
        <text
          x="74"
          y="203.5"
          textAnchor="end"
          fill={isHiRes ? '#9CE4FF' : '#738598'}
          fontSize="6"
          fontWeight="600"
          fontFamily="'IBM Plex Mono', monospace"
        >
          {ipsLabel}
        </text>
      </svg>
    );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePlay?.();
        }}
        aria-label={deckAriaLabel}
        title={isPlaying ? 'Click deck to pause playback' : 'Click deck to start playback'}
        className={`hifi-glass-bay group relative block w-full cursor-pointer overflow-hidden p-2 text-left transition-colors hover:border-[var(--hifi-lamp)] focus-visible:outline-2 focus-visible:outline-offset-2 ${SIZE_CLASSES[size]} ${className}`}
      >
        {svgContent}
        <span
          aria-hidden="true"
          className="hifi-mono pointer-events-none absolute top-3 right-3 rounded border border-white/15 bg-[#060C14]/85 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[var(--hifi-lamp-bright)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {isPlaying ? 'PAUSE DECK' : 'CUE PLAY'}
        </span>
      </button>
    );
  }

  return (
    <div
      className={`hifi-glass-bay relative w-full overflow-hidden p-2 ${SIZE_CLASSES[size]} ${className}`}
      role="img"
      aria-label={deckAriaLabel}
    >
      {svgContent}
    </div>
  );
};

export default TurntableDeck;
