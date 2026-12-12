# Silverface Hi-Fi Skin (`lms-hifi-skin`)

A standalone, drop-in **Lyrion Music Server (LMS 8.x / 9.x)** 3rd-party web skin plugin styled after a 1970s **Silverface Hi-Fi Receiver / Glass-Face Audiophile Deck**.

Once installed on LMS, open **`http://<lms-host>:9000/hifi/`** from any desktop, tablet, or mobile browser on your LAN — or choose **Silverface Hi-Fi** in **LMS Server Settings → Interface → Web Interface** as your default skin without disrupting LMS's stock `Default`, `Classic`, or `Material` skins.

---

## Features & Architecture

### 1970s Silverface & Glass-Face Hi-Fi Deck
- **Selectable Chassis Finishes**: Switch between **Silverface Aluminum** (brushed anodized aluminum faceplate with engraved silkscreen nomenclature) and **Black Glass** (McIntosh-inspired obsidian glass front panel), with toggleable oiled walnut wood cabinet side cheeks on desktop viewports.
- **Analog Dual-Channel VU Meters**: Backlit mechanical needles in selectable **Cyan Blue** (McIntosh blue) or **Warm Amber** (Marantz warm incandescent amber) lamp illumination.
- **Vinyl Platter / Open-Reel Mechanism**: Choose between a spinning direct-drive **Vinyl Platter** or a brushed-aluminum **Open-Reel** tape transport that responds dynamically to live playback state.
- **Illuminated Tuning Dial**: Horizontal backlit receiver tuning scale displaying live playback position, signal format telemetry, sample rate/bitrate, and scrub control.
- **Speaker Zone Matrix**: Multi-room sync group management with leader handoff, proportional master group volume, quick Group All / Ungroup All actions, and saved Room Presets.
- **Service Bay (CLI & Utilities)**: Built-in raw LMS CLI console, player sleep timer controls, incremental/full library rescan triggers with live progress telemetry, and server diagnostics.
- **Ambient Dual-VU Screensaver**: Idle-triggered or on-demand full-viewport dual-VU meter and Now Playing audiophile display.

### Technical Architecture
- **100% Standalone Browser SPA**: Built with React 19, TypeScript, Vite 6, and Tailwind CSS v4 — zero Electron dependencies and zero external CDN requests (all `Barlow Condensed`, `IBM Plex Sans`, and `IBM Plex Mono` fonts are bundled offline).
- **Same-Origin LMS JSON-RPC**: Communicates exclusively with `/jsonrpc.js` (`credentials: 'same-origin'`) and loads album artwork via relative paths (`/music/...`, `/imageproxy/...`), so HTTP Basic Auth, reverse proxies, and LAN devices work cleanly without CORS issues.
- **LMS 3rd-Party Plugin Shell (`plugin/HiFiSkin/`)**:
  - `install.xml` — Standard LMS plugin manifest (`Plugins::HiFiSkin::Plugin`, `SlimServer` `8.0.0`–`*`).
  - `Plugin.pm` — Lightweight `Slim::Plugin::Base` module registering `300x300_f` / `600x600_f` artwork precache specs, query-preserving `301` `/hifi` → `/hifi/` redirects, and binary-safe static asset fallbacks for `/hifi/assets/*`, top-level `/hifi/*.{svg,png,ico,webmanifest,json}`, and root `/assets/*`.
  - `strings.txt` — UTF-8 LF tab-separated LMS localization tokens (`PLUGIN_HIFISKIN`, `PLUGIN_HIFISKIN_DESC`, and `HIFI_SKIN` = `Silverface Hi-Fi` for LMS's Web Interface dropdown).
  - `custom-types.conf` — Registers modern web MIME types (`.woff2`, `.woff`, `.ttf`, `.eot`, `.svg`, `.json`, `.webp`, `.webmanifest`) auto-loaded by `Slim::Music::Info`.
  - `HTML/hifi/skinconfig.yml` — Inherits `Classic` so LMS Server Settings pages render properly when **Silverface Hi-Fi** is selected as the default LMS skin.

---

## Development Mode (Against Local LMS)

```powershell
cd lms-hifi-skin

# Install dependencies
npm.cmd install

# Start Vite dev server on http://localhost:5175
# Proxies /jsonrpc.js, /music, /imageproxy, /html, /plugins, /status to LMS
npm.cmd run dev
```

To point the Vite dev proxy at a remote or non-default LMS server:

```powershell
$env:LMS_URL = "http://192.168.1.50:9000"
npm.cmd run dev
```

### Offline Simulation / Demo Mode

Live same-origin `/jsonrpc.js` is always the default. If LMS is not running locally, open **`http://localhost:5175/?demo=1`** (or click the simulation toggle on the offline banner) to explore the full receiver interface with simulated audiophile listening rooms, hi-res reference albums, queues, XMLBrowser radio apps, and Service Bay CLI responses.

---

## Building, Testing & Packaging

```powershell
# TypeScript type-check
npm.cmd run typecheck

# Unit tests (Vitest)
npm.cmd test

# Production SPA build -> dist/
npm.cmd run build

# Package LMS plugin ZIP + repo.xml with SHA-1 -> dist-plugin/
npm.cmd run package:plugin
```

### Custom Release URL for `repo.xml`

`scripts/package-plugin.mjs` is a zero-dependency Node ESM packager that verifies zero Template Toolkit delimiters (`[%` / `%]`) in `dist/index.html`, stages `plugin/HiFiSkin/` + `dist/`, writes a deterministic POSIX-path PKZIP archive verified against LMS's `Archive::Zip` extractor (with Unix `0644`/`0755` permissions and CRC-32 validation), and computes its SHA-1 digest:

```powershell
node scripts/package-plugin.mjs --base-url "https://github.com/monkinblue/lms-hifi-skin/releases/download/v1.0.0"
```

Generated artifacts in `dist-plugin/`:

| Artifact | Description |
| --- | --- |
| `dist-plugin/HiFiSkin/` | Staged unpacked plugin directory ready to drop into an LMS `Plugins/` folder |
| `dist-plugin/HiFiSkin-<version>.zip` | Deterministic ZIP archive rooted at `HiFiSkin/` with POSIX `/` paths |
| `dist-plugin/repo.xml` | LMS Additional Repositories manifest containing the download `<url>` and `<sha>` (SHA-1) |

---

## Local Windows LMS Installation

Run the included Windows PowerShell 5.1 helper script from `lms-hifi-skin/`:

```powershell
# Build, package, and install into auto-detected local LMS Plugins folder
.\scripts\install-local-lms.ps1

# Install from an already-built dist-plugin/HiFiSkin/ and restart the squeezesvc Windows service (elevated shell)
.\scripts\install-local-lms.ps1 -SkipBuild -RestartService

# Install into a custom LMS Plugins directory
.\scripts\install-local-lms.ps1 -PluginsDir "C:\ProgramData\Lyrion\Cache\InstalledPlugins\Plugins"
```

Auto-detected Windows LMS third-party plugin directories (including custom `DataPath` registry entries):

- **Lyrion Music Server 9.x**: `C:\ProgramData\Lyrion\Cache\InstalledPlugins\Plugins\HiFiSkin`
- **Logitech Media Server 8.x**: `C:\ProgramData\Squeezebox\Cache\InstalledPlugins\Plugins\HiFiSkin`

After restarting LMS, open **`http://localhost:9000/hifi/`** in your browser.

### Manual Installation (Linux / Raspberry Pi / macOS)

Extract `HiFiSkin-<version>.zip` into your LMS `InstalledPlugins/Plugins/` directory (so `install.xml` lives at `.../Plugins/HiFiSkin/install.xml`) and restart LMS:

- **Debian / Ubuntu / Raspberry Pi (LMS 9.x / 8.x)**: `/var/lib/lyrion/cache/InstalledPlugins/Plugins/` or `/var/lib/squeezeboxserver/cache/InstalledPlugins/Plugins/`
- **macOS**: `~/Library/Caches/Lyrion/InstalledPlugins/Plugins/` or `~/Library/Caches/Squeezebox/InstalledPlugins/Plugins/`

---

## Installing via LMS Additional Repositories (`repo.xml`)

1. In Lyrion Music Server, open **Server Settings → Manage Plugins** (LMS 9.x) or **Settings → Plugins** (LMS 8.x).
2. Scroll to **Additional Repositories**, paste the repository URL below, and click **Apply**:
   ```text
   https://raw.githubusercontent.com/monkinblue/lms-hifi-skin/main/repo.xml
   ```
3. Enable **Silverface Hi-Fi Skin** in the plugin list, click **Apply**, and restart LMS when prompted.
4. Visit **`http://<lms-host>:9000/hifi/`**.

To cut a release and publish `repo.xml`:

```powershell
npm.cmd run build
node scripts/package-plugin.mjs --base-url "https://github.com/monkinblue/lms-hifi-skin/releases/download/v1.0.0"
Copy-Item dist-plugin/repo.xml repo.xml -Force
```
