// Keyboard and pointer input. Letter keys, Backspace and Enter are the wordplay itself; the
// one-shot presses (start or restart, pause, hint) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice. Clicking a
// tile catches that exact tile; clicking a tray letter releases it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SUBMIT = 4;
export const ACTION_BACKSPACE = 8;
export const ACTION_HINT = 16;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['Escape']);
const HINT = new Set(['Slash']);
const LETTER = /^Key[A-Z]$/;

export function createInput(target) {
  let actions = 0;
  const letters = [];
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    // The control keys are checked before the letters: P and H are letters too, so the
    // pause and hint keys must be keys no word needs — Escape pauses, / hints.
    if (event.code === 'Backspace') {
      if (!event.repeat) actions |= ACTION_BACKSPACE;
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_SUBMIT;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (HINT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HINT;
    } else if (LETTER.test(event.code)) {
      if (!event.repeat) letters.push(event.code.slice(3));
    } else return;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing here is held, so there
  // is nothing to let go of on blur.
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  });

  return {
    /** The letter keys pressed since the last call, in order. */
    takeLetters() {
      const taken = letters.splice(0, letters.length);
      return taken;
    },
    /** The pointer clicks since the last call, in canvas pixels. */
    takeClicks() {
      const taken = clicks.splice(0, clicks.length);
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
