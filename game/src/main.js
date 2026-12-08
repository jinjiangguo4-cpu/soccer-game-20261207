// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The match moves between four screens:
// title, play, paused and full time.
//
// ?seed=N fixes the bounce of the ball and the runs. ?shot=start|play|goal|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_OVER, EVENT_SAVE, EVENT_STEAL } from './world.js';
import { decide } from './ai.js';
import { passBall, shootBall, aimAtGoal, goalXFor } from './physics.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Readable for the play-test driver: the live state, no staging involved. */
window.__soccer = { state: world.state, world };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, createRandom(seed));
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world);
  const random = createRandom(seed);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Harbour Teal against Amber Rovers. 90 seconds, golden goal if level.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(true);
    const margin = world.state.score.home - world.state.score.away;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    const result = world.state.result === 'draw'
      ? `Full time, a draw, ${world.state.score.home} all.`
      : world.state.result === 'home'
        ? `Full time. Harbour Teal win ${world.state.score.home} to ${world.state.score.away}.`
        : `Full time. Amber Rovers win ${world.state.score.away} to ${world.state.score.home}.`;
    announce(result);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL_HOME) {
      audio.cheer();
      audio.whistle(false);
      announce(`Goal for Harbour Teal. ${world.state.score.home} to ${world.state.score.away}.`);
    } else if (events & EVENT_GOAL_AWAY) {
      audio.cheer();
      audio.whistle(false);
      announce(`Goal for Amber Rovers. ${world.state.score.home} to ${world.state.score.away}.`);
    }
    if (events & EVENT_SAVE) {
      audio.save();
      announce('Saved by the keeper.');
    }
    if (events & EVENT_STEAL) audio.steal();
    if (events & EVENT_OVER) endGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      // Starting the match eats the press: no shot fires off the kick-off.
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    const clicked = input.resolveClick(world.state);
    if (clicked === 'pass') audio.pass();
    else if (clicked === 'shoot') audio.kick();
    const carrier = world.state.ball.owner;
    if (!carrier || carrier.team !== 'home') return;
    if (actions & ACTION_PASS) {
      // Pass to the teammate furthest up the pitch, the natural one-touch lay-off.
      const mates = world.state.home.filter((m) => m !== carrier && !m.isKeeper);
      let bestMate = null;
      let bestX = -Infinity;
      for (const m of mates) if (m.x > bestX) { bestX = m.x; bestMate = m; }
      if (passBall(world.state, carrier, bestMate)) audio.pass();
    }
    if (actions & ACTION_SHOOT) {
      const aim = aimAtGoal(random, goalXFor('home'), carrier.y);
      if (shootBall(world.state, carrier, aim.x, aim.y)) audio.kick();
    }
  }

  function step() {
    const me = world.state.controlled;
    if (me) {
      const move = input.move();
      me.mx = move.x;
      me.my = move.y;
      me.sprinting = input.isSprinting();
    }
    decide(world.state, random, STEP);
    audio.setCrowd(world.state.crowd);
    const events = world.step(STEP);
    handleEvents(events);
    // A fast-forwarded or staged world can reach full time without the event
    // being seen: the phase itself is the authority, not the flag.
    if (world.state.phase === 'over' && screen === SCREEN_PLAY) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // Attract mode: the teams play themselves behind the title panel.
      const me = world.state.controlled;
      if (me && world.state.phase === 'play') {
        me.mx = Math.max(-1, Math.min(1, (world.state.ball.x - me.x) / 40));
        me.my = Math.max(-1, Math.min(1, (world.state.ball.y - me.y) / 40));
      }
      decide(world.state, random, STEP);
      world.step(STEP);
      if (world.state.phase === 'over') world.reset();
      accumulator = 0;
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now);
  }

  // Leaving the tab pauses a running match rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunday League. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
