# Alpenglow Plow Co.

A playable 3D isometric snow-plowing game set in a cozy twilight alpine mountain town. Carve clean asphalt paths through freshly fallen snow, smash through intersection snowdrifts, chain arcade drift combos for turbo boosts and bonus coins, and upgrade your truck in the Town Garage between daily storm shifts.

![Three.js](https://img.shields.io/badge/Three.js-Isometric_3D-161B2E?style=flat-square&logo=threedotjs&logoColor=E2EAF6)
![TypeScript](https://img.shields.io/badge/TypeScript-Checked-38BDF8?style=flat-square&logo=typescript&logoColor=161B2E)
![Web Audio API](https://img.shields.io/badge/Audio-Procedural_Web_Audio-F59E0B?style=flat-square)
![Persistence](https://img.shields.io/badge/Save-localStorage-282D38?style=flat-square)

## Features

- **Twilight Alpine 3D Town** — Isometric orthographic Three.js scene featuring timber cabins with warm glowing windows and smoking chimneys, a central town square gazebo, amber streetlamps, snow-dusted pine groves, and distant mountain peaks.
- **Real-Time Snow Clearing** — Dynamic `160 × 160` world snow-depth grid synced to a GPU `DataTexture` with custom PBR shader displacement, pushed snow berms along blade edges, and instanced snow spray particles.
- **Arcade Drifting & Combos** — Hold `Space` while turning to kick out the rear axle, build `x1` to `x5` drift multipliers, charge your turbo gauge, and release for a drift-exit boost burst.
- **Daily Storm Shifts** — Escalating daily weather targets (*Light Dusk Flurry*, *Ridge Squall*, *Timberline Gale*, *Twilight Nor'easter*, and endless *Alpine Whiteout* storms) with bonus payouts for near-perfect town clears.
- **Town Garage Shop** — Spend earned coins on **Plow Blade Width** (visibly widens the 3D V-blade), **Alpine Drivetrain**, and **Drift Turbo Rig**, plus 5 selectable **Truck Paint Finishes**: *Signal Vermilion*, *Glacier Teal*, *Alpine Ochre*, *Spruce Green*, and *Midnight Cobalt*.
- **Procedural Web Audio SFX** — Zero-dependency synthesized engine purr, snow-plowing crunch, drift hiss, ascending marimba combo chimes, turbo whoosh, snowbank smash bursts, and garage purchase chimes with a mute toggle.
- **Local Persistence** — Automatically saves campaign day, coins, best shift score, upgrade levels, paint finishes, and audio settings in `localStorage`.

## Controls

| Input | Context | Action |
| --- | --- | --- |
| `W` / `Up Arrow` | Active Shift | Accelerate |
| `S` / `Down Arrow` | Active Shift | Brake / Reverse |
| `A` / `D` or `Left` / `Right Arrow` | Active Shift | Steer |
| `Space` (hold while turning) | Active Shift | Drift and charge turbo |
| `Space` (release) | Active Shift | Trigger drift-exit boost burst |
| `Enter` / `Space` | Title Screen | Start Shift |
| `Esc` | Active Shift / Pause | Pause / Resume Shift |

On touch and mobile screens, on-screen steering, drift, and throttle controls appear automatically in the bottom corners.

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server on port 3000
npm run dev

# Type-check with TypeScript
npm run lint

# Build for production
npm run build
```

## Project Structure

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | Top-level game shell managing campaign persistence, screens, and modals. |
| `src/game/SnowPlowWorld.ts` | Three.js isometric renderer, snow-grid shader integration, arcade driving/drift physics, collision resolution, and particle systems. |
| `src/game/models.ts` | Procedural multi-part 3D models for the snowplow truck, alpine cabins, town gazebo, streetlamps, and snowdrift mounds. |
| `src/game/townLayout.ts` | Road network, town plaza, cabin/tree/lamp placements, and snowdrift spawning. |
| `src/audio/soundEngine.ts` | Procedural Web Audio API sound synthesizer. |
| `src/components/TitleOverlay.tsx` | Title screen overlay and shift launch entry point. |
| `src/components/GameHud.tsx` | In-shift HUD and telemetry display. |
| `src/components/GarageModal.tsx` | Town Garage upgrade shop and truck paint selector. |
| `src/components/PauseModal.tsx` | Pause and resume shift modal. |
| `src/types/game.ts` | Shared TypeScript types, game configuration, and storm scaling. |
| `src/utils/storage.ts` | Campaign and settings persistence via `localStorage`. |
