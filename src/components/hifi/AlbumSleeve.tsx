import React, { useEffect, useState } from 'react';

export interface AlbumSleeveProps {
  src?: string;
  alt: string;
  badge?: string;
  showVinylPeek?: boolean;
  className?: string;
}

const VintageSleeveFallback: React.FC = () => (
  <svg
    viewBox="0 0 240 240"
    className="h-full w-full"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient id="hifiSleeveBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1B2430" />
        <stop offset="55%" stopColor="#111822" />
        <stop offset="100%" stopColor="#090E14" />
      </linearGradient>
      <radialGradient id="hifiSleeveDisc" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#263344" />
        <stop offset="55%" stopColor="#121922" />
        <stop offset="100%" stopColor="#0A0F16" />
      </radialGradient>
    </defs>
    <rect width="240" height="240" fill="url(#hifiSleeveBg)" />
    <rect
      x="10"
      y="10"
      width="220"
      height="220"
      fill="none"
      stroke="#C8D4E0"
      strokeOpacity="0.22"
      strokeWidth="1.2"
    />
    <circle
      cx="120"
      cy="120"
      r="76"
      fill="url(#hifiSleeveDisc)"
      stroke="#94A8BD"
      strokeOpacity="0.34"
      strokeWidth="1.2"
    />
    <circle
      cx="120"
      cy="120"
      r="62"
      fill="none"
      stroke="#D5E2EE"
      strokeOpacity="0.14"
      strokeWidth="1"
    />
    <circle
      cx="120"
      cy="120"
      r="48"
      fill="none"
      stroke="#D5E2EE"
      strokeOpacity="0.14"
      strokeWidth="1"
    />
    <circle
      cx="120"
      cy="120"
      r="27"
      fill="#C9A25B"
      fillOpacity="0.9"
      stroke="#F5DFB0"
      strokeOpacity="0.65"
      strokeWidth="1"
    />
    <circle cx="120" cy="120" r="5" fill="#0B1118" />
    <text
      x="120"
      y="28"
      textAnchor="middle"
      fill="#D7E2EC"
      fillOpacity="0.72"
      fontSize="10"
      fontWeight="600"
      letterSpacing="3"
      fontFamily="sans-serif"
    >
      HI-FI STEREO LP
    </text>
    <text
      x="120"
      y="218"
      textAnchor="middle"
      fill="#9DB1C5"
      fillOpacity="0.78"
      fontSize="9"
      letterSpacing="2"
      fontFamily="monospace"
    >
      33 1/3 RPM · ARCHIVAL SLEEVE
    </text>
  </svg>
);

export const AlbumSleeve: React.FC<AlbumSleeveProps> = ({
  src,
  alt,
  badge,
  showVinylPeek = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImage = Boolean(src && src.trim().length > 0 && !imgFailed);

  return (
    <div className={`relative inline-block shrink-0 select-none ${className}`}>
      <div className="relative w-full">
        {/* Optional Peeking Glossy 12-inch LP Disc behind right jacket edge */}
        {showVinylPeek && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[4%] right-0 bottom-[4%] aspect-square rounded-full"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, #C89B4F 0%, #C89B4F 22%, #171A1F 23%, #0C0E11 32%, #1B1F26 36%, #0D1014 48%, #1C2027 52%, #0B0D11 72%, #1A1E25 76%, #090B0E 100%)',
              boxShadow:
                'inset 0 0 0 1px rgba(255,255,255,0.14), 0 4px 10px rgba(0,0,0,0.48)',
            }}
          >
            <span
              className="absolute inset-[10%] rounded-full border border-white/10"
              style={{
                background:
                  'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.12) 22deg, transparent 50deg, transparent 190deg, rgba(255,255,255,0.09) 215deg, transparent 250deg)',
              }}
            />
            <span className="absolute top-1/2 left-1/2 h-[9%] w-[9%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#090C10]" />
          </div>
        )}

        {/* Square Vintage Record Jacket (86% width when vinyl peeks so outer w-* never collapses) */}
        <div
          className={`relative z-[1] aspect-square overflow-hidden rounded-[4px] border border-[var(--hifi-border-strong)] bg-[#0B1118] ${
            showVinylPeek ? 'w-[86%]' : 'w-full'
          }`}
          style={{
            boxShadow:
              '0 5px 14px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
          }}
        >
          {showImage ? (
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="block h-full w-full object-cover"
            />
          ) : (
            <div role="img" aria-label={alt} className="h-full w-full">
              <VintageSleeveFallback />
            </div>
          )}

          {/* Subtle LP cardboard spine & sleeve highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 2.5%, transparent 6%, transparent 96%, rgba(0,0,0,0.22) 100%)',
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)',
            }}
          />

          {/* High-Contrast Hi-Res / Spec Badge Overlay */}
          {badge && (
            <span
              className="hifi-mono pointer-events-none absolute right-1.5 bottom-1.5 whitespace-nowrap rounded-[3px] border border-[var(--hifi-lamp)]/80 bg-[#081018]/92 px-1.5 py-0.5 text-[10px] leading-none font-semibold tracking-wider text-[#F0F7FF] uppercase shadow-md"
            >
              {badge}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlbumSleeve;
