// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 pitch is scaled to fit the window and centred. Everything is
// painted in canvas code — grass stripes, marked lines, nets, kits, a crowd
// of dots that bounces when a goal goes in — no image files anywhere.
import { FIELD, FONT, GOAL, GOLDEN_GOAL_SECONDS, PALETTE, PITCH, TEAM } from './config.js';
import { MID_Y } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, top: 470, height: 196 };
const KEEPER_KIT = { home: '#7c3aed', away: '#dc2626' };

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trail = [];
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight || '');
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawCrowd(state, now) {
    // Dots in the stands around the pitch; they bounce with the excitement.
    const bounce = 1 + state.crowd * 7;
    for (let i = 0; i < 340; i += 1) {
      const side = i % 4;
      let x;
      let y;
      if (side === 0) { x = 16 + hash(i) * (FIELD.width - 32); y = 78 + hash(i + 50) * 22; }
      else if (side === 1) { x = 16 + hash(i) * (FIELD.width - 32); y = 664 + hash(i + 50) * 40; }
      else if (side === 2) { x = 12 + hash(i + 9) * 48; y = 90 + hash(i) * (FIELD.height - 180); }
      else { x = FIELD.width - 60 + hash(i + 9) * 48; y = 90 + hash(i) * (FIELD.height - 180); }
      const hop = Math.abs(Math.sin(now * 0.004 + i * 0.7)) * bounce * hash(i + 3);
      const bright = hash(i + 7);
      const color = bright > 0.86 ? '#fbbf24' : bright > 0.72 ? '#e2e8f0' : bright > 0.6 ? '#f87171' : PALETTE.standDot;
      circle(x, y - hop, 3.4, color);
    }
  }

  function drawPitch() {
    // Mowing stripes.
    for (let i = 0; i < 8; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      const w = (PITCH.right - PITCH.left) / 8;
      context.fillRect(PITCH.left + i * w, PITCH.top, w + 1, PITCH.bottom - PITCH.top);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2.5;
    // Boundary, halfway line and centre circle.
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    context.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, MID_Y, 72, 0, Math.PI * 2);
    context.stroke();
    circle((PITCH.left + PITCH.right) / 2, MID_Y, 4, PALETTE.line);
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(gx, gx + dir * 128), MID_Y - 108, 128, 216);
      context.strokeRect(Math.min(gx, gx + dir * 52), MID_Y - 62, 52, 124);
      context.beginPath();
      context.arc(gx + dir * 92, MID_Y, 3, 0, Math.PI * 2);
      context.fillStyle = PALETTE.line;
      context.fill();
      // Corner arcs.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        context.beginPath();
        context.arc(gx, cy, 14, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      // Net box behind the line.
      context.fillStyle = 'rgba(248, 250, 252, 0.16)';
      context.fillRect(Math.min(gx, gx + dir * GOAL.depth), MID_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const y = MID_Y - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 4;
        context.beginPath();
        context.moveTo(gx, y);
        context.lineTo(gx + dir * GOAL.depth, y);
        context.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const x = gx + dir * (i * GOAL.depth) / 3;
        context.beginPath();
        context.moveTo(x, MID_Y - GOAL.halfHeight);
        context.lineTo(x, MID_Y + GOAL.halfHeight);
        context.stroke();
      }
      // Posts and crossbar.
      context.fillStyle = PALETTE.goalPost;
      context.fillRect(gx - 3, MID_Y - GOAL.halfHeight - 3, 6, 6);
      context.fillRect(gx - 3, MID_Y + GOAL.halfHeight - 3, 6, 6);
      context.fillRect(gx - 2, MID_Y - GOAL.halfHeight, 4, GOAL.halfHeight * 2);
    }
  }

  function drawPlayer(p, controlled) {
    // Shadow, then the kit: a circle body, a trim ring, a number, a nose.
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(p.x + 2, p.y + 9, 13, 5, 0, 0, Math.PI * 2);
    context.fill();
    if (controlled) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, 19, 0, Math.PI * 2);
      context.stroke();
      // Stamina bar above the controlled player.
      context.fillStyle = 'rgba(0,0,0,0.5)';
      context.fillRect(p.x - 18, p.y - 30, 36, 6);
      context.fillStyle = p.stamina > 30 ? PALETTE.gold : '#ef4444';
      context.fillRect(p.x - 17, p.y - 29, 34 * (p.stamina / 100), 4);
    }
    const kit = p.isKeeper ? KEEPER_KIT[p.team] : TEAM[p.team].kit;
    circle(p.x, p.y, 13, kit);
    context.strokeStyle = TEAM[p.team].trim;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, 13, 0, Math.PI * 2);
    context.stroke();
    // Facing tick.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(p.x + p.facing * 15, p.y);
    context.stroke();
    text(String(p.num), p.x, p.y + 4.5, 13, TEAM[p.team].number, 'center', 'bold');
  }

  function drawBall(state) {
    const ball = state.ball;
    trail.push({ x: ball.x, y: ball.y - ball.z, z: ball.z });
    if (trail.length > 9) trail.shift();
    // Motion trail: the ball reads at speed.
    for (let i = 0; i < trail.length; i += 1) {
      const t = trail[i];
      context.fillStyle = `rgba(248, 250, 252, ${0.05 + (i / trail.length) * 0.16})`;
      context.beginPath();
      context.arc(t.x, t.y, 4 + (i / trail.length) * 4, 0, Math.PI * 2);
      context.fill();
    }
    // Shadow on the ground, then the ball itself, lifted by its height.
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 5, 9 - Math.min(4, ball.z * 0.05), 4, 0, 0, Math.PI * 2);
    context.fill();
    circle(ball.x, ball.y - ball.z, BALL_R, PALETTE.ball);
    context.strokeStyle = '#94a3b8';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y - ball.z, BALL_R, 0, Math.PI * 2);
    context.stroke();
    circle(ball.x - 2.5, ball.y - ball.z - 2.5, 2.2, '#1e293b');
    circle(ball.x + 3, ball.y - ball.z + 2, 1.8, '#1e293b');
    circle(ball.x + 1, ball.y - ball.z - 3.5, 1.6, '#1e293b');
  }

  function clockText(state) {
    const minutes = Math.min(90 + GOLDEN_GOAL_SECONDS, Math.floor(state.elapsed));
    const shown = state.goldenGoal ? minutes : Math.min(90, minutes);
    return `${shown}'`;
  }

  function drawScoreboard(state) {
    const cx = FIELD.width / 2;
    context.fillStyle = 'rgba(6, 20, 13, 0.92)';
    context.beginPath();
    context.roundRect(cx - 330, 10, 660, 56, 10);
    context.fill();
    context.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(cx - 330, 10, 660, 56, 10);
    context.stroke();
    text(TEAM.home.name, cx - 312, 47, 26, TEAM.home.kit, 'left', 'bold');
    text(String(state.score.home), cx - 70, 49, 34, PALETTE.text, 'center', 'bold');
    text('—', cx, 47, 26, PALETTE.muted, 'center', 'bold');
    text(String(state.score.away), cx + 70, 49, 34, PALETTE.text, 'center', 'bold');
    text(TEAM.away.name, cx + 312, 47, 26, TEAM.away.kit, 'right', 'bold');
    text(clockText(state), cx + 178, 47, 26, PALETTE.gold, 'center', 'bold');
    if (state.goldenGoal) {
      // A small tag under the bar: the clock already says the extra minutes.
      context.fillStyle = 'rgba(251, 191, 36, 0.92)';
      context.beginPath();
      context.roundRect(cx - 92, 72, 184, 26, 8);
      context.fill();
      text('GOLDEN GOAL', cx, 91, 15, '#1c1917', 'center', 'bold');
    }
  }

  function drawGoalBanner(state) {
    const team = state.goalTeam;
    const color = team ? TEAM[team].kit : PALETTE.gold;
    context.fillStyle = 'rgba(6, 20, 13, 0.72)';
    context.fillRect(0, 150, FIELD.width, 110);
    text('GOAL!', FIELD.width / 2, 218, 64, color, 'center', 'bold');
    text(
      team ? `${TEAM[team].full} score — ${state.score.home} : ${state.score.away}` : '',
      FIELD.width / 2, 246, 22, PALETTE.text, 'center',
    );
  }

  function drawPanel(title, lines, prompt) {
    const x = (FIELD.width - PANEL.width) / 2;
    const y = PANEL.top;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, PANEL.height, 12);
    context.fill();
    context.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, PANEL.height, 12);
    context.stroke();
    text(title, FIELD.width / 2, y + 52, 42, PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 92 + i * 28, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + PANEL.height - 22, 21, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: stands, pitch, players, ball, scoreboard, then a panel. */
  function draw(state, screen, best, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawCrowd(state, now || 0);
    drawPitch();
    drawGoals();
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of ordered) drawPlayer(p, screen === SCREEN_PLAY && p === state.controlled);
    drawBall(state);
    drawScoreboard(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('Sunday League', [
        'Last-Minute Winners — a 90-second five-a-side match.',
        'Move WASD / arrows · X pass · Space shoot · Shift sprint.',
        'Click a teammate to pass, click toward goal to shoot.',
      ], 'Press Space or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The ball waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const result = state.result;
      const title = result === 'draw'
        ? 'Full time — a draw'
        : result === 'home' ? 'Full time — Teal win!' : 'Full time — Amber win!';
      const lines = [
        `${TEAM.home.full} ${state.score.home} — ${state.score.away} ${TEAM.away.full}`,
        `Shots ${state.stats.homeShots} — ${state.stats.awayShots} · Passes ${state.stats.homePasses} — ${state.stats.awayPasses}`,
        best > 0 ? `Biggest Teal win so far: ${best} goals` : 'First match on the books.',
      ];
      drawPanel(title, lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

const BALL_R = 8;
