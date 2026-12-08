// Every tuning number and colour for Sunday League in one place. The match is
// played on a fixed 1280x720 logical pitch; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the stands. Goals sit on its left and right edges. */
export const PITCH = { left: 74, right: 1206, top: 108, bottom: 652 };

/** The goal mouth, centred on the pitch's middle line. */
export const GOAL = { halfHeight: 62, depth: 26, barHeight: 46 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One match minute per real second: a 90-second match is a full 90 minutes. */
export const MATCH_SECONDS = 90;
export const GOLDEN_GOAL_SECONDS = 30;

export const TEAM = {
  home: { name: 'TEAL', full: 'Harbour Teal', kit: '#14b8a6', trim: '#0f766e', shorts: '#ffffff', number: '#ffffff' },
  away: { name: 'AMBER', full: 'Amber Rovers', kit: '#f59e0b', trim: '#b45309', shorts: '#1f2937', number: '#1f2937' },
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 305,
  dribbleSpeed: 185,
  sprintDrain: 34,
  sprintRegen: 22,
  tackleRadius: 19,
  tackleTime: 0.85,
  trapRadius: 26,
};

export const BALL = {
  radius: 8,
  friction: 0.995,
  passSpeed: 560,
  shotSpeed: 820,
  maxSpeed: 900,
  stopSpeed: 12,
};

export const AI = {
  pressRadius: 240,
  shootRange: 285,
  shootChance: 0.55,
  passWhenPressed: 26,
  gkSaveReach: 30,
  runAhead: 70,
};

/** Seconds the crowd celebrates after a goal before the next kick-off. */
export const GOAL_PAUSE = 1.6;

export const PALETTE = {
  backdrop: '#0b1f16',
  stand: '#12291d',
  standDot: '#2c4a38',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: '#e8f5e9',
  goalNet: '#f8fafc',
  goalPost: '#ffffff',
  ball: '#f8fafc',
  ballShadow: 'rgba(0,0,0,0.35)',
  panel: 'rgba(10, 26, 18, 0.88)',
  text: '#f1f5f9',
  muted: '#b6c7bd',
  gold: '#fbbf24',
  home: '#14b8a6',
  away: '#f59e0b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest home win) is kept between visits. */
export const BEST_KEY = 'sunday-league.best';
