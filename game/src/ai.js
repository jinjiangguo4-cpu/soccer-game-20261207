// The brains off the ball: the away team presses, shoots and passes, the
// home team's off-ball players make runs into space, and both keepers track
// the ball. The controlled home player is never steered here — the input owns
// them — so the AI and the player share the same pitch honestly.
import { AI, PITCH } from './config.js';
import { passBall, shootBall, aimAtGoal, goalXFor } from './physics.js';
import { MID_Y } from './world.js';

function steer(player, tx, ty, strength) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) { player.mx = 0; player.my = 0; return; }
  player.mx = (dx / d) * strength;
  player.my = (dy / d) * strength;
}

function stop(player) {
  player.mx = 0;
  player.my = 0;
}

function nearestOpponentToBall(state, team) {
  const list = team === 'home' ? state.home : state.away;
  let best = null;
  let bestD = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, dist: bestD };
}

/** A carrier dribbles at the goal they attack, and shoots once in range. */
function carrierMove(state, carrier, random, dt) {
  const goalX = goalXFor(carrier.team);
  const goalY = MID_Y;
  const dGoal = Math.hypot(goalX - carrier.x, goalY - carrier.y);
  const { dist: press } = nearestOpponentToBall(state, carrier.team === 'home' ? 'away' : 'home');
  // Pressed hard with a teammate free ahead: lay it off instead of losing it.
  if (press < AI.passWhenPressed && dGoal > 190) {
    const mates = carrier.team === 'home' ? state.home : state.away;
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      if (m === carrier || m.isKeeper) continue;
      const forward = carrier.team === 'home' ? m.x - carrier.x : carrier.x - m.x;
      const score = forward - Math.hypot(m.x - state.ball.x, m.y - state.ball.y) * 0.2;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    if (best && passBall(state, carrier, best)) return;
  }
  if (dGoal < AI.shootRange && random() < AI.shootChance * dt * 4) {
    const aim = aimAtGoal(random, goalX, carrier.y);
    shootBall(state, carrier, aim.x, aim.y);
    return;
  }
  steer(carrier, goalX, goalY + (carrier.y < MID_Y ? 26 : -26), 1);
}

/** Two press the carrier, the rest hold a shape between ball and own goal. */
function defendMove(state, player, carrier) {
  const list = player.team === 'home' ? state.home : state.away;
  const ranked = [...list].filter((p) => !p.isKeeper)
    .sort((a, b) => Math.hypot(a.x - state.ball.x, a.y - state.ball.y) - Math.hypot(b.x - state.ball.x, b.y - state.ball.y));
  const pressers = ranked.slice(0, 1);
  if (pressers.includes(player)) {
    steer(player, carrier.x, carrier.y, 1);
    return;
  }
  const ownGoalX = player.team === 'home' ? PITCH.left : PITCH.right;
  const gx = ownGoalX + (player.team === 'home' ? 150 : -150);
  const gy = player.homeY + (state.ball.y - MID_Y) * 0.35;
  steer(player, gx + (player.homeX - gx) * 0.4, gy, 0.8);
}

/** Off the ball in attack: push up, spread wide, one runs beyond the line. */
function attackMove(state, player) {
  const goalX = goalXFor(player.team);
  const dir = player.team === 'home' ? 1 : -1;
  const mates = player.team === 'home' ? state.home : state.away;
  const forwards = mates.filter((m) => !m.isKeeper && m.role === 'forward');
  const runner = forwards.sort((a, b) => dir * (b.x - a.x))[0];
  if (player === runner) {
    steer(player, goalX - dir * 120, player.y < MID_Y ? PITCH.top + 130 : PITCH.bottom - 130, 1);
    return;
  }
  const spreadX = player.homeX + dir * AI.runAhead;
  const spreadY = player.homeY + (state.ball.y - MID_Y) * 0.25;
  steer(player, spreadX, spreadY, 0.75);
}

/** The keeper shuffles along the goal mouth, tracking the ball's height. */
function keeperMove(state, keeper) {
  const ball = state.ball;
  // A keeper who catches the ball distributes at once, never dribbles out:
  // the freest defender gets it, and the attack builds from the back.
  if (ball.owner === keeper) {
    const mates = (keeper.team === 'home' ? state.home : state.away)
      .filter((m) => !m.isKeeper);
    const opponents = keeper.team === 'home' ? state.away : state.home;
    let best = null;
    let bestRoom = -Infinity;
    for (const m of mates) {
      let nearest = Infinity;
      for (const o of opponents) nearest = Math.min(nearest, Math.hypot(o.x - m.x, o.y - m.y));
      if (nearest > bestRoom) { bestRoom = nearest; best = m; }
    }
    if (best) passBall(state, keeper, best);
    return;
  }
  const lineX = keeper.team === 'home' ? PITCH.left + 26 : PITCH.right - 26;
  // Track the ball loosely: a well-placed shot to a corner beats them, a
  // central one does not, which is what makes shooting a real decision.
  const targetY = MID_Y + (ball.y - MID_Y) * 0.38;
  keeper.mx = 0;
  keeper.my = Math.max(-1, Math.min(1, (targetY - keeper.y) / 40));
  keeper.x += (lineX - keeper.x) * 0.1;
}

/**
 * Steer every player the human does not control. `dt` is the fixed step.
 * Keepers are handled first so their special movement is never overwritten.
 */
export function decide(state, random, dt) {
  const ball = state.ball;
  for (const keeper of [state.home[0], state.away[0]]) keeperMove(state, keeper);
  for (const p of state.players) {
    if (p.isKeeper) continue;
    if (p === state.controlled) continue;
    if (state.phase !== 'play') { stop(p); continue; }
    // The intended receiver runs to meet the pass: a pass is a move shaped
    // between two players, not a ball rolled into space.
    if (ball.receiver === p) { steer(p, ball.x, ball.y, 1); continue; }
    if (ball.owner === p) { carrierMove(state, p, random, dt); continue; }
    if (ball.owner && ball.owner.team === p.team) { attackMove(state, p); continue; }
    if (ball.owner) { defendMove(state, p, ball.owner); continue; }
    // Loose ball: the nearest player of each side chases it, the rest shape up.
    const mine = nearestOpponentToBall(state, p.team);
    if (mine.player === p) steer(p, ball.x, ball.y, 1);
    else if (ball.receiver && ball.receiver.team === p.team) attackMove(state, p);
    else defendMove(state, p, { x: ball.x, y: ball.y });
  }
}
