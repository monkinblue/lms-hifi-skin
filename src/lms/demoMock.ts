import {
  parseCliCommand,
  type LmsRpcCommand,
  type ParseCliOptions,
  type RawCliExecutionResult,
  type RawRecord,
} from './jsonRpc';
import {
  computeQueueWindowStart,
  type LmsApi,
  type XmlBrowserBrowseOptions,
} from './lmsApi';
import { buildAudioTelemetry } from './seekInterpolation';
import type {
  Album,
  AlbumQueryOptions,
  Artist,
  Favorite,
  Genre,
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
  SearchResults,
  ServerStatus,
  ShuffleMode,
  Track,
  XmlBrowserActionKind,
  XmlBrowserItem,
  XmlBrowserPage,
} from './types';

import {
  DEMO_INITIAL_PLAYER_ID,
  getInitialPlayerQueryParam,
  isDemoQueryParamEnabled,
} from './urlParams';
export { DEMO_INITIAL_PLAYER_ID, getInitialPlayerQueryParam, isDemoQueryParamEnabled };

// ----------------------------------------------------------------------------
// Bespoke Vintage LP Sleeve & Tuner Inline SVGs (Zero External URLs)
// ----------------------------------------------------------------------------

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const COVERS = {
  kindOfBlue: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<defs><linearGradient id="kb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0a2342"/><stop offset="100%" stop-color="#133d6b"/></linearGradient></defs>` +
      `<rect width="300" height="300" fill="url(#kb)"/>` +
      `<rect x="14" y="14" width="272" height="272" fill="none" stroke="#dce8f5" stroke-width="1.5" opacity="0.35"/>` +
      `<circle cx="150" cy="150" r="118" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.1"/>` +
      `<rect x="28" y="34" width="244" height="5" fill="#4cc3ff"/>` +
      `<rect x="28" y="44" width="142" height="2" fill="#e8dfd1" opacity="0.7"/>` +
      `<circle cx="192" cy="166" r="56" fill="none" stroke="#4cc3ff" stroke-width="2.5" opacity="0.8"/>` +
      `<circle cx="192" cy="166" r="36" fill="#0d2f56" stroke="#e8dfd1" stroke-width="1.5" opacity="0.85"/>` +
      `<rect x="34" y="122" width="18" height="106" fill="#2c7ec9" opacity="0.85"/>` +
      `<rect x="62" y="144" width="18" height="84" fill="#4cc3ff" opacity="0.85"/>` +
      `<rect x="90" y="106" width="18" height="122" fill="#e8dfd1" opacity="0.9"/>` +
      `<text x="28" y="84" fill="#f2ede4" font-family="sans-serif" font-size="23" font-weight="700" letter-spacing="2">MILES DAVIS</text>` +
      `<text x="28" y="256" fill="#7dd3fc" font-family="sans-serif" font-size="16" font-weight="600" letter-spacing="3">KIND OF BLUE</text>` +
      `<text x="28" y="274" fill="#cbd5e1" font-family="monospace" font-size="10">CL 1355 · 24-BIT / 192 KHZ STEREO</text>` +
      `</svg>`,
  ),
  aja: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#101012"/>` +
      `<rect x="232" y="0" width="28" height="300" fill="#a82028"/>` +
      `<rect x="228" y="0" width="2" height="300" fill="#d9b25f" opacity="0.85"/>` +
      `<circle cx="136" cy="158" r="72" fill="none" stroke="#d9b25f" stroke-width="2.2"/>` +
      `<path d="M84 202 Q136 88 188 202" fill="none" stroke="#f5efe6" stroke-width="2.6"/>` +
      `<circle cx="136" cy="136" r="14" fill="#a82028"/>` +
      `<circle cx="150" cy="150" r="126" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.08"/>` +
      `<text x="24" y="48" fill="#f5efe6" font-family="sans-serif" font-size="22" font-weight="700" letter-spacing="3">STEELY DAN</text>` +
      `<text x="24" y="74" fill="#d9b25f" font-family="serif" font-size="20" font-style="italic" letter-spacing="4">Aja</text>` +
      `<text x="24" y="272" fill="#9ca3af" font-family="monospace" font-size="10">AB-1006 · 24-BIT / 96 KHZ MASTER</text>` +
      `</svg>`,
  ),
  villageVanguard: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<defs><radialGradient id="vv" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="#8c5424"/><stop offset="55%" stop-color="#3b2314"/><stop offset="100%" stop-color="#190e08"/></radialGradient></defs>` +
      `<rect width="300" height="300" fill="url(#vv)"/>` +
      `<rect x="14" y="14" width="272" height="272" fill="none" stroke="#e9ba76" stroke-width="1.5" opacity="0.45"/>` +
      `<circle cx="150" cy="126" r="54" fill="none" stroke="#f7c873" stroke-width="1.8" opacity="0.7"/>` +
      `<rect x="52" y="168" width="196" height="44" rx="2" fill="#f5ebd8" opacity="0.92"/>` +
      `<rect x="74" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<rect x="98" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<rect x="134" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<rect x="158" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<rect x="182" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<rect x="218" y="168" width="12" height="26" fill="#1c120c"/>` +
      `<text x="26" y="48" fill="#f7e7ce" font-family="sans-serif" font-size="19" font-weight="700" letter-spacing="1.5">BILL EVANS TRIO</text>` +
      `<text x="26" y="72" fill="#f7c873" font-family="sans-serif" font-size="13" letter-spacing="1.5">SUNDAY AT THE VILLAGE VANGUARD</text>` +
      `<text x="26" y="270" fill="#d9b482" font-family="monospace" font-size="10">RLP 9376 · LIVE 24-BIT / 192 KHZ</text>` +
      `</svg>`,
  ),
  wishYouWereHere: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<defs><linearGradient id="wy" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c8d0d8"/><stop offset="52%" stop-color="#8b95a0"/><stop offset="53%" stop-color="#2c3138"/><stop offset="100%" stop-color="#171a1f"/></linearGradient></defs>` +
      `<rect width="300" height="300" fill="url(#wy)"/>` +
      `<rect x="22" y="22" width="256" height="256" fill="none" stroke="#f8fafc" stroke-width="6"/>` +
      `<line x1="22" y1="158" x2="278" y2="158" stroke="#f59e0b" stroke-width="2.5"/>` +
      `<polygon points="150,76 206,158 94,158" fill="#1e242c" stroke="#f59e0b" stroke-width="2"/>` +
      `<circle cx="150" cy="134" r="14" fill="#ef4444" opacity="0.9"/>` +
      `<text x="36" y="56" fill="#14181f" font-family="sans-serif" font-size="18" font-weight="700" letter-spacing="2.5">PINK FLOYD</text>` +
      `<text x="36" y="238" fill="#f1f5f9" font-family="sans-serif" font-size="14" font-weight="600" letter-spacing="2">WISH YOU WERE HERE</text>` +
      `<text x="36" y="258" fill="#cbd5e1" font-family="monospace" font-size="10">SHVL 814 · 24-BIT / 96 KHZ FLAC</text>` +
      `</svg>`,
  ),
  rumours: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#e9dfc9"/>` +
      `<rect x="16" y="16" width="268" height="268" fill="none" stroke="#5c4632" stroke-width="2"/>` +
      `<rect x="22" y="22" width="256" height="256" fill="none" stroke="#8a6c4b" stroke-width="1"/>` +
      `<ellipse cx="150" cy="154" rx="64" ry="74" fill="#d8c9ac" stroke="#5c4632" stroke-width="2.5"/>` +
      `<circle cx="150" cy="136" r="18" fill="none" stroke="#5c4632" stroke-width="2"/>` +
      `<path d="M126 196 L150 144 L174 196 Z" fill="#5c4632" opacity="0.82"/>` +
      `<text x="150" y="54" text-anchor="middle" fill="#3b2b1d" font-family="serif" font-size="21" font-weight="700" letter-spacing="3">FLEETWOOD MAC</text>` +
      `<text x="150" y="254" text-anchor="middle" fill="#5c4632" font-family="serif" font-size="18" font-style="italic" letter-spacing="4">Rumours</text>` +
      `<text x="150" y="272" text-anchor="middle" fill="#735a42" font-family="monospace" font-size="9.5">BSK 3010 · 24-BIT / 96 KHZ</text>` +
      `</svg>`,
  ),
  ram: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#0c0d10"/>` +
      `<rect x="14" y="14" width="272" height="272" fill="none" stroke="#475569" stroke-width="1.2"/>` +
      `<path d="M148 76 A64 64 0 0 0 84 140 L84 192 L148 214 Z" fill="#cbd5e1" opacity="0.9"/>` +
      `<path d="M152 76 A64 64 0 0 1 216 140 L216 192 L152 214 Z" fill="#eab308" opacity="0.9"/>` +
      `<rect x="92" y="128" width="54" height="20" rx="10" fill="#0c0d10"/>` +
      `<rect x="154" y="128" width="54" height="20" rx="10" fill="#0c0d10"/>` +
      `<line x1="150" y1="68" x2="150" y2="222" stroke="#0c0d10" stroke-width="4"/>` +
      `<text x="150" y="48" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="18" font-weight="700" letter-spacing="4">DAFT PUNK</text>` +
      `<text x="150" y="248" text-anchor="middle" fill="#eab308" font-family="sans-serif" font-size="12" font-weight="600" letter-spacing="2.2">RANDOM ACCESS MEMORIES</text>` +
      `<text x="150" y="268" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9.5">88883716861 · 24-BIT / 88.2 KHZ</text>` +
      `</svg>`,
  ),
  tunerBlue: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#0a1929"/>` +
      `<rect x="16" y="16" width="268" height="268" rx="8" fill="#0e2238" stroke="#38bdf8" stroke-width="2"/>` +
      `<line x1="36" y1="138" x2="264" y2="138" stroke="#38bdf8" stroke-width="2"/>` +
      `<line x1="36" y1="168" x2="264" y2="168" stroke="#fbbf24" stroke-width="1.5" opacity="0.7"/>` +
      `<line x1="166" y1="112" x2="166" y2="190" stroke="#f97316" stroke-width="4"/>` +
      `<text x="150" y="72" text-anchor="middle" fill="#7dd3fc" font-family="monospace" font-size="18" font-weight="bold">FM STEREO TUNER</text>` +
      `<text x="150" y="242" text-anchor="middle" fill="#e0f2fe" font-family="monospace" font-size="13">88 · 94 · 100 · 104 · 108 MHZ</text>` +
      `</svg>`,
  ),
  tunerAmber: svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="#18120c"/>` +
      `<rect x="16" y="16" width="268" height="268" rx="8" fill="#231a10" stroke="#f59e0b" stroke-width="2"/>` +
      `<path d="M56 184 A96 96 0 0 1 244 184" fill="none" stroke="#fbbf24" stroke-width="3"/>` +
      `<line x1="150" y1="204" x2="206" y2="112" stroke="#ef4444" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="150" cy="204" r="9" fill="#d4d8de"/>` +
      `<text x="150" y="72" text-anchor="middle" fill="#fde68a" font-family="monospace" font-size="17" font-weight="bold">LOSSLESS RELAY</text>` +
      `<text x="150" y="252" text-anchor="middle" fill="#fbbf24" font-family="monospace" font-size="12">FLAC 16-BIT / 44.1 KHZ</text>` +
      `</svg>`,
  ),
};

function makeTrack(input: {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  genre: string;
  year: number;
  trackNumber: number;
  duration: number;
  artworkUrl: string;
  type?: string;
  bitrate?: string;
  sampleRate?: number;
  sampleSize?: number;
  remote?: boolean;
  url?: string;
}): Track {
  const type = input.type ?? 'flc';
  const bitrate = input.bitrate ?? '2940kbps';
  const sampleRate = input.sampleRate ?? 96000;
  const sampleSize = input.sampleSize ?? 24;
  return {
    id: input.id,
    title: input.title,
    artist: input.artist,
    artistId: input.artistId,
    album: input.album,
    albumId: input.albumId,
    genre: input.genre,
    year: input.year,
    trackNumber: input.trackNumber,
    discNumber: 1,
    duration: input.duration,
    coverId: input.albumId,
    artworkUrl: input.artworkUrl,
    type,
    bitrate,
    sampleRate,
    sampleSize,
    remote: input.remote ?? false,
    url: input.url ?? `file:///audiophile/masters/${input.albumId}/${input.id}.${type}`,
    telemetry: buildAudioTelemetry({
      type,
      bitrate,
      sampleRate,
      sampleSize,
      duration: input.duration,
      remote: input.remote,
    }),
  };
}

const DEMO_ALBUMS: Album[] = [
  {
    id: 'alb-1',
    title: 'Kind of Blue',
    artist: 'Miles Davis',
    artistId: 'art-1',
    year: 1959,
    artworkTrackId: 'alb-1',
    artworkUrl: COVERS.kindOfBlue,
    trackCount: 4,
  },
  {
    id: 'alb-2',
    title: 'Aja',
    artist: 'Steely Dan',
    artistId: 'art-2',
    year: 1977,
    artworkTrackId: 'alb-2',
    artworkUrl: COVERS.aja,
    trackCount: 4,
  },
  {
    id: 'alb-3',
    title: 'Sunday at the Village Vanguard',
    artist: 'Bill Evans Trio',
    artistId: 'art-3',
    year: 1961,
    artworkTrackId: 'alb-3',
    artworkUrl: COVERS.villageVanguard,
    trackCount: 4,
  },
  {
    id: 'alb-4',
    title: 'Wish You Were Here',
    artist: 'Pink Floyd',
    artistId: 'art-4',
    year: 1975,
    artworkTrackId: 'alb-4',
    artworkUrl: COVERS.wishYouWereHere,
    trackCount: 3,
  },
  {
    id: 'alb-5',
    title: 'Rumours',
    artist: 'Fleetwood Mac',
    artistId: 'art-5',
    year: 1977,
    artworkTrackId: 'alb-5',
    artworkUrl: COVERS.rumours,
    trackCount: 4,
  },
  {
    id: 'alb-6',
    title: 'Random Access Memories',
    artist: 'Daft Punk',
    artistId: 'art-6',
    year: 2013,
    artworkTrackId: 'alb-6',
    artworkUrl: COVERS.ram,
    trackCount: 4,
  },
];

const DEMO_ARTISTS: Artist[] = [
  { id: 'art-1', name: 'Miles Davis', albumCount: 1 },
  { id: 'art-2', name: 'Steely Dan', albumCount: 1 },
  { id: 'art-3', name: 'Bill Evans Trio', albumCount: 1 },
  { id: 'art-4', name: 'Pink Floyd', albumCount: 1 },
  { id: 'art-5', name: 'Fleetwood Mac', albumCount: 1 },
  { id: 'art-6', name: 'Daft Punk', albumCount: 1 },
];

const DEMO_GENRES: Genre[] = [
  { id: 'gen-1', name: 'Jazz', albumCount: 2 },
  { id: 'gen-2', name: 'Jazz Rock', albumCount: 1 },
  { id: 'gen-3', name: 'Progressive Rock', albumCount: 1 },
  { id: 'gen-4', name: 'Classic Rock', albumCount: 1 },
  { id: 'gen-5', name: 'Electronic', albumCount: 1 },
];

const DEMO_TRACKS: Track[] = [
  // Miles Davis — Kind of Blue (24/192 FLAC)
  makeTrack({
    id: 'trk-101',
    title: 'So What',
    artist: 'Miles Davis',
    artistId: 'art-1',
    album: 'Kind of Blue',
    albumId: 'alb-1',
    genre: 'Jazz',
    year: 1959,
    trackNumber: 1,
    duration: 562,
    artworkUrl: COVERS.kindOfBlue,
    bitrate: '5140kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-102',
    title: 'Freddie Freeloader',
    artist: 'Miles Davis',
    artistId: 'art-1',
    album: 'Kind of Blue',
    albumId: 'alb-1',
    genre: 'Jazz',
    year: 1959,
    trackNumber: 2,
    duration: 586,
    artworkUrl: COVERS.kindOfBlue,
    bitrate: '4980kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-103',
    title: 'Blue in Green',
    artist: 'Miles Davis',
    artistId: 'art-1',
    album: 'Kind of Blue',
    albumId: 'alb-1',
    genre: 'Jazz',
    year: 1959,
    trackNumber: 3,
    duration: 337,
    artworkUrl: COVERS.kindOfBlue,
    bitrate: '4710kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-104',
    title: 'All Blues',
    artist: 'Miles Davis',
    artistId: 'art-1',
    album: 'Kind of Blue',
    albumId: 'alb-1',
    genre: 'Jazz',
    year: 1959,
    trackNumber: 4,
    duration: 693,
    artworkUrl: COVERS.kindOfBlue,
    bitrate: '5060kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),

  // Steely Dan — Aja (24/96 FLAC)
  makeTrack({
    id: 'trk-201',
    title: 'Black Cow',
    artist: 'Steely Dan',
    artistId: 'art-2',
    album: 'Aja',
    albumId: 'alb-2',
    genre: 'Jazz Rock',
    year: 1977,
    trackNumber: 1,
    duration: 310,
    artworkUrl: COVERS.aja,
    bitrate: '3040kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-202',
    title: 'Aja',
    artist: 'Steely Dan',
    artistId: 'art-2',
    album: 'Aja',
    albumId: 'alb-2',
    genre: 'Jazz Rock',
    year: 1977,
    trackNumber: 2,
    duration: 479,
    artworkUrl: COVERS.aja,
    bitrate: '3180kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-203',
    title: 'Deacon Blues',
    artist: 'Steely Dan',
    artistId: 'art-2',
    album: 'Aja',
    albumId: 'alb-2',
    genre: 'Jazz Rock',
    year: 1977,
    trackNumber: 3,
    duration: 457,
    artworkUrl: COVERS.aja,
    bitrate: '2990kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-204',
    title: 'Peg',
    artist: 'Steely Dan',
    artistId: 'art-2',
    album: 'Aja',
    albumId: 'alb-2',
    genre: 'Jazz Rock',
    year: 1977,
    trackNumber: 4,
    duration: 237,
    artworkUrl: COVERS.aja,
    bitrate: '3110kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),

  // Bill Evans Trio — Sunday at the Village Vanguard (24/192 FLAC)
  makeTrack({
    id: 'trk-301',
    title: "Gloria's Step (Take 2)",
    artist: 'Bill Evans Trio',
    artistId: 'art-3',
    album: 'Sunday at the Village Vanguard',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 1961,
    trackNumber: 1,
    duration: 369,
    artworkUrl: COVERS.villageVanguard,
    bitrate: '4860kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-302',
    title: "My Man's Gone Now",
    artist: 'Bill Evans Trio',
    artistId: 'art-3',
    album: 'Sunday at the Village Vanguard',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 1961,
    trackNumber: 2,
    duration: 381,
    artworkUrl: COVERS.villageVanguard,
    bitrate: '4740kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-303',
    title: 'Solar',
    artist: 'Bill Evans Trio',
    artistId: 'art-3',
    album: 'Sunday at the Village Vanguard',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 1961,
    trackNumber: 3,
    duration: 536,
    artworkUrl: COVERS.villageVanguard,
    bitrate: '4910kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-304',
    title: 'Alice in Wonderland (Take 2)',
    artist: 'Bill Evans Trio',
    artistId: 'art-3',
    album: 'Sunday at the Village Vanguard',
    albumId: 'alb-3',
    genre: 'Jazz',
    year: 1961,
    trackNumber: 4,
    duration: 514,
    artworkUrl: COVERS.villageVanguard,
    bitrate: '4820kbps',
    sampleRate: 192000,
    sampleSize: 24,
  }),

  // Pink Floyd — Wish You Were Here (24/96 FLAC)
  makeTrack({
    id: 'trk-401',
    title: 'Shine On You Crazy Diamond (Pts. I-V)',
    artist: 'Pink Floyd',
    artistId: 'art-4',
    album: 'Wish You Were Here',
    albumId: 'alb-4',
    genre: 'Progressive Rock',
    year: 1975,
    trackNumber: 1,
    duration: 811,
    artworkUrl: COVERS.wishYouWereHere,
    bitrate: '2940kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-402',
    title: 'Welcome to the Machine',
    artist: 'Pink Floyd',
    artistId: 'art-4',
    album: 'Wish You Were Here',
    albumId: 'alb-4',
    genre: 'Progressive Rock',
    year: 1975,
    trackNumber: 2,
    duration: 447,
    artworkUrl: COVERS.wishYouWereHere,
    bitrate: '2860kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-403',
    title: 'Wish You Were Here',
    artist: 'Pink Floyd',
    artistId: 'art-4',
    album: 'Wish You Were Here',
    albumId: 'alb-4',
    genre: 'Progressive Rock',
    year: 1975,
    trackNumber: 3,
    duration: 334,
    artworkUrl: COVERS.wishYouWereHere,
    bitrate: '2790kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),

  // Fleetwood Mac — Rumours (24/96 FLAC)
  makeTrack({
    id: 'trk-501',
    title: 'Second Hand News',
    artist: 'Fleetwood Mac',
    artistId: 'art-5',
    album: 'Rumours',
    albumId: 'alb-5',
    genre: 'Classic Rock',
    year: 1977,
    trackNumber: 1,
    duration: 176,
    artworkUrl: COVERS.rumours,
    bitrate: '3080kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-502',
    title: 'Dreams',
    artist: 'Fleetwood Mac',
    artistId: 'art-5',
    album: 'Rumours',
    albumId: 'alb-5',
    genre: 'Classic Rock',
    year: 1977,
    trackNumber: 2,
    duration: 257,
    artworkUrl: COVERS.rumours,
    bitrate: '2920kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-503',
    title: 'The Chain',
    artist: 'Fleetwood Mac',
    artistId: 'art-5',
    album: 'Rumours',
    albumId: 'alb-5',
    genre: 'Classic Rock',
    year: 1977,
    trackNumber: 3,
    duration: 270,
    artworkUrl: COVERS.rumours,
    bitrate: '3140kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-504',
    title: 'Gold Dust Woman',
    artist: 'Fleetwood Mac',
    artistId: 'art-5',
    album: 'Rumours',
    albumId: 'alb-5',
    genre: 'Classic Rock',
    year: 1977,
    trackNumber: 4,
    duration: 296,
    artworkUrl: COVERS.rumours,
    bitrate: '2970kbps',
    sampleRate: 96000,
    sampleSize: 24,
  }),

  // Daft Punk — Random Access Memories (24/88.2 FLAC)
  makeTrack({
    id: 'trk-601',
    title: 'Give Life Back to Music',
    artist: 'Daft Punk',
    artistId: 'art-6',
    album: 'Random Access Memories',
    albumId: 'alb-6',
    genre: 'Electronic',
    year: 2013,
    trackNumber: 1,
    duration: 274,
    artworkUrl: COVERS.ram,
    bitrate: '2840kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-602',
    title: 'Giorgio by Moroder',
    artist: 'Daft Punk',
    artistId: 'art-6',
    album: 'Random Access Memories',
    albumId: 'alb-6',
    genre: 'Electronic',
    year: 2013,
    trackNumber: 2,
    duration: 544,
    artworkUrl: COVERS.ram,
    bitrate: '2790kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-603',
    title: 'Instant Crush',
    artist: 'Daft Punk',
    artistId: 'art-6',
    album: 'Random Access Memories',
    albumId: 'alb-6',
    genre: 'Electronic',
    year: 2013,
    trackNumber: 3,
    duration: 337,
    artworkUrl: COVERS.ram,
    bitrate: '2710kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
  makeTrack({
    id: 'trk-604',
    title: 'Touch',
    artist: 'Daft Punk',
    artistId: 'art-6',
    album: 'Random Access Memories',
    albumId: 'alb-6',
    genre: 'Electronic',
    year: 2013,
    trackNumber: 4,
    duration: 498,
    artworkUrl: COVERS.ram,
    bitrate: '2680kbps',
    sampleRate: 88200,
    sampleSize: 24,
  }),
];

interface DemoPlaylistRecord {
  id: string;
  name: string;
  trackIds: string[];
}

interface DemoPlayerState {
  player: Player;
  queue: Track[];
  curIndex: number;
  time: number;
  shuffle: ShuffleMode;
  repeat: RepeatMode;
  sleepUntilMs: number | null;
  updatedAt: number;
  audioPrefs: PlayerAudioPrefs;
}

function reindexTracks(tracks: Track[]): Track[] {
  return tracks.map((t, idx) => ({ ...t, playlistIndex: idx }));
}

function normId(id: string): string {
  return id.trim().toLowerCase();
}

/**
 * Fully interactive offline Audiophile Vintage Hi-Fi Simulation Core implementing `LmsApi`.
 * Activated ONLY when explicitly requested via `?demo=1` or user toggle; live same-origin
 * `/jsonrpc.js` is ALWAYS the default.
 */
export class DemoLmsApi implements LmsApi {
  private readonly states = new Map<string, DemoPlayerState>();
  private rootFavorites: Favorite[] = [
    {
      id: 'fav-folder-1',
      name: 'Lossless Radio Presets',
      type: 'link',
      image: COVERS.tunerBlue,
      hasItems: true,
      isAudio: false,
    },
    {
      id: 'fav-2',
      name: 'Kind of Blue (24/192 Master) — Miles Davis',
      type: 'playlist',
      image: COVERS.kindOfBlue,
      hasItems: false,
      isAudio: true,
      url: 'db:album.title=Kind%20of%20Blue',
    },
    {
      id: 'fav-3',
      name: 'Deacon Blues — Steely Dan',
      type: 'audio',
      image: COVERS.aja,
      hasItems: false,
      isAudio: true,
      url: 'file:///audiophile/masters/alb-2/trk-203.flc',
    },
  ];
  private radioFolderFavorites: Favorite[] = [
    {
      id: 'fav-1.1',
      name: 'Radio Paradise — Main Mix (FLAC)',
      type: 'audio',
      image: COVERS.tunerAmber,
      hasItems: false,
      isAudio: true,
      url: 'https://stream.radioparadise.com/flac',
    },
    {
      id: 'fav-1.2',
      name: 'Radio Paradise — Mellow Mix (FLAC)',
      type: 'audio',
      image: COVERS.tunerAmber,
      hasItems: false,
      isAudio: true,
      url: 'https://stream.radioparadise.com/mellow-flac',
    },
    {
      id: 'fav-1.3',
      name: 'WBGO 88.3 FM — Newark Jazz',
      type: 'audio',
      image: COVERS.tunerBlue,
      hasItems: false,
      isAudio: true,
      url: 'https://wbgo.streamguys1.com/wbgo128',
    },
  ];
  private playlists: DemoPlaylistRecord[] = [
    {
      id: 'pl-1',
      name: 'Late Night Vinyl Session',
      trackIds: ['trk-101', 'trk-103', 'trk-301', 'trk-302', 'trk-203'],
    },
    {
      id: 'pl-2',
      name: '24-Bit Studio Reference',
      trackIds: ['trk-201', 'trk-202', 'trk-401', 'trk-601', 'trk-602'],
    },
    {
      id: 'pl-3',
      name: 'Warm Tube Afternoon',
      trackIds: ['trk-502', 'trk-503', 'trk-102', 'trk-304', 'trk-403'],
    },
  ];
  private rescanStartedAt: number | null = null;
  private rescanDurationMs = 9000;

  constructor() {
    const now = Date.now();
    const listeningRoomId = DEMO_INITIAL_PLAYER_ID;
    const livingRoomId = '02:19:74:00:00:02';
    const studyId = '02:19:74:00:00:03';
    const sunroomId = '02:19:74:00:00:04';

    const mainRackQueue = reindexTracks(
      ['trk-101', 'trk-102', 'trk-103', 'trk-202', 'trk-203', 'trk-301'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );
    const studyQueue = reindexTracks(
      ['trk-301', 'trk-302', 'trk-303', 'trk-602'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );
    const sunroomQueue = reindexTracks(
      ['trk-501', 'trk-502', 'trk-503', 'trk-403'].map(
        (id) => DEMO_TRACKS.find((t) => t.id === id)!,
      ),
    );

    const defaultPrefs: PlayerAudioPrefs = {
      transitionType: 0,
      transitionDuration: 5,
      replayGainMode: 2,
      syncVolume: false,
      digitalVolumeControl: true,
    };

    this.states.set(listeningRoomId, {
      player: {
        id: listeningRoomId,
        name: 'Listening Room // Main Rack',
        model: 'squeezelite',
        modelName: 'Squeezelite-JR',
        ip: '192.168.1.40',
        connected: true,
        power: true,
        isPlaying: true,
        mode: 'play',
        volume: 62,
        muted: false,
        syncMaster: null,
        syncSlaves: [livingRoomId],
        canPowerOff: true,
        firmware: '2.0.0-JR',
      },
      queue: mainRackQueue,
      curIndex: 0,
      time: 74,
      shuffle: 0,
      repeat: 2,
      sleepUntilMs: null,
      updatedAt: now,
      audioPrefs: { ...defaultPrefs },
    });

    this.states.set(livingRoomId, {
      player: {
        id: livingRoomId,
        name: 'Living Room Credenza',
        model: 'squeezelite',
        modelName: 'WiiM Pro',
        ip: '192.168.1.44',
        connected: true,
        power: true,
        isPlaying: true,
        mode: 'play',
        volume: 48,
        muted: false,
        syncMaster: listeningRoomId,
        syncSlaves: [],
        canPowerOff: true,
        firmware: '4.8.631',
      },
      queue: mainRackQueue.map((t) => ({ ...t })),
      curIndex: 0,
      time: 74,
      shuffle: 0,
      repeat: 2,
      sleepUntilMs: null,
      updatedAt: now,
      audioPrefs: { ...defaultPrefs },
    });

    this.states.set(studyId, {
      player: {
        id: studyId,
        name: 'Study Nearfields',
        model: 'squeezelite',
        modelName: 'piCorePlayer',
        ip: '192.168.1.51',
        connected: true,
        power: true,
        isPlaying: false,
        mode: 'pause',
        volume: 38,
        muted: false,
        syncMaster: null,
        syncSlaves: [],
        canPowerOff: true,
        firmware: '9.0.0-pCP',
      },
      queue: studyQueue,
      curIndex: 0,
      time: 112,
      shuffle: 0,
      repeat: 0,
      sleepUntilMs: null,
      updatedAt: now,
      audioPrefs: { ...defaultPrefs },
    });

    this.states.set(sunroomId, {
      player: {
        id: sunroomId,
        name: 'Sunroom Monitors',
        model: 'fab4',
        modelName: 'Squeezebox Touch',
        ip: '192.168.1.58',
        connected: true,
        power: false,
        isPlaying: false,
        mode: 'stop',
        volume: 54,
        muted: false,
        syncMaster: null,
        syncSlaves: [],
        canPowerOff: true,
        firmware: '7.8.0-r16754',
      },
      queue: sunroomQueue,
      curIndex: 1,
      time: 0,
      shuffle: 1,
      repeat: 0,
      sleepUntilMs: null,
      updatedAt: now,
      audioPrefs: { ...defaultPrefs },
    });
  }

  private getState(playerId: string): DemoPlayerState {
    const direct = this.states.get(playerId);
    if (direct) return direct;
    const match = Array.from(this.states.values()).find(
      (s) => normId(s.player.id) === normId(playerId),
    );
    if (match) return match;
    const first = Array.from(this.states.values())[0];
    if (!first) {
      throw new Error(`Demo player not found: ${playerId}`);
    }
    return first;
  }

  private getGroupPeers(state: DemoPlayerState): DemoPlayerState[] {
    const masterId = state.player.syncMaster ?? state.player.id;
    const master = this.getState(masterId);
    const peers = [master];
    for (const slaveId of master.player.syncSlaves) {
      const slave = this.states.get(slaveId);
      if (slave && slave.player.id !== master.player.id) {
        peers.push(slave);
      }
    }
    return peers;
  }

  private advanceSimulation(now = Date.now()): void {
    for (const state of this.states.values()) {
      if (state.sleepUntilMs !== null && now >= state.sleepUntilMs) {
        state.sleepUntilMs = null;
        state.player.mode = 'stop';
        state.player.isPlaying = false;
        state.player.power = false;
        state.time = 0;
        state.updatedAt = now;
        continue;
      }

      if (state.player.mode !== 'play') {
        state.updatedAt = now;
        continue;
      }

      const elapsed = Math.max(0, (now - state.updatedAt) / 1000);
      state.updatedAt = now;
      if (elapsed <= 0) continue;

      const curTrack = state.queue[state.curIndex];
      if (!curTrack) {
        state.player.mode = 'stop';
        state.player.isPlaying = false;
        state.time = 0;
        continue;
      }

      if (curTrack.duration <= 0) {
        state.time += elapsed;
        continue;
      }

      state.time += elapsed;
      while (state.time >= curTrack.duration) {
        if (state.repeat === 1) {
          state.time -= curTrack.duration;
          break;
        }
        if (state.curIndex + 1 < state.queue.length) {
          state.time -= curTrack.duration;
          state.curIndex += 1;
          const nextTrack = state.queue[state.curIndex];
          if (!nextTrack || nextTrack.duration <= 0) break;
        } else if (state.repeat === 2 && state.queue.length > 0) {
          state.time = 0;
          state.curIndex = 0;
          break;
        } else {
          state.time = 0;
          state.player.mode = 'stop';
          state.player.isPlaying = false;
          break;
        }
      }
    }
  }

  private applyToSyncGroup(
    playerId: string,
    mutator: (member: DemoPlayerState, now: number) => void,
  ): void {
    const now = Date.now();
    this.advanceSimulation(now);
    const target = this.getState(playerId);
    const peers = this.getGroupPeers(target);
    for (const peer of peers) {
      mutator(peer, now);
      peer.updatedAt = now;
    }
  }

  private computeRescanProgress(now = Date.now()): RescanProgress {
    if (this.rescanStartedAt === null) {
      return { rescanning: false, steps: [] };
    }
    const elapsed = now - this.rescanStartedAt;
    if (elapsed >= this.rescanDurationMs) {
      this.rescanStartedAt = null;
      return { rescanning: false, totalTime: '00:00:09', steps: [] };
    }
    const pct = Math.min(99, Math.floor((elapsed / this.rescanDurationMs) * 100));
    const step1 = Math.min(100, pct * 3);
    const step2 = pct < 33 ? 0 : Math.min(100, (pct - 33) * 3);
    const step3 = pct < 66 ? 0 : Math.min(100, (pct - 66) * 3);
    const activeStep =
      step1 < 100 ? 'discovering_files' : step2 < 100 ? 'directory' : 'artwork';
    return {
      rescanning: true,
      totalTime: `00:00:${String(Math.floor(elapsed / 1000)).padStart(2, '0')}`,
      activeStep,
      percent: pct,
      steps: [
        { name: 'discovering_files', progress: step1 },
        { name: 'directory', progress: step2 },
        { name: 'artwork', progress: step3 },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // Server & Players
  // --------------------------------------------------------------------------

  async getServerStatus(): Promise<ServerStatus> {
    const now = Date.now();
    this.advanceSimulation(now);
    const rescan = this.computeRescanProgress(now);
    const totalDuration = DEMO_TRACKS.reduce((sum, t) => sum + t.duration, 0);

    return {
      serverName: 'Silverface Hi-Fi // Demo Bench',
      serverVersion: '9.0.2-HIFI-SIM',
      serverUuid: 'silverface-hifi-reference-demo',
      ip: '192.168.1.10',
      httpPort: 9000,
      libraryStats: {
        totalTracks: DEMO_TRACKS.length,
        totalAlbums: DEMO_ALBUMS.length,
        totalArtists: DEMO_ARTISTS.length,
        totalGenres: DEMO_GENRES.length,
        totalDuration,
        scanning: rescan.rescanning,
        ...(rescan.rescanning && rescan.activeStep
          ? { scanProgress: `${rescan.activeStep} (${rescan.percent ?? 0}%)` }
          : {}),
      },
      players: Array.from(this.states.values()).map((s) => ({
        ...s.player,
        syncSlaves: [...s.player.syncSlaves],
      })),
      ...(rescan.rescanning ? { rescanProgress: rescan } : {}),
      updatedAt: now,
    };
  }

  async getPlayers(): Promise<Player[]> {
    const s = await this.getServerStatus();
    return s.players;
  }

  async getPlayerStatus(playerId: string, queueLimit = 100): Promise<PlaybackStatus> {
    const now = Date.now();
    this.advanceSimulation(now);
    const st = this.getState(playerId);
    const currentTrack = st.queue[st.curIndex] ?? null;
    const syncedWith = this.getGroupPeers(st)
      .map((p) => p.player.id)
      .filter((id) => id !== st.player.id);
    const sleepRemainingSec =
      st.sleepUntilMs !== null ? Math.max(0, Math.round((st.sleepUntilMs - now) / 1000)) : 0;

    const windowStart = computeQueueWindowStart(st.curIndex, st.queue.length, queueLimit);
    const queueWindow = st.queue
      .slice(windowStart, windowStart + queueLimit)
      .map((t) => ({ ...t }));

    return {
      playerId: st.player.id,
      playerName: st.player.name,
      power: st.player.power,
      mode: st.player.mode,
      time: st.time,
      duration: currentTrack?.duration ?? 0,
      volume: st.player.volume,
      muted: st.player.muted,
      shuffle: st.shuffle,
      repeat: st.repeat,
      playlistTracks: st.queue.length,
      playlistCurIndex: currentTrack ? st.curIndex : -1,
      queueWindowStart: windowStart,
      currentTrack: currentTrack ? { ...currentTrack } : null,
      queue: queueWindow,
      syncedWith,
      syncMaster: st.player.syncMaster,
      syncSlaves: [...st.player.syncSlaves],
      rate: st.player.mode === 'play' ? 1 : 0,
      isRemote: Boolean(currentTrack?.remote),
      currentTitle: currentTrack?.remote ? currentTrack.title : undefined,
      sleepRemainingSec,
      updatedAt: now,
    };
  }

  async getQueueSlice(playerId: string, start: number, limit = 100): Promise<Track[]> {
    const st = this.getState(playerId);
    const safeStart = Math.max(0, Math.floor(start));
    const safeLimit = Math.max(1, Math.floor(limit));
    return st.queue.slice(safeStart, safeStart + safeLimit).map((t) => ({ ...t }));
  }

  async getRescanProgress(): Promise<RescanProgress> {
    return this.computeRescanProgress(Date.now());
  }

  async triggerRescan(_mode: 'rescan' | 'wipecache' = 'rescan'): Promise<void> {
    this.rescanStartedAt = Date.now();
  }

  async abortRescan(): Promise<void> {
    this.rescanStartedAt = null;
  }

  // --------------------------------------------------------------------------
  // Transport & Player Controls
  // --------------------------------------------------------------------------

  async playbackControl(playerId: string, action: PlaybackAction): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (action === 'play') {
        st.player.power = true;
        st.player.mode = st.queue.length > 0 ? 'play' : 'stop';
        st.player.isPlaying = st.player.mode === 'play';
      } else if (action === 'pause') {
        st.player.mode = 'pause';
        st.player.isPlaying = false;
      } else if (action === 'toggle') {
        if (st.player.mode === 'play') {
          st.player.mode = 'pause';
          st.player.isPlaying = false;
        } else if (st.queue.length > 0) {
          st.player.power = true;
          st.player.mode = 'play';
          st.player.isPlaying = true;
        }
      } else if (action === 'stop') {
        st.player.mode = 'stop';
        st.player.isPlaying = false;
        st.time = 0;
      } else if (action === 'next' && st.queue.length > 0) {
        if (st.curIndex + 1 < st.queue.length) {
          st.curIndex += 1;
        } else if (st.repeat === 2) {
          st.curIndex = 0;
        }
        st.time = 0;
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      } else if (action === 'prev' && st.queue.length > 0) {
        if (st.time > 4) {
          st.time = 0;
        } else if (st.curIndex > 0) {
          st.curIndex -= 1;
          st.time = 0;
        } else if (st.repeat === 2) {
          st.curIndex = st.queue.length - 1;
          st.time = 0;
        } else {
          st.time = 0;
        }
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      }
    });
  }

  async seek(playerId: string, seconds: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      const dur = st.queue[st.curIndex]?.duration ?? 0;
      const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
      st.time = dur > 0 ? Math.min(dur, target) : target;
    });
  }

  async setVolume(playerId: string, volume: number): Promise<void> {
    const st = this.getState(playerId);
    const clamped = Math.min(100, Math.max(0, Math.round(volume)));
    st.player.volume = clamped;
    if (clamped > 0 && st.player.muted) {
      st.player.muted = false;
    }
  }

  async adjustVolume(playerId: string, delta: number): Promise<void> {
    const st = this.getState(playerId);
    await this.setVolume(playerId, st.player.volume + Math.round(delta));
  }

  async setMute(playerId: string, muted: boolean | 'toggle'): Promise<void> {
    const st = this.getState(playerId);
    st.player.muted = muted === 'toggle' ? !st.player.muted : muted;
  }

  async setPower(playerId: string, power: boolean): Promise<void> {
    const st = this.getState(playerId);
    st.player.power = power;
    if (!power) {
      st.player.mode = 'stop';
      st.player.isPlaying = false;
    }
  }

  async setShuffle(playerId: string, mode: ShuffleMode): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.shuffle = mode;
    });
  }

  async setRepeat(playerId: string, mode: RepeatMode): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.repeat = mode;
    });
  }

  async setSleepTimer(playerId: string, seconds: number): Promise<void> {
    const clamped = Math.max(0, Math.floor(seconds));
    const st = this.getState(playerId);
    st.sleepUntilMs = clamped > 0 ? Date.now() + clamped * 1000 : null;
  }

  async renamePlayer(playerId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    const st = this.getState(playerId);
    st.player.name = trimmed;
  }

  async getPlayerAudioPrefs(playerId: string): Promise<PlayerAudioPrefs> {
    return { ...this.getState(playerId).audioPrefs };
  }

  async setPlayerAudioPrefs(
    playerId: string,
    patch: Partial<PlayerAudioPrefs>,
  ): Promise<PlayerAudioPrefs> {
    const st = this.getState(playerId);
    st.audioPrefs = { ...st.audioPrefs, ...patch };
    return { ...st.audioPrefs };
  }

  // --------------------------------------------------------------------------
  // Multi-Room Sync
  // --------------------------------------------------------------------------

  async syncPlayers(leaderPlayerId: string, joiningPlayerId: string): Promise<void> {
    const now = Date.now();
    this.advanceSimulation(now);
    const leader = this.getState(leaderPlayerId);
    const joining = this.getState(joiningPlayerId);
    if (leader.player.id === joining.player.id) return;

    await this.unsyncPlayer(joining.player.id);

    const rootMaster = leader.player.syncMaster
      ? this.getState(leader.player.syncMaster)
      : leader;

    if (!rootMaster.player.syncSlaves.includes(joining.player.id)) {
      rootMaster.player.syncSlaves.push(joining.player.id);
    }
    joining.player.syncMaster = rootMaster.player.id;
    joining.player.syncSlaves = [];

    // Mirror leader's queue and playback state onto joining speaker zone
    joining.queue = rootMaster.queue.map((t) => ({ ...t }));
    joining.curIndex = rootMaster.curIndex;
    joining.time = rootMaster.time;
    joining.shuffle = rootMaster.shuffle;
    joining.repeat = rootMaster.repeat;
    joining.player.power = rootMaster.player.power || rootMaster.player.isPlaying;
    joining.player.mode = rootMaster.player.mode;
    joining.player.isPlaying = rootMaster.player.isPlaying;
    joining.updatedAt = now;
  }

  async unsyncPlayer(playerId: string): Promise<void> {
    const target = this.getState(playerId);

    if (target.player.syncMaster) {
      const master = this.getState(target.player.syncMaster);
      master.player.syncSlaves = master.player.syncSlaves.filter(
        (id) => normId(id) !== normId(target.player.id),
      );
      target.player.syncMaster = null;
    }

    if (target.player.syncSlaves.length > 0) {
      const remaining = target.player.syncSlaves
        .map((id) => this.states.get(id))
        .filter((s): s is DemoPlayerState => Boolean(s));
      target.player.syncSlaves = [];
      if (remaining.length > 0) {
        const newMaster = remaining[0];
        newMaster.player.syncMaster = null;
        newMaster.player.syncSlaves = remaining.slice(1).map((r) => r.player.id);
        for (const r of remaining.slice(1)) {
          r.player.syncMaster = newMaster.player.id;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Library / Record Shelf Queries
  // --------------------------------------------------------------------------

  async getAlbums(options?: AlbumQueryOptions): Promise<PagedResult<Album>> {
    let list = [...DEMO_ALBUMS];
    if (options?.artistId) {
      list = list.filter((a) => a.artistId === options.artistId);
    }
    if (options?.genreId) {
      const genre = DEMO_GENRES.find((g) => g.id === options.genreId);
      if (genre) {
        const albumIds = new Set(
          DEMO_TRACKS.filter((t) => t.genre === genre.name).map((t) => t.albumId),
        );
        list = list.filter((a) => albumIds.has(a.id));
      }
    }
    if (options?.year) {
      const targetYear = Number(options.year);
      if (Number.isFinite(targetYear)) {
        list = list.filter((a) => a.year === targetYear);
      }
    }
    if (options?.search?.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q),
      );
    }
    if (options?.sort === 'yearalbum' || options?.sort === 'new') {
      list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    } else if (options?.sort === 'artflow') {
      list.sort((a, b) => a.artist.localeCompare(b.artist));
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    const start = Math.max(0, Math.floor(options?.start ?? 0));
    const limit = Math.max(1, Math.floor(options?.limit ?? 60));
    return { items: list.slice(start, start + limit), total: list.length };
  }

  async getAlbumTracks(albumId: string): Promise<Track[]> {
    return DEMO_TRACKS.filter((t) => t.albumId === albumId)
      .sort((a, b) => (a.trackNumber ?? 0) - (b.trackNumber ?? 0))
      .map((t, idx) => ({ ...t, playlistIndex: idx }));
  }

  async getArtists(start = 0, limit = 100, search?: string): Promise<PagedResult<Artist>> {
    let list = [...DEMO_ARTISTS];
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((a) => a.name.toLowerCase().includes(q));
    }
    return { items: list.slice(start, start + limit), total: list.length };
  }

  async getGenres(start = 0, limit = 100): Promise<PagedResult<Genre>> {
    return { items: DEMO_GENRES.slice(start, start + limit), total: DEMO_GENRES.length };
  }

  async getPlaylists(start = 0, limit = 100): Promise<PagedResult<Playlist>> {
    const mapped: Playlist[] = this.playlists.map((p) => ({
      id: p.id,
      name: p.name,
      trackCount: p.trackIds.length,
    }));
    return { items: mapped.slice(start, start + limit), total: mapped.length };
  }

  async getPlaylistTracks(playlistId: string): Promise<Track[]> {
    const pl = this.playlists.find((p) => p.id === playlistId);
    if (!pl) return [];
    return pl.trackIds
      .map((id) => DEMO_TRACKS.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t))
      .map((t, idx) => ({ ...t, playlistIndex: idx }));
  }

  async getFavorites(itemId?: string): Promise<Favorite[]> {
    if (itemId === 'fav-folder-1') {
      return this.radioFolderFavorites.map((f) => ({ ...f }));
    }
    return this.rootFavorites.map((f) => ({ ...f }));
  }

  async addFavorite(
    url: string,
    title: string,
    options?: { type?: string; icon?: string },
  ): Promise<void> {
    const cleanUrl = url.trim();
    const cleanTitle = title.trim();
    if (!cleanUrl || !cleanTitle) return;
    const exists =
      this.rootFavorites.some((f) => f.url === cleanUrl) ||
      this.radioFolderFavorites.some((f) => f.url === cleanUrl);
    if (exists) return;
    this.rootFavorites = [
      ...this.rootFavorites,
      {
        id: `fav-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanTitle,
        type: options?.type ?? 'audio',
        image: options?.icon ?? COVERS.kindOfBlue,
        hasItems: false,
        isAudio: true,
        url: cleanUrl,
      },
    ];
  }

  async deleteFavorite(itemId: string): Promise<void> {
    this.rootFavorites = this.rootFavorites.filter((f) => f.id !== itemId);
    this.radioFolderFavorites = this.radioFolderFavorites.filter((f) => f.id !== itemId);
  }

  async getMusicFolder(folderId?: string): Promise<MusicFolderItem[]> {
    if (!folderId) {
      return [
        { id: 'dir-jazz', name: 'Jazz Master Tapes (24-bit / 192kHz)', type: 'folder' },
        { id: 'dir-studio', name: 'Classic Studio Pressings (24-bit / 96kHz)', type: 'folder' },
        { id: 'dir-modern', name: 'Modern Reference Masters (24-bit / 88.2kHz)', type: 'folder' },
      ];
    }
    const filterMap: Record<string, string[]> = {
      'dir-jazz': ['alb-1', 'alb-3'],
      'dir-studio': ['alb-2', 'alb-4', 'alb-5'],
      'dir-modern': ['alb-6'],
    };
    const allowed = new Set(filterMap[folderId] ?? []);
    return DEMO_TRACKS.filter((t) => allowed.has(t.albumId ?? '')).map((t) => ({
      id: t.id,
      name: `${String(t.trackNumber ?? 1).padStart(2, '0')} - ${t.artist} - ${t.title}.flac`,
      type: 'track',
      url: t.url,
    }));
  }

  async search(term: string, limit = 25): Promise<SearchResults> {
    const q = term.trim().toLowerCase();
    if (!q) return { albums: [], artists: [], tracks: [], playlists: [] };

    return {
      albums: DEMO_ALBUMS.filter(
        (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q),
      ).slice(0, limit),
      artists: DEMO_ARTISTS.filter((a) => a.name.toLowerCase().includes(q)).slice(0, limit),
      tracks: DEMO_TRACKS.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q),
      ).slice(0, limit),
      playlists: this.playlists
        .filter((p) => p.name.toLowerCase().includes(q))
        .map((p) => ({ id: p.id, name: p.name, trackCount: p.trackIds.length }))
        .slice(0, limit),
    };
  }

  // --------------------------------------------------------------------------
  // Queue & Playback Mutations
  // --------------------------------------------------------------------------

  private applyQueueTracks(
    playerId: string,
    tracks: Track[],
    cmd: QueueCommand = 'load',
    startIndex = 0,
  ): void {
    if (tracks.length === 0) return;
    this.applyToSyncGroup(playerId, (st) => {
      if (cmd === 'load' || st.queue.length === 0) {
        st.queue = reindexTracks(tracks);
        st.curIndex = Math.max(0, Math.min(tracks.length - 1, startIndex));
        st.time = 0;
        st.player.power = true;
        st.player.mode = 'play';
        st.player.isPlaying = true;
      } else if (cmd === 'insert') {
        const insertAt = Math.min(st.queue.length, Math.max(0, st.curIndex + 1));
        st.queue = reindexTracks([
          ...st.queue.slice(0, insertAt),
          ...tracks,
          ...st.queue.slice(insertAt),
        ]);
      } else {
        st.queue = reindexTracks([...st.queue, ...tracks]);
      }
    });
  }

  async queueAlbum(playerId: string, albumId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const tracks = await this.getAlbumTracks(albumId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async playAlbumFromTrack(
    playerId: string,
    albumId: string,
    trackIndex: number,
  ): Promise<void> {
    const tracks = await this.getAlbumTracks(albumId);
    this.applyQueueTracks(playerId, tracks, 'load', trackIndex);
  }

  async queueArtist(playerId: string, artistId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const tracks = DEMO_TRACKS.filter((t) => t.artistId === artistId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async queueGenre(playerId: string, genreId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const genre = DEMO_GENRES.find((g) => g.id === genreId);
    if (!genre) return;
    const tracks = DEMO_TRACKS.filter((t) => t.genre === genre.name);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async queueTrack(playerId: string, trackId: string, cmd: QueueCommand = 'load'): Promise<void> {
    const track = DEMO_TRACKS.find((t) => t.id === trackId);
    if (!track) return;
    this.applyQueueTracks(playerId, [track], cmd, 0);
  }

  async queuePlaylist(
    playerId: string,
    playlistId: string,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    const tracks = await this.getPlaylistTracks(playlistId);
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async playPlaylistFromTrack(
    playerId: string,
    playlistId: string,
    trackIndex: number,
  ): Promise<void> {
    const tracks = await this.getPlaylistTracks(playlistId);
    this.applyQueueTracks(playerId, tracks, 'load', trackIndex);
  }

  async playFavorite(
    playerId: string,
    favoriteId: string,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    if (favoriteId === 'fav-2') {
      await this.queueAlbum(playerId, 'alb-1', cmd);
      return;
    }
    if (favoriteId === 'fav-3') {
      await this.queueTrack(playerId, 'trk-203', cmd);
      return;
    }
    const found =
      this.rootFavorites.find((f) => f.id === favoriteId) ??
      this.radioFolderFavorites.find((f) => f.id === favoriteId);
    if (found?.url) {
      const matchedTrack = DEMO_TRACKS.find((t) => t.url === found.url);
      if (matchedTrack) {
        await this.queueTrack(playerId, matchedTrack.id, cmd);
        return;
      }
      if (found.url.startsWith('db:album.title=')) {
        const albumTitle = decodeURIComponent(found.url.slice('db:album.title='.length)).toLowerCase();
        const matchedAlbum = DEMO_ALBUMS.find((a) => a.title.toLowerCase() === albumTitle);
        if (matchedAlbum) {
          await this.queueAlbum(playerId, matchedAlbum.id, cmd);
          return;
        }
      }
    }

    const isJazzFm = favoriteId === 'fav-1.3';
    const isMellow = favoriteId === 'fav-1.2';
    const streamTrack = makeTrack({
      id: `stream-${favoriteId}`,
      title: isJazzFm
        ? 'WBGO 88.3 FM — Newark Jazz Radio'
        : isMellow
          ? 'Radio Paradise — Mellow Mix (FLAC)'
          : 'Radio Paradise — Main Mix (FLAC)',
      artist: isJazzFm ? 'WBGO Public Radio' : 'Radio Paradise',
      artistId: isJazzFm ? 'stream-wbgo' : 'stream-rp',
      album: isJazzFm ? 'FM STEREO TUNER' : 'LOSSLESS FLAC STREAM',
      albumId: 'stream-live',
      genre: isJazzFm ? 'Jazz' : 'Eclectic',
      year: 2026,
      trackNumber: 1,
      duration: 0,
      artworkUrl: isJazzFm ? COVERS.tunerBlue : COVERS.tunerAmber,
      type: isJazzFm ? 'mp3' : 'flc',
      bitrate: isJazzFm ? '256kbps' : '980kbps',
      sampleRate: 44100,
      sampleSize: 16,
      remote: true,
    });
    this.applyQueueTracks(playerId, [streamTrack], cmd, 0);
  }

  async playFolderItem(
    playerId: string,
    item: MusicFolderItem,
    cmd: QueueCommand = 'load',
  ): Promise<void> {
    if (item.type === 'track') {
      await this.queueTrack(playerId, item.id, cmd);
      return;
    }
    const children = await this.getMusicFolder(item.id);
    const tracks = children
      .map((c) => DEMO_TRACKS.find((t) => t.id === c.id))
      .filter((t): t is Track => Boolean(t));
    this.applyQueueTracks(playerId, tracks, cmd, 0);
  }

  async jumpToQueueIndex(playerId: string, index: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (index < 0 || index >= st.queue.length) return;
      st.curIndex = index;
      st.time = 0;
      st.player.power = true;
      st.player.mode = 'play';
      st.player.isPlaying = true;
    });
  }

  async moveQueueItem(playerId: string, fromIndex: number, toIndex: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= st.queue.length ||
        toIndex >= st.queue.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const next = [...st.queue];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      if (st.curIndex === fromIndex) {
        st.curIndex = toIndex;
      } else if (fromIndex < st.curIndex && toIndex >= st.curIndex) {
        st.curIndex -= 1;
      } else if (fromIndex > st.curIndex && toIndex <= st.curIndex) {
        st.curIndex += 1;
      }
      st.queue = reindexTracks(next);
    });
  }

  async removeQueueIndex(playerId: string, index: number): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      if (index < 0 || index >= st.queue.length) return;
      const next = st.queue.filter((_, i) => i !== index);
      st.queue = reindexTracks(next);
      if (next.length === 0) {
        st.curIndex = -1;
        st.time = 0;
        st.player.mode = 'stop';
        st.player.isPlaying = false;
      } else if (index < st.curIndex) {
        st.curIndex -= 1;
      } else if (index === st.curIndex) {
        st.curIndex = Math.min(st.curIndex, next.length - 1);
        st.time = 0;
      }
    });
  }

  async clearQueue(playerId: string): Promise<void> {
    this.applyToSyncGroup(playerId, (st) => {
      st.queue = [];
      st.curIndex = -1;
      st.time = 0;
      st.player.mode = 'stop';
      st.player.isPlaying = false;
    });
  }

  async saveQueueAsPlaylist(playerId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    const st = this.getState(playerId);
    this.playlists = [
      {
        id: `pl-${Date.now()}`,
        name: trimmed,
        trackIds: st.queue.map((t) => t.id),
      },
      ...this.playlists,
    ];
  }

  // --------------------------------------------------------------------------
  // XMLBrowser / Apps / Radios (Pyrrha, Radio Paradise, TuneIn Simulation)
  // --------------------------------------------------------------------------

  async getAppsAndRadios(): Promise<XmlBrowserItem[]> {
    return [
      {
        id: 'pyrrha',
        name: 'Pyrrha (Pandora)',
        subtitle: 'Adaptive Audiophile Stations & Seed Search',
        cmd: 'pyrrha',
        kind: 'app',
        type: 'xmlbrowser',
        icon: COVERS.tunerBlue,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
      {
        id: 'radioparadise',
        name: 'Radio Paradise (FLAC)',
        subtitle: 'Listener-Supported Lossless Mixes · 16/44.1 FLAC',
        cmd: 'radioparadise',
        kind: 'radio',
        type: 'xmlbrowser',
        icon: COVERS.tunerAmber,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
      {
        id: 'radiotime',
        name: 'TuneIn Internet Radio',
        subtitle: 'Live FM & Global Hi-Bitrate Stations',
        cmd: 'radiotime',
        kind: 'radio',
        type: 'xmlbrowser',
        icon: COVERS.tunerBlue,
        hasItems: true,
        isAudio: false,
        isSearch: false,
      },
    ];
  }

  async browseXmlBrowser(
    cmd: string,
    options?: XmlBrowserBrowseOptions,
  ): Promise<XmlBrowserPage> {
    const searchTerm = options?.searchTerm?.trim();

    if (cmd === 'pyrrha') {
      if (searchTerm) {
        return {
          cmd,
          title: `PYRRHA SEARCH // ${searchTerm.toUpperCase()}`,
          itemId: options?.itemId,
          searchTerm,
          offset: 0,
          total: 2,
          items: [
            {
              id: 'pyrrha-search-1',
              name: `${searchTerm} Radio`,
              subtitle: 'Pyrrha Instant Station · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.tunerBlue,
              hasItems: false,
              isAudio: true,
              isSearch: false,
            },
            {
              id: 'pyrrha-search-2',
              name: `${searchTerm} Deep Studio Cuts`,
              subtitle: 'Pyrrha Curated Channel · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.aja,
              hasItems: false,
              isAudio: true,
              isSearch: false,
            },
          ],
        };
      }

      return {
        cmd,
        title: 'PYRRHA // PANDORA STATIONS',
        itemId: options?.itemId,
        offset: 0,
        total: 4,
        items: [
          {
            id: 'pyrrha-search',
            name: 'Search & Create Station...',
            subtitle: 'Enter artist, album, or genre seed',
            cmd,
            kind: 'item',
            type: 'search',
            icon: COVERS.tunerBlue,
            hasItems: true,
            isAudio: false,
            isSearch: true,
            inputPrompt: 'Enter artist or genre seed for Pyrrha',
          },
            {
              id: 'pyrrha-st-1',
              name: 'Miles Davis & Bill Evans Jazz Radio',
              subtitle: 'Pyrrha Station · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.kindOfBlue,
              hasItems: false,
              isAudio: true,
              isSearch: false,
              url: 'pandora://station/miles-bill-evans',
            },
            {
              id: 'pyrrha-st-2',
              name: 'Steely Dan Studio Perfection Radio',
              subtitle: 'Pyrrha Station · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.aja,
              hasItems: false,
              isAudio: true,
              isSearch: false,
              url: 'pandora://station/steely-dan',
            },
            {
              id: 'pyrrha-st-3',
              name: 'Fleetwood Mac & 70s Analog Rock Radio',
              subtitle: 'Pyrrha Station · AAC 192kbps',
              cmd,
              kind: 'item',
              type: 'audio',
              style: 'itemplay',
              icon: COVERS.rumours,
              hasItems: false,
              isAudio: true,
              isSearch: false,
              url: 'pandora://station/fleetwood-mac',
            },
        ],
      };
    }

    if (cmd === 'radioparadise') {
      const rpMixes: XmlBrowserItem[] = [
        {
          id: 'rp-main',
          name: 'Radio Paradise — Main Mix (FLAC)',
          subtitle: 'Eclectic Rock, Jazz & Electronica · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.tunerAmber,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/flac',
        },
        {
          id: 'rp-mellow',
          name: 'Radio Paradise — Mellow Mix (FLAC)',
          subtitle: 'Warm Acoustic & Late-Night Listening · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.villageVanguard,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/mellow-flac',
        },
        {
          id: 'rp-rock',
          name: 'Radio Paradise — Rock Mix (FLAC)',
          subtitle: 'Classic & Modern Guitar Reference · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.wishYouWereHere,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/rock-flac',
        },
        {
          id: 'rp-global',
          name: 'Radio Paradise — Global Mix (FLAC)',
          subtitle: 'World Grooves & Instrumental · 16-bit/44.1kHz FLAC',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.ram,
          hasItems: false,
          isAudio: true,
          isSearch: false,
          url: 'https://stream.radioparadise.com/global-flac',
        },
      ];

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matched = rpMixes.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.subtitle ?? '').toLowerCase().includes(q),
        );
        const results =
          matched.length > 0
            ? matched
            : [
                {
                  id: 'rp-search-fallback',
                  name: `Radio Paradise — ${searchTerm} Curated Stream (FLAC)`,
                  subtitle: 'Lossless FLAC Stream · 16-bit/44.1kHz',
                  cmd,
                  kind: 'item' as const,
                  type: 'audio',
                  style: 'itemplay',
                  icon: COVERS.tunerAmber,
                  hasItems: false,
                  isAudio: true,
                  isSearch: false,
                },
              ];
        return {
          cmd,
          title: `RADIO PARADISE // ${searchTerm.toUpperCase()}`,
          itemId: options?.itemId,
          searchTerm,
          offset: 0,
          total: results.length,
          items: results,
        };
      }

      return {
        cmd,
        title: 'RADIO PARADISE // LOSSLESS FLAC MIXES',
        itemId: options?.itemId,
        offset: 0,
        total: rpMixes.length + 1,
        items: [
          {
            id: 'rp-search',
            name: 'Filter Radio Paradise Mixes...',
            subtitle: 'Search by mood or genre',
            cmd,
            kind: 'item',
            type: 'search',
            icon: COVERS.tunerAmber,
            hasItems: true,
            isAudio: false,
            isSearch: true,
            inputPrompt: 'Search Radio Paradise mixes (e.g. Mellow, Rock)',
          },
          ...rpMixes,
        ],
      };
    }

    // TuneIn / radiotime
    if (searchTerm) {
      return {
        cmd,
        title: `TUNEIN SEARCH // ${searchTerm.toUpperCase()}`,
        itemId: options?.itemId,
        searchTerm,
        offset: 0,
        total: 2,
        items: [
          {
            id: 'rt-search-1',
            name: `${searchTerm} FM — Stereo Broadcast`,
            subtitle: 'TuneIn Live Stream · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tunerBlue,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-search-2',
            name: `${searchTerm} Hi-Fi Lounge`,
            subtitle: 'TuneIn Curated Relay · 320kbps AAC',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tunerAmber,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
        ],
      };
    }

    if (options?.itemId === 'rt-jazz') {
      return {
        cmd,
        title: 'TUNEIN // AUDIOPHILE JAZZ & CLASSICAL',
        itemId: options.itemId,
        offset: 0,
        total: 3,
        items: [
          {
            id: 'rt-wbgo',
            name: 'WBGO 88.3 FM — Newark Jazz',
            subtitle: '24/7 Straight-Ahead Jazz · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.kindOfBlue,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-venice',
            name: 'Venice Classic Radio Italia',
            subtitle: 'Audiophile Symphonic & Chamber · 256kbps MP3',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.villageVanguard,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
          {
            id: 'rt-fip',
            name: 'FIP Paris — Eclectic Vinyl',
            subtitle: 'Radio France Hi-Bitrate Stream · 192kbps AAC',
            cmd,
            kind: 'item',
            type: 'audio',
            style: 'itemplay',
            icon: COVERS.tunerBlue,
            hasItems: false,
            isAudio: true,
            isSearch: false,
          },
        ],
      };
    }

    return {
      cmd,
      title: 'TUNEIN // INTERNET RADIO DIRECTORY',
      itemId: options?.itemId,
      searchTerm,
      offset: 0,
      total: 3,
      items: [
        {
          id: 'rt-search',
          name: 'Search Live Stations...',
          subtitle: 'Find FM callsigns, cities, or genres',
          cmd,
          kind: 'item',
          type: 'search',
          icon: COVERS.tunerBlue,
          hasItems: true,
          isAudio: false,
          isSearch: true,
          inputPrompt: 'Enter station callsign or genre for TuneIn',
        },
        {
          id: 'rt-jazz',
          name: 'Audiophile Jazz & Classical',
          subtitle: '3 curated live FM stereo stations',
          cmd,
          kind: 'item',
          type: 'link',
          icon: COVERS.tunerBlue,
          hasItems: true,
          isAudio: false,
          isSearch: false,
        },
        {
          id: 'rt-rp-flac',
          name: 'Radio Paradise (Main Mix FLAC)',
          subtitle: 'Lossless Listener-Supported Stream · 16-bit/44.1kHz',
          cmd,
          kind: 'item',
          type: 'audio',
          style: 'itemplay',
          icon: COVERS.tunerAmber,
          hasItems: false,
          isAudio: true,
          isSearch: false,
        },
      ],
    };
  }

  async executeXmlBrowserAction(
    playerId: string,
    item: XmlBrowserItem,
    action: XmlBrowserActionKind,
    searchTerm?: string,
  ): Promise<XmlBrowserPage | void> {
    if (action === 'go' && (item.hasItems || item.isSearch)) {
      return this.browseXmlBrowser(item.cmd, {
        playerId,
        itemId: item.kind === 'item' ? item.id : undefined,
        searchTerm,
      });
    }

    const isLosslessRadio =
      item.cmd === 'radioparadise' || item.id === 'rt-rp-flac';
    const artistLabel =
      item.cmd === 'pyrrha'
        ? 'Pyrrha / Pandora'
        : item.cmd === 'radioparadise'
          ? 'Radio Paradise'
          : 'TuneIn FM Stereo';

    const streamTrack = makeTrack({
      id: `xml-${item.cmd}-${item.id}`,
      title: item.name,
      artist: artistLabel,
      artistId: `xml-${item.cmd}`,
      album: item.subtitle ?? 'LIVE STEREO TUNER',
      albumId: `xml-alb-${item.cmd}`,
      genre: 'Radio',
      year: 2026,
      trackNumber: 1,
      duration: 0,
      artworkUrl: item.icon ?? (isLosslessRadio ? COVERS.tunerAmber : COVERS.tunerBlue),
      type: isLosslessRadio ? 'flc' : item.cmd === 'pyrrha' ? 'aac' : 'mp3',
      bitrate: isLosslessRadio ? '980kbps' : item.cmd === 'pyrrha' ? '192kbps' : '256kbps',
      sampleRate: 44100,
      sampleSize: 16,
      remote: true,
    });

    const queueCmd: QueueCommand =
      action === 'add' ? 'add' : action === 'insert' ? 'insert' : 'load';
    this.applyQueueTracks(playerId, [streamTrack], queueCmd, 0);
  }

  // --------------------------------------------------------------------------
  // Raw CLI / JSON-RPC Service Bay Simulation
  // --------------------------------------------------------------------------

  async executeRawCli(
    rawInput: string,
    options?: ParseCliOptions,
  ): Promise<RawCliExecutionResult> {
    const startedAt = Date.now();
    const parsed = parseCliCommand(rawInput, options);
    const result = await this.rawRequest<RawRecord>(parsed.playerId, parsed.command);
    return {
      playerId: parsed.playerId,
      command: parsed.command,
      result,
      durationMs: Math.max(1, Date.now() - startedAt),
    };
  }

  async rawRequest<T = RawRecord>(playerId: string, command: LmsRpcCommand): Promise<T> {
    const verb = String(command[0] ?? '').toLowerCase();
    const arg1 = String(command[1] ?? '').toLowerCase();
    const arg2 = String(command[2] ?? '');

    if (verb === 'version') {
      return { _version: '9.0.2-HIFI-SIM' } as unknown as T;
    }
    if (verb === 'serverstatus') {
      const s = await this.getServerStatus();
      return {
        version: s.serverVersion,
        uuid: s.serverUuid,
        'info total songs': s.libraryStats.totalTracks,
        'info total albums': s.libraryStats.totalAlbums,
        'info total artists': s.libraryStats.totalArtists,
        'info total genres': s.libraryStats.totalGenres,
        player_count: s.players.length,
        players_loop: s.players.map((p) => ({
          playerid: p.id,
          name: p.name,
          model: p.model,
          connected: p.connected ? 1 : 0,
          power: p.power ? 1 : 0,
          isplaying: p.isPlaying ? 1 : 0,
        })),
      } as unknown as T;
    }
    if (verb === 'players') {
      const players = await this.getPlayers();
      return { count: players.length, players_loop: players } as unknown as T;
    }
    if (verb === 'status') {
      const st = await this.getPlayerStatus(playerId || Array.from(this.states.keys())[0]);
      return {
        player_name: st.playerName,
        mode: st.mode,
        power: st.power ? 1 : 0,
        time: Number(st.time.toFixed(1)),
        duration: st.duration,
        'mixer volume': st.muted ? -st.volume : st.volume,
        playlist_tracks: st.playlistTracks,
        playlist_cur_index: st.playlistCurIndex,
        sync_master: st.syncMaster,
        sync_slaves: st.syncSlaves.join(','),
        current_track: st.currentTrack?.title ?? null,
      } as unknown as T;
    }
    if (verb === 'play' || verb === 'pause' || verb === 'stop') {
      const action: PlaybackAction =
        verb === 'play' ? 'play' : verb === 'stop' ? 'stop' : arg1 === '1' ? 'pause' : 'toggle';
      await this.playbackControl(playerId, action);
      return { ok: true, mode: this.getState(playerId).player.mode } as unknown as T;
    }
    if (verb === 'mixer' && arg1 === 'volume' && arg2) {
      if (arg2 === '?') {
        return { _volume: this.getState(playerId).player.volume } as unknown as T;
      }
      if (arg2.startsWith('+') || arg2.startsWith('-')) {
        await this.adjustVolume(playerId, Number(arg2));
      } else {
        await this.setVolume(playerId, Number(arg2));
      }
      return { _volume: this.getState(playerId).player.volume } as unknown as T;
    }
    if (verb === 'mixer' && arg1 === 'muting') {
      await this.setMute(playerId, arg2 === '1' ? true : arg2 === '0' ? false : 'toggle');
      return { _muting: this.getState(playerId).player.muted ? 1 : 0 } as unknown as T;
    }
    if (verb === 'sync' && arg1) {
      if (arg1 === '-') {
        await this.unsyncPlayer(playerId);
      } else {
        await this.syncPlayers(playerId, String(command[1]));
      }
      return { ok: true, sync: command[1] } as unknown as T;
    }
    if (verb === 'sleep' && arg1 !== '') {
      await this.setSleepTimer(playerId, Number(command[1]));
      return { sleep: Number(command[1]) } as unknown as T;
    }
    if (verb === 'rescan' || verb === 'wipecache') {
      await this.triggerRescan(verb === 'wipecache' ? 'wipecache' : 'rescan');
      return { rescan: 1, mode: verb } as unknown as T;
    }
    if (verb === 'rescanprogress') {
      const p = await this.getRescanProgress();
      return {
        rescan: p.rescanning ? 1 : 0,
        totaltime: p.totalTime ?? '00:00:00',
        steps: p.steps.map((s) => s.name).join(','),
        ...Object.fromEntries(p.steps.map((s) => [s.name, s.progress])),
      } as unknown as T;
    }
    if (verb === 'albums') {
      const res = await this.getAlbums({ limit: Number(command[2]) || 20 });
      return { count: res.total, albums_loop: res.items } as unknown as T;
    }
    if (verb === 'artists') {
      const res = await this.getArtists(0, Number(command[2]) || 20);
      return { count: res.total, artists_loop: res.items } as unknown as T;
    }
    if (verb === 'apps' || verb === 'radios') {
      const all = await this.getAppsAndRadios();
      const filtered = all.filter((i) => (verb === 'apps' ? i.kind === 'app' : i.kind === 'radio'));
      return { count: filtered.length, [`${verb}s_loop`]: filtered } as unknown as T;
    }

    return {
      simulated: true,
      playerId,
      command,
      note: 'SILVERFACE HI-FI DEMO BENCH ACKNOWLEDGED COMMAND',
    } as unknown as T;
  }
}
