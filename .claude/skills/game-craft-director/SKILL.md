---
name: game-craft-director
description: Use whenever designing, styling, animating, lighting, or polishing any 2D, 2.5D, or 3D game scene, character, shader, VFX, camera, or UI/HUD. Enforces studio-grade game feel, tactile motion, lighting depth, and anti-AI-slop art direction.
---

# Game Craft Director (2D / 2.5D / 3D Visuals & Game Feel)

## Core Stance (Non-Negotiable)
- **NEVER generate generic "AI slop" visuals:** No flat untextured primitives, no unlit dark-gray boxes with neon cyan/purple gradients, no default system fonts, and no static UI panels floating awkwardly over the canvas.
- **ALWAYS establish a 3-Value Visual Hierarchy:**
  1. **Background / Arena Floor:** Low contrast, muted saturation, subtle texture or procedural pattern.
  2. **Interactive Silhouettes (Characters / Mechs / Enemies):** High contrast, unmistakable silhouette, distinct rim light or crisp 1–2px outline.
  3. **Gameplay cues (Projectiles / Telegraphs / Beat Pulses / Hazards):** Highest luminance and saturation; readable in <100ms in peripheral vision.
- **ALWAYS lock a cohesive color palette** per biome, level, or tower (1 dominant dark/ground tone, 1 secondary structural tone, 2 high-energy accent colors for player vs. hazard).

## 2D, 2.5D & 3D Rendering Rules
- **2D / Pixel Art:**
  - ALWAYS disable image smoothing (`ctx.imageSmoothingEnabled = false` / `NearestFilter`) when rendering crisp pixel assets.
  - ALWAYS separate foreground, play-plane, and parallax background layers; anchor every grounded entity with a contact shadow.
- **2.5D (Angled / Isometric / Billboarded):**
  - ALWAYS compute consistent Y-sorting / depth ordering and pair sprites/voxels with directional rim lighting, grounded drop shadows, and height-offset elevation cues.
- **3D (Three.js / WebGL / WebGPU):**
  - ALWAYS use a deliberate 3-point or hemisphere + directional key + rim light rig with tone mapping (`ACESFilmicToneMapping` or stylized cel/toon ramp) and fog/atmospheric depth.
  - NEVER leave default white directional light + flat `MeshBasicMaterial` on hero geometry. Use procedural roughness/bump maps, Fresnel rim shaders, or stylized stepped shading.

## Studio-Grade Game Feel ("Juice") Laws
Every player action (move, dash, fire, melee, hit, menu click) MUST implement at least 3 of the following:
1. **Anticipation then Snap then Settle:** Use overshoot/spring easing curves, squash-and-stretch on impacts/landings, and barrel recoil on shots.
2. **Hitstop & Impact Freeze:** Apply 25–60ms hitstop on heavy strikes, parries, or critical hits; flash target sprite/mesh pure white for 1–2 frames (`hitFlashTimer`).
3. **Directional Camera Juice:** Use damped camera look-ahead toward aim/velocity, micro zoom-punch on big triggers, and trauma-squared screen shake (`shake = trauma * trauma`) that decays cleanly—never linear jitter.
4. **Diegetic In-World Feedback:** Put cooldowns, charge bars, beat pulses, and danger telegraphs directly on the arena floor, weapon barrels, and character rigs before adding corner HUD clutter.
5. **Layered Procedural Audio:** Pair visual hits with synthesized Web Audio transients (pitch-randomized +/- 6% so rapid sounds never sound robotic).

## Visual Quality Gate (Run Before Declaring Done)
- [ ] Can a player tell player, enemy, hazard, and walkable floor apart in a grayscale screenshot?
- [ ] Do all interactive actions have visual telegraphing, impact reaction, and audio feedback?
- [ ] Are UI fonts, spacing, and transitions animated with crisp spring/ease-out motion rather than abrupt state pops?

## Lok overrides (these win over anything above)
- No emoji or stock symbols anywhere; icons are original Lok Facet glyphs.
- Screen shake, flashes, hitstop, camera punch and springs need a reduced-motion variant and respect the game's power-save setting.
- Keep each game's own art direction. These rules sharpen it; they do not replace its palette, fonts or renderer.
