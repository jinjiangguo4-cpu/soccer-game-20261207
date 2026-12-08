// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed number of steps, steered
// by a simple autopilot (the controlled player dribbles at goal and shoots in
// range, chases the carrier when defending), so every frame is one a short
// match really reaches and the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
import { decide } from './ai.js';
import { shootBall } from './physics.js';
import { EVENT_GOAL_HOME, EVENT_OVER, MID_Y } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 38;
const GOAL_LIMIT_SECONDS = 75;
const END_LIMIT_SECONDS = 200;
const SHOOT_RANGE = 250;

/** Steer the controlled player the way a hurried player would. */
function autopilot(state, random) {
  const ball = state.ball;
  const me = state.controlled;
  if (!me) return;
  me.sprinting = false;
  const carrier = ball.owner;
  if (carrier === me) {
    const dGoal = Math.hypot(PITCH.right - me.x, MID_Y - me.y);
    if (dGoal < SHOOT_RANGE) {
      // Pick a corner, the way a striker does: straight at the keeper scores
      // rarely, and the pilot should play like it knows that.
      const aimY = MID_Y + (me.y < MID_Y ? 1 : -1) * (30 + random() * 16);
      shootBall(state, me, PITCH.right, aimY);
      me.mx = 0; me.my = 0;
      return;
    }
    me.mx = 1;
    me.my = Math.max(-1, Math.min(1, (MID_Y - me.y) / 60));
    me.sprinting = dGoal > 320;
    return;
  }
  if (carrier && carrier.team === 'away') {
    me.mx = Math.max(-1, Math.min(1, (carrier.x - me.x) / 40));
    me.my = Math.max(-1, Math.min(1, (carrier.y - me.y) / 40));
    me.sprinting = Math.hypot(carrier.x - me.x, carrier.y - me.y) > 200;
    return;
  }
  // Loose ball or a teammate has it: run at the ball.
  me.mx = Math.max(-1, Math.min(1, (ball.x - me.x) / 40));
  me.my = Math.max(-1, Math.min(1, (ball.y - me.y) / 40));
}

function drive(world, random, seconds, stopOn) {
  let events = 0;
  for (let index = 0; index < seconds / STEP; index += 1) {
    autopilot(world.state, random);
    decide(world.state, random, STEP);
    events = world.step(STEP);
    if (stopOn && (events & stopOn)) break;
    if (world.state.phase === 'over') break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best result to show. The goal scene stops the instant the home team
 * scores, so the frame holds the celebration; the end scene plays a whole
 * match out, so the frame holds the full-time panel.
 */
export function stageShot(name, world, random) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    drive(world, random, START_SECONDS, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    drive(world, random, PLAY_SECONDS, 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    drive(world, random, GOAL_LIMIT_SECONDS, EVENT_GOAL_HOME);
    if (world.state.phase !== 'goal') {
      // The pilot did not score in time: replay the last stretch from the
      // restart and take whatever goal the match gives, home or away.
      drive(world, random, GOAL_LIMIT_SECONDS, EVENT_GOAL_HOME);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  drive(world, random, END_LIMIT_SECONDS, EVENT_OVER);
  return { screen: SCREEN_OVER, best: 0 };
}
