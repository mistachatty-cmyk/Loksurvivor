# Red Light, Green Light (Lok Party mode)

Left: green light, the owl faces away and runners sprint. Right: red light, the owl's eyes glow, two laser beams hit a runner who kept tapping, with a fireball, shockwave ring and flying parts.

How it was made: drawn live by `artifacts/survivor-616/src/party/redLightArt.ts` (Canvas2D, procedural, no bitmaps). The preview was rendered by a throwaway Vite page that called the cartridge's `render` and `hud` with hand-set states, captured with headless Chrome at 1200x800 (two 600x800 stages side by side). Rules live in `redLight.ts`.

## Crowd version (preview-crowd.png)
Adds a cosmetic crowd of 28 small runners (art only, derived from the seed, not scored). On red the gamblers among them get a small blast. Same capture method as above. The light lamps and word were moved off the owl's face after this capture (lamps top-left, word under the owl).
