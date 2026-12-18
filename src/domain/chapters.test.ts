import { describe, expect, it } from 'vitest';
import { AFTER_STORY, closingNote, opensIn, timingOf, whenOf, type Timed } from './chapters';

const anytime: Timed = {};
const fromThree: Timed = { chapter: 3 };
const oneOnly: Timed = { chapter: 1, closes: { chapter: 1, mission: 'Tourist Trap' } };
const untilTwo: Timed = { closes: { chapter: 2 } };
const twoToThree: Timed = { chapter: 2, closes: { chapter: 3 } };

describe('timingOf', () => {
  it('hurries nobody who has not said which chapter they are in', () => {
    for (const thing of [anytime, fromThree, oneOnly, untilTwo]) expect(timingOf(thing, 0)).toBe('open');
  });
  it('tells what has to be done before the chapter ends from what can wait', () => {
    expect(timingOf(oneOnly, 1)).toBe('closing');
    expect(timingOf(untilTwo, 1)).toBe('open');
    expect(timingOf(untilTwo, 2)).toBe('closing');
    expect(timingOf(anytime, 4)).toBe('open');
  });
  it('knows what is not open yet and what is gone', () => {
    expect(timingOf(fromThree, 2)).toBe('ahead');
    expect(timingOf(fromThree, 3)).toBe('open');
    expect(timingOf(oneOnly, 2)).toBe('gone');
    expect(timingOf(twoToThree, AFTER_STORY)).toBe('gone');
    expect(timingOf(anytime, AFTER_STORY)).toBe('open');
  });
});

it('says when something first opens', () => {
  expect(opensIn(fromThree, 3)).toBe(true);
  expect(opensIn(fromThree, 4)).toBe(false);
  expect(opensIn(anytime, 0)).toBe(false);
});

it('names the window in plain words', () => {
  expect(whenOf(anytime)).toBe('Any time');
  expect(whenOf({ chapter: 1 })).toBe('Any time');
  expect(whenOf(fromThree)).toBe('From Chapter 3');
  expect(whenOf(oneOnly)).toBe('Chapter 1 only');
  expect(whenOf(untilTwo)).toBe('Until Chapter 2 ends');
  expect(whenOf(twoToThree)).toBe('Chapters 2 to 3');
  expect(whenOf({ chapter: 0, closes: { chapter: 0 } })).toBe('The prologue only');
  expect(whenOf({ chapter: 1, closes: { chapter: 1, mission: 'Don Gone', inside: true } })).toBe(
    'Only during Don Gone',
  );
});

it('adds what closes it and where to get it later', () => {
  expect(closingNote(oneOnly)).toBe('Closes with Tourist Trap.');
  expect(closingNote({ closes: { chapter: 2, later: 'A copy is in Capri.', unsure: true } })).toBe(
    'Guides disagree about this. If you miss it: A copy is in Capri.',
  );
  expect(closingNote({ closes: { chapter: 1, mission: 'Don Gone', inside: true } })).toBe(
    "A mission in Chapter 1. It can't be replayed.",
  );
  expect(closingNote(anytime)).toBe('');
});
