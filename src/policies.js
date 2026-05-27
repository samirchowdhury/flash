import { HAND_CATEGORIES, evaluateHand } from "./hands.js";

export function randomPolicy({ legalActions }, rng = Math.random) {
  if (legalActions.length === 0) {
    return null;
  }

  return legalActions[Math.floor(rng() * legalActions.length)];
}

export function makeSimpleBotPolicy(rng = Math.random) {
  return function chooseAction({ observation, legalActions }) {
    if (legalActions.length === 0) {
      return null;
    }

    const viewer = observation.players.find((player) => player.id === observation.viewerId);
    const look = legalActions.find((action) => action.type === "look");
    const show = legalActions.find((action) => action.type === "show");
    const fold = legalActions.find((action) => action.type === "fold");
    const allIn = legalActions.find((action) => action.type === "all-in");
    const bets = legalActions
      .filter((action) => action.type === "bet")
      .sort((left, right) => left.amount - right.amount);
    const minimumBet = bets[0];
    const maximumBet = bets[bets.length - 1];
    const visibleCards = viewer.cards.filter(Boolean);
    const hand = visibleCards.length === 3 ? evaluateHand(visibleCards) : null;
    const category = hand?.category ?? 0;

    if (allIn && look) {
      return look;
    }

    if (look && rng() < 0.45) {
      return look;
    }

    if (show && (category >= HAND_CATEGORIES.PAIR || rng() < 0.25)) {
      return show;
    }

    if (allIn) {
      if (category >= HAND_CATEGORIES.PAIR) {
        return allIn;
      }

      if (fold && rng() < 0.78) {
        return fold;
      }

      return allIn;
    }

    if (minimumBet && category >= HAND_CATEGORIES.NORMAL_RUN && rng() < 0.55) {
      return maximumBet;
    }

    if (minimumBet && category >= HAND_CATEGORIES.PAIR) {
      return rng() < 0.85 ? minimumBet : maximumBet;
    }

    if (fold && rng() < 0.22) {
      return fold;
    }

    return minimumBet ?? show ?? allIn ?? fold ?? randomPolicy({ legalActions }, rng);
  };
}
