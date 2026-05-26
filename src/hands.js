import { RANK_VALUE } from "./cards.js";

export const HAND_CATEGORIES = {
  HIGH_CARD: 1,
  PAIR: 2,
  COLOUR: 3,
  NORMAL_RUN: 4,
  STRAIGHT_RUN: 5,
  TRIO: 6
};

export const CATEGORY_NAMES = {
  [HAND_CATEGORIES.HIGH_CARD]: "High card",
  [HAND_CATEGORIES.PAIR]: "Pair",
  [HAND_CATEGORIES.COLOUR]: "Colour",
  [HAND_CATEGORIES.NORMAL_RUN]: "Normal run",
  [HAND_CATEGORIES.STRAIGHT_RUN]: "Straight run",
  [HAND_CATEGORIES.TRIO]: "Trio"
};

export function evaluateHand(cards) {
  if (!Array.isArray(cards) || cards.length !== 3) {
    throw new Error("Flash hands must contain exactly three cards.");
  }

  const values = cards.map((card) => RANK_VALUE[card.rank]);
  const rankCounts = countRanks(cards);
  const isFlush = cards.every((card) => card.suit === cards[0].suit);
  const runScore = getRunScore(values);

  if (rankCounts.size === 1) {
    return result(HAND_CATEGORIES.TRIO, [values[0]]);
  }

  if (runScore !== null && isFlush) {
    return result(HAND_CATEGORIES.STRAIGHT_RUN, [runScore]);
  }

  if (runScore !== null) {
    return result(HAND_CATEGORIES.NORMAL_RUN, [runScore]);
  }

  if (isFlush) {
    return result(HAND_CATEGORIES.COLOUR, sortedDescending(values));
  }

  const pairRank = findRankWithCount(rankCounts, 2);
  if (pairRank !== null) {
    const kicker = values.find((value) => value !== pairRank);
    return result(HAND_CATEGORIES.PAIR, [pairRank, kicker]);
  }

  return result(HAND_CATEGORIES.HIGH_CARD, sortedDescending(values));
}

export function compareHands(leftCards, rightCards) {
  return compareEvaluations(evaluateHand(leftCards), evaluateHand(rightCards));
}

export function compareEvaluations(left, right) {
  const leftTuple = [left.category, ...left.tiebreakers];
  const rightTuple = [right.category, ...right.tiebreakers];
  const length = Math.max(leftTuple.length, rightTuple.length);

  for (let index = 0; index < length; index += 1) {
    const difference = (leftTuple[index] ?? 0) - (rightTuple[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

function result(category, tiebreakers) {
  return {
    category,
    categoryName: CATEGORY_NAMES[category],
    tiebreakers,
    label: CATEGORY_NAMES[category]
  };
}

function countRanks(cards) {
  const counts = new Map();

  for (const card of cards) {
    const value = RANK_VALUE[card.rank];
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return counts;
}

function findRankWithCount(rankCounts, targetCount) {
  for (const [rank, count] of rankCounts.entries()) {
    if (count === targetCount) {
      return rank;
    }
  }

  return null;
}

function getRunScore(values) {
  const uniqueValues = [...new Set(values)].sort((left, right) => left - right);

  if (uniqueValues.length !== 3) {
    return null;
  }

  const isAceTwoThree = uniqueValues[0] === 2 && uniqueValues[1] === 3 && uniqueValues[2] === 14;
  if (isAceTwoThree) {
    return 14;
  }

  const isConsecutive = uniqueValues[0] + 1 === uniqueValues[1] && uniqueValues[1] + 1 === uniqueValues[2];
  if (!isConsecutive) {
    return null;
  }

  return uniqueValues[2] - 1;
}

function sortedDescending(values) {
  return [...values].sort((left, right) => right - left);
}
