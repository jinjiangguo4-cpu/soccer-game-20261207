// The match itself, with no drawing and no browser in it: two five-a-side teams,
// the ball, the clock, goals and kick-offs. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (cheer, whistle)
// without the world knowing about screens or sound. Players move where their
// mx/my steering says; the input and the AI set those before each step.
import { AI, BALL, GOAL, MATCH_SECONDS, GOLDEN_GOAL_SECONDS, GOAL_PAUSE, PITCH, PLAYER, TEAM } from './config.js';
import { goalXFor } from './physics.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_OVER = 4;
export const EVENT_SAVE = 8;
export const EVENT_STEAL = 16;

const MID_Y = (PITCH.top + PITCH.bottom) / 2;

/** Formation spots, as fractions across the pitch from the team's own goal. */
const SPOTS = [
  { role: 'keeper', x: 0.05, y: 0.5 },
  { role: 'defender', x: 0.26, y: 0.28 },
  { role: 'defender', x: 0.26, y: 0.72 },
  { role: 'forward', x: 0.44, y: 0.3 },
  { role: 'forward', x: 0.44, y: 0.7 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(team, index, spot) {
  const fromLeft = team === 'home';
  const fx = fromLeft ? spot.x : 1 - spot.x;
  const x = PITCH.left + fx * (PITCH.right - PITCH.left);
  const y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
  return {
    team, num: index + 1, role: spot.role,
    x, y, vx: 0, vy: 0, mx: 0, my: 0,
    homeX: x, homeY: y,
    stamina: 100, sprinting: false,
    steal: 0, facing: fromLeft ? 1 : -1,
    isKeeper: spot.role === 'keeper',
  };
}

export function createWorld(random) {
  const home = SPOTS.map((spot, i) => makePlayer('home', i, spot));
  const away = SPOTS.map((spot, i) => makePlayer('away', i, spot));
  const players = [...home, ...away];
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null };
  const state = {
    home, away, players, ball,
    score: { home: 0, away: 0 },
    elapsed: 0,
    phase: 'play',
    goldenGoal: false,
    goalTimer: 0,
    goalTeam: null,
    result: null,
    crowd: 0.25,
    stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0 },
    controlled: home[3],
    kickoffTeam: 'home',
  };

  function lineUp(team) {
    const list = team === 'home' ? home : away;
    for (const p of list) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0; p.vy = 0; p.mx = 0; p.my = 0;
      p.stamina = 100; p.steal = 0;
    }
  }

  function kickoff(team) {
    lineUp('home');
    lineUp('away');
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = MID_Y;
    ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.receiver = null;
    const taker = (team === 'home' ? home : away)[3];
    ball.owner = taker;
    state.kickoffTeam = team;
    state.phase = 'play';
    state.goalTimer = 0;
    state.goalTeam = null;
    state.controlled = home[3];
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.elapsed = 0;
    state.goldenGoal = false;
    state.result = null;
    state.crowd = 0.25;
    state.stats.homeShots = 0;
    state.stats.awayShots = 0;
    state.stats.homePasses = 0;
    state.stats.awayPasses = 0;
    kickoff('home');
  }

  function nearestTeammateToBall(team) {
    const list = team === 'home' ? home : away;
    let best = null;
    let bestD = Infinity;
    for (const p of list) {
      if (p.isKeeper) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function switchControl() {
    if (ball.owner && ball.owner.team === 'home') {
      state.controlled = ball.owner;
      return;
    }
    state.controlled = nearestTeammateToBall('home');
  }

  function celebrate(team) {
    state.phase = 'goal';
    state.goalTimer = GOAL_PAUSE;
    state.goalTeam = team;
    state.crowd = 1;
    ball.owner = null;
    ball.receiver = null;
  }

  function goalKick(team) {
    // The defending keeper takes the ball after a miss or a save.
    const keeper = (team === 'home' ? home : away)[0];
    ball.x = keeper.x + (team === 'home' ? 26 : -26);
    ball.y = keeper.y;
    ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.owner = keeper;
    ball.receiver = null;
    switchControl();
  }

  function finishMatch() {
    state.phase = 'over';
    state.result = state.score.home > state.score.away ? 'home'
      : state.score.away > state.score.home ? 'away' : 'draw';
  }

  function stepPlayers(dt) {
    for (const p of players) {
      const moving = p.mx !== 0 || p.my !== 0;
      let speed = PLAYER.walkSpeed;
      if (p === state.controlled && p.sprinting && p.stamina > 1 && moving) {
        speed = PLAYER.sprintSpeed;
        p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
      } else {
        p.stamina = Math.min(100, p.stamina + PLAYER.sprintRegen * dt);
      }
      if (ball.owner === p) speed = Math.min(speed, PLAYER.dribbleSpeed);
      const len = Math.hypot(p.mx, p.my) || 1;
      p.vx = (p.mx / len) * speed;
      p.vy = (p.my / len) * speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (moving) p.facing = p.mx !== 0 ? Math.sign(p.mx) : p.facing;
      p.x = Math.min(PITCH.right - 8, Math.max(PITCH.left + 8, p.x));
      p.y = Math.min(PITCH.bottom - 10, Math.max(PITCH.top + 10, p.y));
      // Keepers stay near their own goal line.
      if (p.isKeeper) {
        const lineX = p.team === 'home' ? PITCH.left + 26 : PITCH.right - 26;
        p.x += (lineX - p.x) * Math.min(1, 4 * dt);
      }
    }
  }

  function stepBall(dt) {
    if (ball.owner) {
      const o = ball.owner;
      const ahead = 17;
      ball.x = o.x + o.facing * ahead;
      ball.y = o.y + (o.vy !== 0 ? Math.sign(o.vy) * 4 : 0);
      ball.z = 0;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) ball.vz -= 520 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
    const drag = Math.pow(BALL.friction, dt * 60);
    ball.vx *= drag;
    ball.vy *= drag;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < BALL.stopSpeed && ball.z === 0) { ball.vx = 0; ball.vy = 0; }

    // Futsal walls on the touchlines: the ball stays in play.
    if (ball.y < PITCH.top + BALL.radius) { ball.y = PITCH.top + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH.bottom - BALL.radius) { ball.y = PITCH.bottom - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55; }

    const inMouth = Math.abs(ball.y - MID_Y) < GOAL.halfHeight;
    // Crossed a goal line inside the mouth and under the bar: a goal, or the
    // keeper catches it and the attack is over.
    if (ball.x < PITCH.left && inMouth && ball.z < GOAL.barHeight) {
      const keeper = home[0];
      if (Math.abs(keeper.y - ball.y) < AI.gkSaveReach && Math.abs(keeper.x - ball.x) < 60) {
        ball.owner = keeper;
        ball.receiver = null;
        ball.x = keeper.x + 14;
        ball.y = keeper.y;
        ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
        switchControl();
        return EVENT_SAVE;
      }
      state.score.away += 1;
      celebrate('away');
      return EVENT_GOAL_AWAY;
    }
    if (ball.x > PITCH.right && inMouth && ball.z < GOAL.barHeight) {
      const keeper = away[0];
      if (Math.abs(keeper.y - ball.y) < AI.gkSaveReach && Math.abs(keeper.x - ball.x) < 60) {
        ball.owner = keeper;
        ball.receiver = null;
        ball.x = keeper.x - 14;
        ball.y = keeper.y;
        ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
        switchControl();
        return EVENT_SAVE;
      }
      state.score.home += 1;
      celebrate('home');
      return EVENT_GOAL_HOME;
    }
    // Over the bar or wide of the mouth: a goal kick to the defending keeper.
    if (ball.x < PITCH.left) { goalKick('home'); return 0; }
    if (ball.x > PITCH.right) { goalKick('away'); return 0; }
    return 0;
  }

  function stepTraps() {
    if (ball.owner) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      const isReceiver = ball.receiver === p;
      if (d < PLAYER.trapRadius && (isReceiver || speed < 430 || ball.z === 0 && speed < 300)) {
        ball.owner = p;
        ball.receiver = null;
        switchControl();
        return;
      }
      // An interception: a defender the ball rolls past steals it.
      if (d < 15 && ball.receiver && ball.receiver.team !== p.team && speed < 640) {
        ball.owner = p;
        ball.receiver = null;
        switchControl();
        return;
      }
    }
  }

  function stepTackles(dt) {
    if (!ball.owner || state.phase !== 'play') return 0;
    const carrier = ball.owner;
    let events = 0;
    for (const p of players) {
      if (p === carrier) continue;
      if (p.team === carrier.team) { p.steal = 0; continue; }
      if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRadius) {
        // A tackle from behind the carrier is half as effective: chasing
        // down a dribbler should not be a guaranteed win of the ball.
        const attackDir = Math.sign(goalXFor(carrier.team) - carrier.x) || 1;
        const fromBehind = (p.x - carrier.x) * attackDir < 0;
        p.steal += dt * (fromBehind ? 0.45 : 1);
        if (p.steal >= PLAYER.tackleTime) {
          ball.owner = p;
          ball.receiver = null;
          p.steal = 0;
          events |= EVENT_STEAL;
          switchControl();
          break;
        }
      } else {
        p.steal = Math.max(0, p.steal - dt * 2);
      }
    }
    return events;
  }

  /**
   * One fixed step. Returns event flags. During the goal pause the players
   * idle and the crowd celebrates; the clock only runs while play is live.
   */
  function step(dt) {
    let events = 0;
    state.crowd = Math.max(0.2, state.crowd - dt * 0.12);
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        kickoff(state.goalTeam === 'home' ? 'away' : 'home');
      }
      return events;
    }
    if (state.phase !== 'play') return events;

    state.elapsed += dt;
    stepPlayers(dt);
    events |= stepBall(dt);
    if (state.phase === 'goal' && state.goldenGoal) {
      // A golden goal ends the match at once, no kick-off after it.
      finishMatch();
      events |= EVENT_OVER;
      return events;
    }
    if (state.phase !== 'play') return events;
    stepTraps();
    events |= stepTackles(dt);

    // Full time, golden goal, or a draw that stands.
    if (!state.goldenGoal && state.elapsed >= MATCH_SECONDS) {
      if (state.score.home === state.score.away) {
        state.goldenGoal = true;
        state.crowd = 0.8;
      } else {
        finishMatch();
        events |= EVENT_OVER;
      }
    } else if (state.goldenGoal && state.elapsed >= MATCH_SECONDS + GOLDEN_GOAL_SECONDS) {
      finishMatch();
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, kickoff, switchControl, goalKick, nearestTeammateToBall };
}

export { TEAM, MID_Y };
