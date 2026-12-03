// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the falling pattern. ?shot=start|play|word|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DROWN, EVENT_OVER } from './world.js';
import {
  ACTION_BACKSPACE, ACTION_CONFIRM, ACTION_HINT, ACTION_PAUSE, ACTION_SUBMIT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// A handle for automated play-tests (and nothing else): the live world, so a test can read the
// board and drive the same calls the keyboard does.
window.__wordfall = world;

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${LIVES} lives. Type letters to catch them, Enter to spell a word.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const confirm = (actions & ACTION_CONFIRM) !== 0 || (actions & ACTION_SUBMIT) !== 0;
    if (confirm && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (confirm && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if ((actions & ACTION_PAUSE) !== 0 && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & ACTION_PAUSE) !== 0 && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (screen === SCREEN_PLAY) {
      if ((actions & ACTION_SUBMIT) !== 0) {
        const before = world.state.score;
        world.submit();
        if (world.state.score > before) announce(`+${world.state.score - before} points.`);
      }
      if ((actions & ACTION_BACKSPACE) !== 0) world.releaseLast();
      if ((actions & ACTION_HINT) !== 0) world.hint();
    }
  }

  function handleLetters() {
    if (screen !== SCREEN_PLAY) return;
    for (const letter of input.takeLetters()) world.catchLetter(letter);
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      const point = renderer.toField(click.x, click.y);
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      if (renderer.hintButtonAt(point.x, point.y)) {
        world.hint();
        continue;
      }
      const traySlot = renderer.trayAt(point.x, point.y);
      if (traySlot !== null && world.state.tray[traySlot] !== undefined) {
        world.releaseTile(world.state.tray[traySlot]);
        continue;
      }
      const cell = renderer.cellAt(point.x, point.y);
      if (cell !== null) {
        const tile = world.state.grid[cell.row][cell.col];
        if (tile !== null) {
          if (tile.caught) world.releaseTile(tile);
          else world.catchTile(tile);
        }
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, true);
      return;
    }
    const events = world.step(STEP, false);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_DROWN) {
      announce(world.state.lives === 1 ? 'A letter drowned. 1 heart left.' : `A letter drowned. ${world.state.lives} hearts left.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleLetters();
    handleClicks();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting letters drown unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Wordfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
