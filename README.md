# NYNX Vision

**Windows x64 · Portable team beta** | [Release notes](https://github.com/FeelixWalker/Nynx-Vision/releases/tag/v1.3.45-beta.2)

[Download NYNX Vision for Windows](https://github.com/FeelixWalker/Nynx-Vision/releases/download/v1.3.45-beta.2/NYNX-Vision-1.3.45-Team-Beta.exe)

NYNX Vision brings Alpha, Swarm and Roamer tracking into a customizable PokeMMO overlay. Try the catch calculator, Hazards, encounter graphs, and item counters. Choose Iris, Core or Panorama, then customize your sprites, wallpaper, colors and alert sounds.

### Getting started

1. Close any earlier copy of Vision. Download the EXE under Assets and double-click it. No installer or separate ntfy account is required.
2. Click **ALL** to show all three trackers. Use the bottom icons to toggle individual trackers.
3. Drag an empty area to move Vision. Use **+** and **−** to resize it. Click **NYNX VISION** to reset the size.
4. Open the gear for **Display**, **Sounds** and **Controls**. Settings and diagnostic logs stay in your Windows profile.

Automatic Alpha and Swarm alerts are enabled on fresh profiles. Vision connects to Alphapedia’s ntfy service while running and requests up to 90 minutes of available history. You can disable this in **Events & Sprites**.

### Beta feedback

Report bugs with your Windows version, display scaling, overlay shape and steps to reproduce. Remove personal information from screenshots.

This beta is unsigned. Windows may show a warning. Verify the download before running it.

**SHA-256**  
`a77f62b5b43382e60c7c1fff98147fb5cc8d5b813d352907a6053a5ef1e1a813`

## Building Vision 1.3.45 Team Beta 2

This repository contains the standalone Windows overlay source. The separate NYNX desktop app, private settings, ROMs and local map caches are excluded. Vision uses its own compact data snapshot in `public/data`. No other NYNX installation is needed.

Use Windows x64 with Node.js 24 and npm. From the root of this repository, run the following commands in PowerShell.

```powershell
npm ci
npm run typecheck
npm test
npm run portable
```

The build writes a portable EXE to `release/`. The first build needs internet access for dependencies and packaging tools. For the interface alone, run `npm run build`. The overlay uses packaged Electron features for Windows OCR and window management.

- `src/overlay` contains the React interface, settings, trackers and alert listener.
- `src/components`, `src/hooks`, `src/utils` and `src/vfx` contain shared UI, calculations and rendering code.
- `electron` contains the desktop host, preload, native integrations and startup artwork.

The renderer and desktop files correspond to the published beta. The standalone packaging script replaces the internal build's dependency on a previous desktop release. Locally packaged EXEs can have different hashes. The SHA-256 above identifies only the published download.

NYNX Vision is an unofficial community project. It is independent of PokeMMO, Nintendo, Game Freak, Creatures Inc. and The Pokémon Company.

