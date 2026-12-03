// The game's rules and state, with no drawing and no browser in it: the raining letter board,
// catching letters into a word, scoring, combos, levels, golden letters, the hint, and the
// drowning letters that cost hearts. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens or sound.
// Every random choice comes from the injected generator, so a seed replays exactly.
import {
  BOARD, COMBO_WINDOW, DROWN_SECONDS, FALL, GOLDEN_EVERY, HINT, LETTER_VALUE,
  LETTER_WEIGHT, LEVEL, LIVES, MIN_WORD, SPAWN, TRAY_MAX, lengthMultiplier,
} from './config.js';
import { WORDS, WORD_ARRAY, canSpell } from './words.js';

export const EVENT_ACCEPT = 1;
export const EVENT_DROWN = 2;
export const EVENT_OVER = 4;
export const EVENT_LEVEL = 8;

/** Weighted letter draw: the weights in config.js add up to this total. */
const WEIGHT_TOTAL = Object.values(LETTER_WEIGHT).reduce((sum, weight) => sum + weight, 0);

function fallInterval(level) {
  return Math.max(FALL.min, FALL.start * FALL.perLevel ** (level - 1));
}

function spawnInterval(level) {
  return Math.max(SPAWN.min, SPAWN.start * SPAWN.perLevel ** (level - 1));
}

export function createWorld(random) {
  const grid = [];
  for (let row = 0; row < BOARD.rows; row += 1) grid.push(new Array(BOARD.cols).fill(null));
  const state = {
    grid,
    tray: [],
    score: 0,
    lives: LIVES,
    level: 1,
    elapsed: 0,
    wordsAccepted: 0,
    combo: 0,
    comboTimer: 0,
    lastAcceptAt: -100,
    spawnTimer: 0.5,
    fallTimer: 0.8,
    spawnCount: 0,
    drownCooldown: 0,
    feedback: { text: '', kind: 'info', until: 0 },
    shakeUntil: 0,
    hintTiles: [],
    hintUntil: 0,
    hintCooldownUntil: 0,
    wordsFound: [],
    lastWord: '',
    lastScore: 0,
  };

  function reset() {
    for (let row = 0; row < BOARD.rows; row += 1) grid[row].fill(null);
    state.tray.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.level = 1;
    state.elapsed = 0;
    state.wordsAccepted = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.lastAcceptAt = -100;
    state.spawnTimer = 0.5;
    state.fallTimer = 0.8;
    state.spawnCount = 0;
    state.drownCooldown = 0;
    state.feedback = { text: '', kind: 'info', until: 0 };
    state.shakeUntil = 0;
    state.hintTiles = [];
    state.hintUntil = 0;
    state.hintCooldownUntil = 0;
    state.wordsFound = [];
    state.lastWord = '';
    state.lastScore = 0;
  }

  function drawLetter() {
    let roll = random() * WEIGHT_TOTAL;
    for (const [letter, weight] of Object.entries(LETTER_WEIGHT)) {
      roll -= weight;
      if (roll < 0) return letter;
    }
    return 'E';
  }

  function spawnLetter() {
    const col = Math.floor(random() * BOARD.cols);
    if (grid[0][col] !== null) return;
    state.spawnCount += 1;
    grid[0][col] = {
      letter: drawLetter(),
      golden: random() < 1 / GOLDEN_EVERY,
      caught: false,
      drown: null,
      row: 0,
      col,
    };
  }

  /** One row down for every tile with room below it; caught tiles are held and stay put. */
  function fallOneRow() {
    for (let row = BOARD.rows - 2; row >= 0; row -= 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = grid[row][col];
        if (tile === null || tile.caught) continue;
        if (grid[row + 1][col] !== null) continue;
        grid[row + 1][col] = tile;
        grid[row][col] = null;
        tile.row = row + 1;
        tile.drown = row + 1 === BOARD.rows - 1 ? DROWN_SECONDS : null;
      }
    }
  }

  /** Drop every column's tiles to the bottom after some were cleared. */
  function settleColumns() {
    for (let col = 0; col < BOARD.cols; col += 1) {
      const kept = [];
      for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
        const tile = grid[row][col];
        if (tile !== null && !tile.caught) kept.push(tile);
      }
      for (let row = 0; row < BOARD.rows; row += 1) grid[row][col] = null;
      for (let index = 0; index < kept.length; index += 1) {
        const row = BOARD.rows - 1 - index;
        grid[row][col] = kept[index];
        kept[index].row = row;
        kept[index].drown = row === BOARD.rows - 1 ? DROWN_SECONDS : null;
      }
    }
  }

  function setFeedback(text, kind, seconds) {
    state.feedback = { text, kind, until: state.elapsed + seconds };
  }

  function uncatch(tile) {
    tile.caught = false;
    tile.drown = tile.row === BOARD.rows - 1 ? DROWN_SECONDS : null;
  }

  function catchTile(tile) {
    if (tile === null || tile.caught || state.tray.length >= TRAY_MAX) return false;
    tile.caught = true;
    tile.drown = null;
    state.tray.push(tile);
    return true;
  }

  /** Catch the lowest tile carrying `letter` (a golden one wins a tie on its row). */
  function catchLetter(letter) {
    if (state.tray.length >= TRAY_MAX) return false;
    let best = null;
    for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = grid[row][col];
        if (tile === null || tile.caught || tile.letter !== letter) continue;
        if (best === null || (tile.golden && !best.golden)) best = tile;
      }
      if (best !== null) break;
    }
    return best === null ? false : catchTile(best);
  }

  function releaseLast() {
    const tile = state.tray.pop();
    if (tile === undefined) return false;
    uncatch(tile);
    return true;
  }

  function releaseTile(tile) {
    const index = state.tray.indexOf(tile);
    if (index < 0) return false;
    state.tray.splice(index, 1);
    uncatch(tile);
    return true;
  }

  /** The board letters not yet caught, as a string, for the hint and the autopilot. */
  function boardLetters() {
    let letters = '';
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = grid[row][col];
        if (tile !== null && !tile.caught) letters += tile.letter;
      }
    }
    return letters;
  }

  /**
   * The tiles that spell `word` on this board, lowest tiles first, or null when the board
   * cannot spell it. Each tile is used once.
   */
  function planWord(word) {
    const used = new Set();
    const tiles = [];
    for (const letter of word) {
      let best = null;
      for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
        for (let col = 0; col < BOARD.cols; col += 1) {
          const tile = grid[row][col];
          if (tile === null || tile.caught || used.has(tile) || tile.letter !== letter) continue;
          if (best === null || (tile.golden && !best.golden)) best = tile;
        }
        if (best !== null) break;
      }
      if (best === null) return null;
      used.add(best);
      tiles.push(best);
    }
    return tiles;
  }

  /** The longest dictionary word the board can spell right now, or null. */
  function findWord() {
    const letters = boardLetters();
    if (letters.length < MIN_WORD) return null;
    const start = Math.floor(random() * WORD_ARRAY.length);
    let best = null;
    for (let offset = 0; offset < WORD_ARRAY.length; offset += 1) {
      const word = WORD_ARRAY[(start + offset) % WORD_ARRAY.length];
      if (word.length < MIN_WORD) continue;
      if (best !== null && word.length <= best.length) continue;
      if (canSpell(word, letters)) best = word;
      if (best !== null && best.length >= 6) break;
    }
    return best;
  }

  function hint() {
    if (state.elapsed < state.hintCooldownUntil) return false;
    const word = findWord();
    if (word === null) {
      setFeedback('No word on the board yet — wait for the rain.', 'info', 2);
      return false;
    }
    const tiles = planWord(word);
    if (tiles === null) return false;
    state.hintTiles = tiles;
    state.hintUntil = state.elapsed + HINT.showSeconds;
    state.hintCooldownUntil = state.elapsed + HINT.cooldownSeconds;
    setFeedback(`Hint: ${word} is up there — catch its letters!`, 'info', HINT.showSeconds);
    return true;
  }

  function submit() {
    const word = state.tray.map((tile) => tile.letter).join('');
    if (state.tray.length < MIN_WORD) {
      setFeedback('Too short — spell 3 letters or more.', 'bad', 2);
      state.shakeUntil = state.elapsed + 0.4;
      return 0;
    }
    if (!WORDS.has(word)) {
      setFeedback(`Not a word: ${word}`, 'bad', 2);
      state.shakeUntil = state.elapsed + 0.4;
      return 0;
    }
    let base = 0;
    for (const tile of state.tray) base += LETTER_VALUE[tile.letter] * (tile.golden ? 3 : 1);
    if (state.elapsed - state.lastAcceptAt <= COMBO_WINDOW) state.combo += 1;
    else state.combo = 1;
    state.lastAcceptAt = state.elapsed;
    state.comboTimer = COMBO_WINDOW;
    const comboMult = Math.min(3, 1 + 0.25 * (state.combo - 1));
    const points = Math.round(base * lengthMultiplier(word.length) * comboMult);
    state.score += points;
    state.lastScore = points;
    state.lastWord = word;
    state.wordsAccepted += 1;
    state.wordsFound.push(word);
    const cleared = state.tray.splice(0, state.tray.length);
    for (const tile of cleared) grid[tile.row][tile.col] = null;
    settleColumns();
    const levelBefore = state.level;
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.wordsAccepted / LEVEL.wordsPerLevel));
    setFeedback(
      `+${points}  ${word}!${state.combo > 1 ? `  Combo x${comboMult.toFixed(2)}` : ''}`,
      'good',
      2.5,
    );
    return state.level > levelBefore ? EVENT_ACCEPT | EVENT_LEVEL : EVENT_ACCEPT;
  }

  /**
   * One fixed step. With `harmless` set (the title screen's backdrop) letters rain and fall
   * but nothing drowns and nothing scores.
   */
  function step(dt, harmless) {
    let events = 0;
    state.elapsed += dt;

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnLetter();
      state.spawnTimer += spawnInterval(state.level);
    }
    state.fallTimer -= dt;
    if (state.fallTimer <= 0) {
      fallOneRow();
      state.fallTimer += fallInterval(state.level);
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.feedback.text !== '' && state.elapsed > state.feedback.until) {
      state.feedback = { text: '', kind: 'info', until: 0 };
    }
    if (state.hintTiles.length > 0 && state.elapsed > state.hintUntil) state.hintTiles = [];

    if (!harmless) {
      if (state.drownCooldown > 0) state.drownCooldown -= dt;
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = grid[BOARD.rows - 1][col];
        if (tile === null || tile.caught || tile.drown === null) continue;
        tile.drown -= dt;
        if (tile.drown > 0) continue;
        // One drowning at a time: after a letter drowns, the next one gets a second of
        // grace, so a cluster of letters expiring together cannot take every heart at once.
        if (state.drownCooldown > 0) {
          tile.drown = 0.01;
          continue;
        }
        grid[BOARD.rows - 1][col] = null;
        state.lives -= 1;
        state.drownCooldown = 1;
        events |= EVENT_DROWN;
        setFeedback('A letter drowned!  -1 heart', 'bad', 2);
        if (state.lives === 0) {
          events |= EVENT_OVER;
          break;
        }
      }
    }
    return events;
  }

  reset();
  return {
    state, reset, step, catchLetter, catchTile, releaseLast, releaseTile,
    submit, hint, findWord, planWord, boardLetters,
  };
}
