// The screenshot scenes behind ?shot=start|play|word|end. Each one plays the real rules forward
// from a fresh world, steered by a small autopilot that catches the letters of a word the board
// can spell and submits it, so every frame is what a short game really looks like and the same
// seed always gives the same frame. The end scene's pilot never plays, so the letters drown and
// the game ends as a hurried player would end it.
import { STEP } from './config.js';
import { EVENT_ACCEPT, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const WORD_LIMIT_SECONDS = 60;
const END_LIMIT_SECONDS = 600;
/** The pilot reconsiders what to spell this often, in seconds of game time. */
const THINK_EVERY = 0.25;

/**
 * One pilot decision: catch the next letter of the word it is spelling, submit when the word
 * is complete, or pick a new word the board can spell. Returns the events of the steps it
 * drove, so the caller can stop at the first accepted word.
 */
function createPilot(world) {
  let target = null;
  let nextThink = 0;
  return function pilot() {
    const state = world.state;
    if (state.elapsed < nextThink) return 0;
    nextThink = state.elapsed + THINK_EVERY;
    if (target !== null) {
      const spelled = state.tray.map((tile) => tile.letter).join('');
      if (spelled === target) {
        const events = world.submit();
        target = null;
        return events;
      }
      const next = target[spelled.length];
      if (next === undefined || !world.catchLetter(next)) {
        // Give up on this word: release its letters, so the tray is clean for the next one.
        while (world.releaseLast()) {}
        target = null;
      }
      return 0;
    }
    const word = world.findWord();
    if (word !== null) target = word;
    return 0;
  };
}

/**
 * Set `world` to the named scene (start, play, word or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'word' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const pilot = createPilot(world);
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'word') {
    // Play at least a little first, so the board is alive, then stop right after a word is
    // accepted, while its "+N WORD!" feedback is still on screen.
    for (let index = 0; index < WORD_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, false) | pilot();
      if (events & EVENT_OVER) break;
      if (world.state.elapsed >= 12 && (events & EVENT_ACCEPT)) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    if ((world.step(STEP, false) | pilot()) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
