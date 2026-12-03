// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The board
// sits on the left, the score, hearts, word tray and feedback on the right; the title screen
// carries the rules, so the cover screenshot teaches the game by itself.
import {
  BOARD, DROWN_SECONDS, FIELD, FONT, LETTER_VALUE, LIVES, PALETTE, TRAY_MAX,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The right-hand panel and the word tray inside it. */
const PANEL = { x: 620, y: 72, width: 596, height: 595 };
const TRAY = { x: PANEL.x + 24, y: 300, slot: 62, gap: 8 };
const HINT_BUTTON = { x: PANEL.x + 24, y: 486, width: 150, height: 44 };
const HEART_SIZE = 26;
const HEART_GAP = 10;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function tileRect(row, col) {
  return {
    x: BOARD.x + col * (BOARD.cell + BOARD.gap),
    y: BOARD.y + row * (BOARD.cell + BOARD.gap),
    size: BOARD.cell,
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const levelLabel = cachedLabel('LEVEL ');
  const wordsLabel = cachedLabel('WORDS ');
  const finalLabel = cachedLabel('SCORE ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    view.ratio = ratio;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `700 ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align, baseline) {
    if (!fonts.has(`p${size}`)) fonts.set(`p${size}`, `${size}px ${FONT}`);
    context.font = fonts.get(`p${size}`);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function drawTile(tile, x, y, size, small, hinted) {
    const drowning = tile.drown !== null && tile.drown < DROWN_SECONDS;
    let fill = PALETTE.tile;
    if (tile.golden) fill = PALETTE.tileGolden;
    if (tile.caught) fill = PALETTE.tileCaught;
    roundRect(x, y, size, size, 8);
    context.fillStyle = fill;
    context.fill();
    if (hinted) {
      context.lineWidth = 4;
      context.strokeStyle = PALETTE.tileHint;
      context.stroke();
    } else if (drowning) {
      // A drowning letter pulses red and shows how long it has left.
      const pulse = 0.5 + 0.5 * Math.sin(tile.drown * 10);
      context.lineWidth = 3 + pulse * 2;
      context.strokeStyle = PALETTE.tileDrown;
      context.stroke();
      context.fillStyle = PALETTE.tileDrown;
      context.fillRect(x, y + size - 6, size * (tile.drown / DROWN_SECONDS), 6);
    } else if (tile.caught) {
      context.lineWidth = 3;
      context.strokeStyle = PALETTE.text;
      context.stroke();
    }
    context.fillStyle = tile.caught ? '#0b2536' : PALETTE.tileText;
    text(tile.letter, x + size / 2, y + size / 2 + (small ? 10 : 14), small ? 26 : 34, tile.caught ? '#0b2536' : PALETTE.tileText, 'center', 'middle');
    plainText(String(LETTER_VALUE[tile.letter]), x + size - 8, y + size - 8, small ? 11 : 13, tile.caught ? '#0b2536' : PALETTE.tileText, 'right', 'bottom');
    if (tile.golden && !tile.caught) {
      plainText('★', x + 8, y + 8, 13, PALETTE.tileText, 'left', 'top');
    }
  }

  function drawBoard(state) {
    roundRect(BOARD.x - 12, BOARD.y - 12, BOARD.cols * (BOARD.cell + BOARD.gap) - BOARD.gap + 24, BOARD.rows * (BOARD.cell + BOARD.gap) - BOARD.gap + 24, 12);
    context.fillStyle = PALETTE.board;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = PALETTE.boardEdge;
    context.stroke();
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const rect = tileRect(row, col);
        roundRect(rect.x, rect.y, rect.size, rect.size, 8);
        context.fillStyle = row === BOARD.rows - 1 ? '#2a1e26' : PALETTE.cell;
        context.fill();
      }
    }
    plainText('▼  letters drown on this row  ▼', BOARD.x + (BOARD.cols * (BOARD.cell + BOARD.gap) - BOARD.gap) / 2, BOARD.y + BOARD.rows * (BOARD.cell + BOARD.gap) - BOARD.gap + 30, 15, PALETTE.danger, 'center', 'top');
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = state.grid[row][col];
        if (tile === null) continue;
        const rect = tileRect(row, col);
        drawTile(tile, rect.x, rect.y, rect.size, false, state.hintTiles.includes(tile));
      }
    }
  }

  function drawHearts(lives) {
    const total = LIVES * (HEART_SIZE + HEART_GAP) - HEART_GAP;
    const startX = PANEL.x + PANEL.width - 24 - total;
    const y = PANEL.y + 30;
    plainText('HEARTS', startX - 14, y + HEART_SIZE / 2, 18, PALETTE.muted, 'right', 'middle');
    for (let index = 0; index < LIVES; index += 1) {
      const x = startX + index * (HEART_SIZE + HEART_GAP);
      context.fillStyle = index < lives ? PALETTE.tileDrown : '#3a2330';
      context.beginPath();
      context.arc(x + 8, y + 9, 8, 0, Math.PI * 2);
      context.arc(x + HEART_SIZE - 8, y + 9, 8, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(x, y + 8);
      context.lineTo(x + HEART_SIZE / 2, y + HEART_SIZE);
      context.lineTo(x + HEART_SIZE, y + 8);
      context.closePath();
      context.fill();
    }
  }

  function drawSide(state, best) {
    roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, 12);
    context.fillStyle = PALETTE.panel;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = PALETTE.panelEdge;
    context.stroke();

    text(scoreLabel(state.score), PANEL.x + 24, PANEL.y + 34, 40, PALETTE.text, 'left', 'top');
    plainText(bestLabel(best), PANEL.x + 24, PANEL.y + 88, 18, PALETTE.muted, 'left', 'top');
    drawHearts(state.lives);
    plainText(levelLabel(state.level), PANEL.x + 24, PANEL.y + 122, 20, PALETTE.accent, 'left', 'top');
    plainText(wordsLabel(state.wordsAccepted), PANEL.x + 150, PANEL.y + 122, 20, PALETTE.muted, 'left', 'top');
    if (state.combo > 1) {
      // The label names the score multiplier, the same number the feedback prints.
      const mult = Math.min(3, 1 + 0.25 * (state.combo - 1));
      text(`COMBO x${mult.toFixed(2)}`, PANEL.x + PANEL.width - 24, PANEL.y + 122, 24, PALETTE.good, 'right', 'top');
    }

    // The word being built, as caught tiles in a tray.
    plainText('YOUR WORD — type letters or click tiles, Enter to spell it', TRAY.x, TRAY.y - 12, 16, PALETTE.muted, 'left', 'bottom');
    const shake = state.elapsed < state.shakeUntil ? Math.sin(state.elapsed * 60) * 5 : 0;
    for (let slot = 0; slot < TRAY_MAX; slot += 1) {
      const x = TRAY.x + slot * (TRAY.slot + TRAY.gap) + shake;
      roundRect(x, TRAY.y, TRAY.slot, TRAY.slot, 8);
      context.fillStyle = PALETTE.cell;
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = PALETTE.boardEdge;
      context.stroke();
      const tile = state.tray[slot];
      if (tile !== undefined) drawTile(tile, x, TRAY.y, TRAY.slot, true, false);
    }
    if (state.tray.length === 0) {
      plainText('…', TRAY.x + 8, TRAY.y + TRAY.slot / 2, 26, PALETTE.muted, 'left', 'middle');
    }

    // Feedback: the last thing the game said about the player's word.
    if (state.feedback.text !== '') {
      const color = state.feedback.kind === 'good' ? PALETTE.good : state.feedback.kind === 'bad' ? PALETTE.bad : PALETTE.muted;
      plainText(state.feedback.text, TRAY.x, TRAY.y + TRAY.slot + 34, 22, color, 'left', 'top');
    }

    // Hint button: / shows a word the board can spell.
    const cooling = state.elapsed < state.hintCooldownUntil;
    roundRect(HINT_BUTTON.x, HINT_BUTTON.y, HINT_BUTTON.width, HINT_BUTTON.height, 8);
    context.fillStyle = cooling ? '#2a3040' : PALETTE.tileHint;
    context.fill();
    plainText(cooling ? 'Hint… wait' : '/ — Hint a word', HINT_BUTTON.x + HINT_BUTTON.width / 2, HINT_BUTTON.y + HINT_BUTTON.height / 2, 18, cooling ? PALETTE.muted : '#0e2a12', 'center', 'middle');
    plainText('Backspace releases a letter  •  Esc pauses', HINT_BUTTON.x + HINT_BUTTON.width + 18, HINT_BUTTON.y + HINT_BUTTON.height / 2, 17, PALETTE.muted, 'left', 'middle');

    // The words this game has already spelled, most recent last.
    const found = state.wordsFound.slice(-8);
    if (found.length > 0) {
      plainText(`Spelled: ${found.join('  ·  ')}`, TRAY.x, HINT_BUTTON.y + HINT_BUTTON.height + 30, 18, PALETTE.good, 'left', 'top');
    }
  }

  function drawHeader() {
    text('WORDFALL', BOARD.x, 16, 40, PALETTE.text, 'left', 'top');
    plainText('Catch the falling letters. Spell the storm away.', BOARD.x + 250, 28, 20, PALETTE.muted, 'left', 'top');
  }

  function drawPanel(title, lines, prompt) {
    const width = 760;
    const top = 130;
    const lineHeight = 32;
    const height = top + lines.length * lineHeight + 84;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    roundRect(x, y, width, height, 14);
    context.fillStyle = PALETTE.panel;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = PALETTE.panelEdge;
    context.stroke();
    text(title, FIELD.width / 2, y + 58, 48, PALETTE.text, 'center', 'top');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + top + index * lineHeight, 21, PALETTE.muted, 'center', 'top');
    }
    text(prompt, FIELD.width / 2, y + height - 44, 24, PALETTE.accent, 'center', 'top');
  }

  const TITLE_LINES = [
    'Letters rain from the sky. Catch them, spell words, beat the storm.',
    'Type a letter (or click a tile) to catch it — Enter spells your word.',
    'Words of 3+ letters score. Longer words and rare letters pay more.',
    'Golden letters pay triple. Chain words fast for a combo bonus.',
    'A letter on the bottom row drowns in 6 seconds — and costs a heart.',
    '/ shows a hint. You have 3 hearts. How many words can you spell?',
    '',
  ];
  const PAUSED_LINES = ['The rain is waiting for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the board and side panel, then a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHeader();
    drawBoard(state);
    drawSide(state, best);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[6] = best > 0 ? `Best score so far: ${best}` : 'No best score yet — be the first to spell the storm away.';
      drawPanel('WORDFALL', TITLE_LINES, 'Press Space or click to play');
      return;
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press Esc to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = state.wordsFound.length > 0 ? `Words spelled: ${state.wordsFound.slice(-10).join(', ')}` : 'No words spelled this time.';
      drawPanel('Storm over!', OVER_LINES, 'Press Space or click to play again');
    }
  }

  /** CSS-pixel pointer position to playfield coordinates. */
  function toField(cssX, cssY) {
    return { x: (cssX * view.ratio - view.x) / view.scale, y: (cssY * view.ratio - view.y) / view.scale };
  }

  /** The board cell under a playfield point, or null. */
  function cellAt(x, y) {
    const col = Math.floor((x - BOARD.x) / (BOARD.cell + BOARD.gap));
    const row = Math.floor((y - BOARD.y) / (BOARD.cell + BOARD.gap));
    if (col < 0 || col >= BOARD.cols || row < 0 || row >= BOARD.rows) return null;
    const rect = tileRect(row, col);
    if (x > rect.x + rect.size || y > rect.y + rect.size) return null;
    return { row, col };
  }

  /** The tray slot under a playfield point, or null. */
  function trayAt(x, y) {
    if (y < TRAY.y || y > TRAY.y + TRAY.slot) return null;
    const slot = Math.floor((x - TRAY.x) / (TRAY.slot + TRAY.gap));
    if (slot < 0 || slot >= TRAY_MAX) return null;
    if (x > TRAY.x + slot * (TRAY.slot + TRAY.gap) + TRAY.slot) return null;
    return slot;
  }

  /** The hint button under a playfield point, or null. */
  function hintButtonAt(x, y) {
    if (x >= HINT_BUTTON.x && x <= HINT_BUTTON.x + HINT_BUTTON.width && y >= HINT_BUTTON.y && y <= HINT_BUTTON.y + HINT_BUTTON.height) return true;
    return false;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField, cellAt, trayAt, hintButtonAt };
}
