import { getControls, stickVector } from '@/game/input/controls';
import { activePad, padGameplayActive } from './consolePad';

/** Scene canvases own the left stick/A only while focused; D-pad stays menu navigation. */
export function sceneGamepad(canvas: HTMLCanvasElement) {
  const controls = getControls();
  if (document.hidden || document.activeElement !== canvas || padGameplayActive() || !controls.gamepad.enabled ||
      document.querySelector('[aria-modal="true"],[data-pad-scope]')) return null;
  const pad = activePad();
  if (!pad) return null;
  const { x, y } = stickVector(pad.axes[0] ?? 0, pad.axes[1] ?? 0, controls.gamepad.deadzone);
  return { x, y, action: Boolean(pad.buttons[0]?.pressed) };
}
