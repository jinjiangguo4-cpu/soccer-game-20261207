// Keyboard and mouse, read by the loop every frame. Held keys steer the
// controlled player; one-shot presses (pass, shoot, start, pause) are queued
// as flags and taken once, so a press between two frames is never lost and
// never counted twice. A click on a teammate passes to them; a click toward
// the goal shoots at it.
import { passBall, shootBall, goalXFor } from './physics.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter', 'Space']);
const PASS = new Set(['KeyX', 'KeyQ']);
const SHOOT = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, world) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let sprint = false;
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (SHOOT.has(event.code)) {
      // Space is both the kick-off key and the shoot key: queue both, and the
      // loop spends the confirm starting the match and the shot shooting.
      if (!event.repeat) actions |= ACTION_SHOOT | ACTION_CONFIRM;
    }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PASS.has(event.code)) { if (!event.repeat) actions |= ACTION_PASS; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  window.addEventListener('blur', () => {
    left = false; right = false; up = false; down = false; sprint = false;
  });

  // A click is a pass or a shot, decided where it lands: on a teammate it is
  // a pass to them, anywhere else toward the goal it is a shot. Clicks are
  // stored, not acted on at once, so the loop owns the timing.
  canvas.addEventListener('pointerdown', (event) => {
    // The 1280x720 pitch is scaled to fit the window and centred, exactly as
    // the renderer draws it: undo that same transform to find the pitch point.
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const offX = (rect.width - 1280 * scale) / 2;
    const offY = (rect.height - 720 * scale) / 2;
    click = {
      x: (event.clientX - rect.left - offX) / scale,
      y: (event.clientY - rect.top - offY) / scale,
    };
    actions |= ACTION_CONFIRM;
  });

  /** The steering direction the held keys ask for, as x/y in -1..1. */
  function move() {
    return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /**
   * Resolve a stored click against the live state: pass to a clicked teammate,
   * else shoot at the goal the click points toward. Returns 'pass', 'shoot'
   * or null.
   */
  function resolveClick(state) {
    if (!click) return null;
    const at = click;
    click = null;
    if (!state.ball.owner || state.ball.owner.team !== 'home') return null;
    const carrier = state.ball.owner;
    let mate = null;
    let bestD = 46;
    for (const m of state.home) {
      if (m === carrier) continue;
      const d = Math.hypot(m.x - at.x, m.y - at.y);
      if (d < bestD) { bestD = d; mate = m; }
    }
    if (mate) return passBall(state, carrier, mate) ? 'pass' : null;
    const goalX = goalXFor('home');
    if (Math.abs(at.x - goalX) < 320) {
      return shootBall(state, carrier, goalX, at.y) ? 'shoot' : null;
    }
    return null;
  }

  return {
    move,
    takeActions,
    resolveClick,
    isSprinting() { return sprint; },
  };
}
