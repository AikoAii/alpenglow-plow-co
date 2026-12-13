# Alpenglow Plow Co.

A playable 3D isometric snow-plowing game set in a cozy twilight alpine mountain town. Carve clean asphalt paths through freshly fallen snow, smash through intersection snowdrifts, chain arcade drift combos for turbo boosts and bonus coins, and upgrade your truck in the Town Garage between daily storm shifts.

## Features

- **Twilight Alpine 3D Town**: Isometric orthographic Three.js scene featuring timber cabins with warm glowing windows and smoking chimneys, a central town square gazebo, amber streetlamps, snow-dusted pine groves, and distant mountain peaks.
- **Real-Time Snow Clearing**: Dynamic `160 × 160` world snow-depth grid synced to a GPU `DataTexture` with custom PBR shader displacement, pushed snow berms along blade edges, and instanced snow spray particles.
- **Arcade Drifting & Combos**: Hold `Space` while turning to kick out the rear axle, build `x1` to `x5` drift multipliers, charge your turbo gauge, and release for a drift-exit boost burst.
- **Daily Storm Shifts**: Escalating daily weather targets (*Light Dusk Flurry*, *Ridge Squall*, *Timberline Gale*, *Twilight Nor'easter*, and endless *Alpine Whiteout* storms) with bonus payouts for near-perfect town clears.
- **Town Garage Shop**: Spend earned coins on **Plow Blade Width** (visibly widens the 3D V-blade), **Alpine Drivetrain**, **Drift Turbo Rig**, and 5 selectable **Truck Paint Finishes** (*Signal Vermilion*, *Glacier Teal*, *Alpine Ochre*, *Spruce Green*, *Midnight Cobalt*).
- **Procedural Web Audio SFX**: Zero-dependency synthesized engine purr, snow-plowing crunch, drift hiss, ascending marimba combo chimes, turbo whoosh, snowbank smash bursts, and garage purchase chimes with a mute toggle.
- **Local Persistence**: Automatically saves campaign day, coins, best shift score, upgrade levels, paint finishes, and audio settings in `localStorage`.

## Controls

| Input | Action |
| --- | --- |
| `W` / `Up Arrow` | Accelerate |
| `S` / `Down Arrow` | Brake / Reverse |
| `A` / `D` or `Left` / `Right Arrow` | Steer |
| `Space` (hold while turning) | Drift & charge turbo (release to boost) |
| `Enter` / `Space` (Title Screen) | Start Shift |
| `Esc` | Pause / Resume Shift |

On touch/mobile screens, on-screen steering, drift, and throttle buttons appear automatically in the bottom corners.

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

- `src/App.tsx`: Top-level game shell managing campaign persistence, screens, and modals.
- `src/game/SnowPlowWorld.ts`: Three.js isometric renderer, snow-grid shader integration, arcade driving/drift physics, collision resolution, and particle systems.
- `src/game/models.ts`: Procedural multi-part 3D models for the snowplow truck, alpine cabins, town gazebo, streetlamps, and snowdrift mounds.
- `src/game/townLayout.ts`: Road network, town plaza, cabin/tree/lamp placements, and snowdrift spawning.
- `src/audio/soundEngine.ts`: Procedural Web Audio API sound synthesizer.
- `src/components/`: `TitleOverlay.tsx`, `GameHud.tsx`, `GarageModal.tsx`, and `PauseModal.tsx`.
- `src/types/game.ts` & `src/utils/storage.ts`: Game configuration, storm scaling, and `localStorage` persistence.
