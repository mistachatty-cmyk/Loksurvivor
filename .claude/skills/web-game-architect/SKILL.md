---
name: web-game-architect
description: Use whenever architecting, coding, optimizing, or refactoring 2D Canvas, 2.5D, or 3D Three.js/WebGPU browser games, procedural asset generators, audio-synced loops, physics, or save systems. Enforces decoupled architecture, deterministic procedural generation, and 60+ FPS budgets.
---

# Web Game Architect (Zero-Cost, Client-Side, 60+ FPS)

## Core Architecture Laws
- **ALWAYS decouple Simulation from Rendering:** `src/engine/` (state, physics, AI, timing, collisions) must run cleanly with zero DOM, React, or Canvas/Three.js imports. `src/render/` reads immutable or snapshotted sim state.
- **NEVER drive gameplay state through React `useState` inside `requestAnimationFrame`:** Keep hot 60fps state in plain TypeScript classes/typed arrays; push throttled HUD snapshots (e.g., 10–15Hz or on-change) to React overlays.
- **ALWAYS use Fixed-Timestep Simulation:** Accumulate frame delta (clamped to `<= 50ms` to prevent tab-switch tunneling) and step physics/AI at a fixed `dt` (`1/60`s).
- **ALWAYS use Hardware Audio Clocks for Rhythm/Timing:** Derive beat/subdivision offsets strictly from `AudioContext.currentTime` (minus saved user `audioOffsetMs` calibration)—NEVER from `performance.now()` or frame deltas.
- **ALWAYS build Data-Driven Registries:** Define levels, towers, characters, enemies, weapons, parts, and modifiers in typed config files (`src/data/*.ts`) so adding content never requires editing core engine loops.

## Procedural-First Asset Discipline ($0 Cost, Low Token Bloat)
- **ALWAYS build reusable deterministic generators** instead of hardcoding repetitive raw asset data:
  - **2D:** Offscreen Canvas procedural sprite/tileset/normal-map bakers seeded by ID.
  - **3D:** Procedural `BufferGeometry` builders, modular rig assemblers, and GLSL/TSL shader materials.
  - **Audio:** Procedural Web Audio synth/drum/SFX kit fallback so every game is immediately playable and testable before external audio stems are added.
- **ALWAYS seed randomness** (`mulberry32` or similar PRNG) for procedural maps, daily runs, and background simulations so runs are reproducible and debuggable.

## Performance & Memory Sharp Edges
- **NEVER allocate objects, vectors, or arrays inside the per-frame update/render loop:** Pre-allocate scratch `Vector2`/`Vector3` instances and use Object Pools for projectiles, particles, damage numbers, and enemies.
- **3D Draw-Call Budget:** ALWAYS use `InstancedMesh` or `BatchedMesh` for repeated props, arena tiles, bullets, and crowds; ALWAYS `.dispose()` geometries, materials, textures, and render targets on scene teardown.
- **Spatial Partitioning:** Switch from O(n^2) collision checks to a spatial hash grid once active colliders exceed ~40 entities.
- **Mobile & Desktop Parity:** Cap `devicePixelRatio` at `Math.min(window.devicePixelRatio, 2)` and support both keyboard/mouse and responsive touch controls cleanly.

## Engineering Verification Gate (Run Before Reporting Complete)
- [ ] Run TypeScript typecheck (`tsc --noEmit`) with 0 errors.
- [ ] Run unit tests for deterministic core logic (timing evaluation, clash resolution, sim ticks, collision math).
- [ ] Verify zero console errors, zero unbounded memory leaks on scene restart, and stable 60fps frame timing.

## Lok overrides (these win over anything above)
- These laws govern new code. Do not rewrite a working game to match them (no engine, framework or renderer swap) unless Eric asks for it.
- The React and Three.js rules apply only where a game already uses those.
- Shipped builds carry no source maps and no offline code caching.
