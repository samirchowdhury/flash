import test from "node:test";
import assert from "node:assert/strict";

import { parseCard } from "../src/cards.js";
import { HAND_CATEGORIES, compareHands, evaluateHand } from "../src/hands.js";

const hand = (...codes) => codes.map(parseCard);

test("trios compare by rank", () => {
  assert.ok(compareHands(hand("AS", "AH", "AD"), hand("2S", "2H", "2D")) > 0);
});

test("straight run beats normal run", () => {
  assert.equal(evaluateHand(hand("AS", "2S", "3S")).category, HAND_CATEGORIES.STRAIGHT_RUN);
  assert.equal(evaluateHand(hand("AD", "2S", "3S")).category, HAND_CATEGORIES.NORMAL_RUN);
  assert.ok(compareHands(hand("4S", "3S", "2S"), hand("AS", "KD", "QH")) > 0);
});

test("A-2-3 is the highest run, followed by A-K-Q", () => {
  assert.ok(compareHands(hand("AS", "2D", "3H"), hand("AH", "KD", "QS")) > 0);
  assert.ok(compareHands(hand("AH", "KD", "QS"), hand("KS", "QD", "JH")) > 0);
});

test("2-A-K is not a run", () => {
  assert.equal(evaluateHand(hand("2S", "AD", "KH")).category, HAND_CATEGORIES.HIGH_CARD);
  assert.equal(evaluateHand(hand("2S", "AS", "KS")).category, HAND_CATEGORIES.COLOUR);
});

test("colour hands compare highest card downward", () => {
  assert.ok(compareHands(hand("AS", "KS", "JS"), hand("AD", "QD", "JD")) > 0);
  assert.ok(compareHands(hand("8S", "7S", "2S"), hand("8D", "6D", "5D")) > 0);
});

test("pairs compare pair rank before kicker", () => {
  assert.ok(compareHands(hand("AS", "AH", "KD"), hand("KS", "KH", "AD")) > 0);
  assert.ok(compareHands(hand("QS", "QH", "AD"), hand("QD", "QC", "KS")) > 0);
});

test("high cards compare highest card downward", () => {
  assert.ok(compareHands(hand("AS", "KD", "JH"), hand("AH", "KS", "TD")) > 0);
  assert.ok(compareHands(hand("9S", "8D", "6H"), hand("9H", "8S", "5D")) > 0);
});
