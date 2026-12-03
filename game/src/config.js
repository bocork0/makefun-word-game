// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The letter board: 7 columns, 8 rows. Tiles rain from the top row down. */
export const BOARD = { cols: 7, rows: 8, x: 64, y: 72, cell: 70, gap: 5 };

/** The tray holds the letters the player has caught for the word being built. */
export const TRAY_MAX = 8;

export const LIVES = 3;

/** A word needs at least this many letters to count. */
export const MIN_WORD = 3;

/** Seconds a letter may sit on the bottom row before it drowns and costs a heart. */
export const DROWN_SECONDS = 6;

/** Seconds between accepted words that keep the combo alive. */
export const COMBO_WINDOW = 6;

/** One in this many spawned letters is golden (worth triple). */
export const GOLDEN_EVERY = 10;

/** Falling and spawning: each level makes both faster, down to the floors. */
export const FALL = { start: 2, perLevel: 0.9, min: 0.6 };
export const SPAWN = { start: 1, perLevel: 0.92, min: 0.45 };

/** Words accepted per level; speeds stop growing at the last level. */
export const LEVEL = { wordsPerLevel: 5, max: 10 };

/** Seconds of hint highlight, and seconds before the hint can be used again. */
export const HINT = { showSeconds: 3, cooldownSeconds: 5 };

/** Letter values, Scrabble-style: common letters are cheap, rare ones pay. */
export const LETTER_VALUE = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

/** How often each letter rains down, roughly English frequency. */
export const LETTER_WEIGHT = {
  E: 12, A: 9, I: 9, O: 8, N: 6, R: 6, T: 6, L: 4, S: 4, U: 4, D: 4, G: 3,
  B: 2, C: 2, M: 2, P: 2, F: 2, H: 2, V: 2, W: 2, Y: 2, K: 1, J: 1, X: 1,
  Q: 1, Z: 1,
};

/** Length bonus: longer words pay more than the sum of their letters. */
export function lengthMultiplier(length) {
  if (length <= 3) return 1;
  if (length === 4) return 1.5;
  if (length === 5) return 2;
  if (length === 6) return 2.5;
  if (length === 7) return 3;
  return 3.5;
}

export const PALETTE = {
  backdrop: '#0f1420',
  board: '#171d2b',
  boardEdge: '#2a3348',
  cell: '#1f2637',
  tile: '#f2c94c',
  tileText: '#231f0a',
  tileGolden: '#ff9f1c',
  tileCaught: '#4fc3f7',
  tileHint: '#7ee081',
  tileDrown: '#e5534b',
  panel: '#1a2132',
  panelEdge: '#2a3348',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#f2c94c',
  good: '#7ee081',
  bad: '#e5534b',
  danger: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'wordfall.best';
