// Kicking the ball: a pass that travels to a teammate, and a shot that rises
// toward the goal. Both are pure ball actions the input, the AI and the
// screenshot staging all share, so a staged goal and a played goal are the
// same physics.
import { BALL, GOAL, PITCH } from './config.js';
import { MID_Y } from './world.js';

function leadPoint(player, seconds) {
  return { x: player.x + player.vx * seconds, y: player.y + player.vy * seconds };
}

/** Roll the ball to `target` with a lead on their run; the receiver traps it. */
export function passBall(state, from, target) {
  const ball = state.ball;
  if (ball.owner !== from || !target || target === from) return false;
  const lead = leadPoint(target, 0.35);
  const dx = lead.x - ball.x;
  const dy = lead.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.passSpeed, 320 + d * 0.9);
  ball.owner = null;
  ball.receiver = target;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 0;
  state.stats[from.team === 'home' ? 'homePasses' : 'awayPasses'] += 1;
  return true;
}

/**
 * Strike the ball at `aim` (a point on the goal line). A shot climbs: the
 * ball leaves the ground, arcs, and drops, so a keeper beaten on the ground
 * can still be beaten in the air — and a wild shot sails over the bar.
 */
export function shootBall(state, from, aimX, aimY) {
  const ball = state.ball;
  if (ball.owner !== from) return false;
  const dx = aimX - ball.x;
  const dy = aimY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const flight = Math.min(0.9, Math.max(0.35, d / BALL.shotSpeed));
  ball.owner = null;
  ball.receiver = null;
  ball.vx = (dx / d) * BALL.shotSpeed;
  ball.vy = (dy / d) * BALL.shotSpeed;
  // Rise, then fall back to the ground by the time it reaches the line.
  ball.vz = 260 * flight;
  state.stats[from.team === 'home' ? 'homeShots' : 'awayShots'] += 1;
  return true;
}

/** The point to aim at when `shooter` shoots at `goalX` (left or right line). */
export function aimAtGoal(random, goalX, shooterY) {
  const spread = GOAL.halfHeight - 14;
  // One shot in five is dragged wide of the post: not every attack ends in
  // a goal, and the keeper is not the only thing a striker must beat.
  if (random() < 0.2) {
    const side = random() < 0.5 ? -1 : 1;
    return { x: goalX, y: MID_Y + side * (GOAL.halfHeight + 18 + random() * 42) };
  }
  const aimY = MID_Y + (random() * 2 - 1) * spread;
  // Shots from wide angles go nearer the far post; central shots pick a side.
  const nearPost = shooterY < MID_Y ? MID_Y + spread : MID_Y - spread;
  return { x: goalX, y: Math.abs(shooterY - MID_Y) > 130 ? nearPost : aimY };
}

export function goalXFor(team) {
  return team === 'home' ? PITCH.right : PITCH.left;
}
