import test from "node:test";
import assert from "node:assert/strict";

import { createSeededRng, parseCard } from "../src/cards.js";
import { DEFAULT_PLAYERS, applyAction, legalActions, newHand, observationFor } from "../src/game.js";

const players = [
  { id: "p0", name: "You", kind: "human" },
  { id: "p1", name: "North", kind: "bot" },
  { id: "p2", name: "East", kind: "bot" },
  { id: "p3", name: "West", kind: "bot" }
];

function cardHand(...codes) {
  return codes.map(parseCard);
}

function rulesState(overrides = {}) {
  return {
    handId: 1,
    ante: 1,
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "KD", "JH"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("QS", "QD", "2H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      }
    ],
    deck: [],
    dealerIndex: 1,
    currentPlayerId: "p0",
    currentStake: 2,
    pot: 10,
    rules: { allowAllIn: false },
    terminal: false,
    winnerId: null,
    winnerIds: [],
    endReason: null,
    showdown: null,
    history: [],
    ...overrides
  };
}

function multiwayState(overrides = {}) {
  return {
    handId: 1,
    ante: 1,
    rules: { allowAllIn: true },
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "KD", "JH"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("QS", "QD", "2H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      },
      {
        id: "p2",
        name: "East",
        kind: "bot",
        cards: cardHand("9S", "8D", "4H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      }
    ],
    deck: [],
    dealerIndex: 2,
    currentPlayerId: "p0",
    currentStake: 2,
    pot: 3,
    terminal: false,
    winnerId: null,
    winnerIds: [],
    endReason: null,
    showdown: null,
    history: [],
    ...overrides
  };
}

function sidePotState() {
  return {
    handId: 1,
    ante: 1,
    rules: { allowAllIn: true },
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "AD", "AH"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 5
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("KS", "KD", "2H"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 12
      },
      {
        id: "p2",
        name: "East",
        kind: "bot",
        cards: cardHand("QS", "JD", "9H"),
        status: "live",
        seen: true,
        stack: 10,
        contribution: 20
      },
      {
        id: "p3",
        name: "West",
        kind: "bot",
        cards: cardHand("2C", "7D", "9H"),
        status: "live",
        seen: false,
        stack: 10,
        contribution: 20
      }
    ],
    deck: [],
    dealerIndex: 3,
    currentPlayerId: "p3",
    currentStake: 2,
    pot: 57,
    terminal: false,
    winnerId: null,
    winnerIds: [],
    endReason: null,
    showdown: null,
    history: []
  };
}

test("blind players may fold, look, show, or bet one to two times the current stake", () => {
  const actions = legalActions(rulesState(), "p0");

  assert.deepEqual(actions.map((action) => action.type), ["fold", "look", "show", "bet", "bet"]);
  assert.deepEqual(actions.filter((action) => action.type === "bet").map((action) => action.amount), [2, 4]);
});

test("blind bet updates the current stake to the amount paid", () => {
  const next = applyAction(rulesState(), { type: "bet", amount: 4 });

  assert.equal(next.pot, 14);
  assert.equal(next.currentStake, 4);
  assert.equal(next.currentPlayerId, "p1");
  assert.equal(next.players[0].contribution, 5);
  assert.equal(next.players[0].stack, 95);
});

test("look keeps the turn and switches the player to seen betting rules", () => {
  const afterLook = applyAction(rulesState(), { type: "look" });
  const actions = legalActions(afterLook, "p0");

  assert.equal(afterLook.currentPlayerId, "p0");
  assert.equal(afterLook.players[0].seen, true);
  assert.deepEqual(actions.filter((action) => action.type === "bet").map((action) => action.amount), [4, 8]);
});

test("seen bet updates the current stake to half the amount paid", () => {
  const afterLook = applyAction(rulesState(), { type: "look" });
  const next = applyAction(afterLook, { type: "bet", amount: 8 });

  assert.equal(next.pot, 18);
  assert.equal(next.currentStake, 4);
  assert.equal(next.currentPlayerId, "p1");
  assert.equal(next.players[0].stack, 91);
});

test("folding down to one live player ends the hand", () => {
  const next = applyAction(rulesState(), { type: "fold" });

  assert.equal(next.terminal, true);
  assert.equal(next.winnerId, "p1");
  assert.equal(next.endReason, "folds");
  assert.equal(next.players[1].stack, 109);
});

test("seen player cannot demand a show against a blind opponent", () => {
  const state = rulesState();
  state.players[0].seen = true;

  assert.equal(legalActions(state, "p0").some((action) => action.type === "show"), false);
});

test("both seen players can show for twice the current stake", () => {
  const state = rulesState();
  state.players[0].seen = true;
  state.players[1].seen = true;
  const show = legalActions(state, "p0").find((action) => action.type === "show");

  assert.equal(show.cost, 4);
});

test("equal hands in a show go to the player who did not pay", () => {
  const state = rulesState();
  state.players[0].seen = true;
  state.players[1].seen = true;
  state.players[0].cards = cardHand("AS", "KD", "JH");
  state.players[1].cards = cardHand("AH", "KS", "JD");

  const next = applyAction(state, { type: "show" });

  assert.equal(next.terminal, true);
  assert.equal(next.winnerId, "p1");
  assert.equal(next.endReason, "show-tie");
  assert.equal(next.pot, 14);
  assert.equal(next.showdown.isTie, true);
  assert.equal(next.players[0].stack, 95);
  assert.equal(next.players[1].stack, 113);
});

test("new hands subtract antes from finite stacks", () => {
  const state = newHand({ players, dealerIndex: 3 }, createSeededRng(1));

  assert.equal(state.pot, 4);
  assert.deepEqual(state.players.map((player) => player.stack), [99, 99, 99, 99]);
  assert.deepEqual(state.players.map((player) => player.contribution), [1, 1, 1, 1]);
});

test("history uses second-person grammar for the human player", () => {
  const state = newHand({ players, dealerIndex: 0 }, createSeededRng(1));
  assert.equal(state.history[0].message, "Everyone antes 1. You deal.");

  const headsUp = rulesState({
    currentPlayerId: "p1",
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "KD", "JH"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("QS", "QD", "2H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      }
    ]
  });
  const next = applyAction(headsUp, { type: "fold" });
  assert.equal(next.history.at(-1).message, "You win 10.");
});

test("default table order proceeds clockwise around the displayed seats", () => {
  const westDealerIndex = DEFAULT_PLAYERS.findIndex((player) => player.id === "p3");
  const state = newHand({ players: DEFAULT_PLAYERS, dealerIndex: westDealerIndex }, createSeededRng(1));

  assert.equal(state.history[0].message, "Everyone antes 1. West deals.");
  assert.equal(state.currentPlayerId, "p1");

  const afterNorth = applyAction(state, { type: "fold" });
  assert.equal(afterNorth.currentPlayerId, "p2");

  const afterEast = applyAction(afterNorth, { type: "fold" });
  assert.equal(afterEast.currentPlayerId, "p0");
});

test("unaffordable bets and shows are not legal actions", () => {
  const state = rulesState();
  state.players[0].stack = 3;

  assert.deepEqual(legalActions(state, "p0").map((action) => action.type), ["fold", "look", "show", "bet"]);

  state.players[0].stack = 1;
  assert.deepEqual(legalActions(state, "p0").map((action) => action.type), ["fold", "look"]);
});

test("short-stack all-in is only available when the house rule is enabled", () => {
  const strict = rulesState();
  strict.players[0].stack = 1;
  assert.deepEqual(legalActions(strict, "p0").map((action) => action.type), ["fold", "look"]);

  const allIn = rulesState({ rules: { allowAllIn: true } });
  allIn.players[0].stack = 1;
  assert.deepEqual(legalActions(allIn, "p0").map((action) => action.type), ["fold", "look", "all-in"]);

  const canBet = rulesState({ rules: { allowAllIn: true } });
  canBet.players[0].stack = 3;
  assert.equal(legalActions(canBet, "p0").some((action) => action.type === "all-in"), false);
});

test("short all-in pays the remaining stack without changing the stake", () => {
  const state = multiwayState();
  state.players[0].stack = 1;

  const next = applyAction(state, { type: "all-in", amount: 1 });

  assert.equal(next.terminal, false);
  assert.equal(next.currentStake, 2);
  assert.equal(next.currentPlayerId, "p1");
  assert.equal(next.players[0].status, "all-in");
  assert.equal(next.players[0].stack, 0);
  assert.equal(next.players[0].contribution, 2);
  assert.equal(next.pot, 4);
});

test("exact-stack normal bets update the stake and mark the player all-in", () => {
  const state = multiwayState();
  state.players[0].stack = 2;

  const next = applyAction(state, { type: "bet", amount: 2 });

  assert.equal(next.terminal, false);
  assert.equal(next.currentStake, 2);
  assert.equal(next.currentPlayerId, "p1");
  assert.equal(next.players[0].status, "all-in");
  assert.equal(next.players[0].stack, 0);
  assert.equal(next.players[0].contribution, 3);
  assert.equal(next.pot, 5);
});

test("turn order skips all-in players", () => {
  const state = multiwayState({
    currentPlayerId: "p1",
    pot: 4,
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "AD", "AH"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 2
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("KS", "QD", "2H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      },
      {
        id: "p2",
        name: "East",
        kind: "bot",
        cards: cardHand("QS", "JD", "9H"),
        status: "live",
        seen: false,
        stack: 99,
        contribution: 1
      }
    ]
  });

  const next = applyAction(state, { type: "bet", amount: 2 });

  assert.equal(next.currentPlayerId, "p2");
});

test("side pots pay only the players eligible for each contribution layer", () => {
  const state = sidePotState();

  const next = applyAction(state, { type: "fold" });

  assert.equal(next.terminal, true);
  assert.equal(next.endReason, "all-in");
  assert.deepEqual(next.showdown.pots.map((pot) => pot.amount), [20, 21, 16]);
  assert.deepEqual(next.showdown.pots.map((pot) => pot.winnerIds), [["p0"], ["p1"], ["p2"]]);
  assert.equal(next.players[0].stack, 20);
  assert.equal(next.players[1].stack, 21);
  assert.equal(next.players[2].stack, 26);
});

test("all-in showdowns reveal contending hands but not folded hands", () => {
  const next = applyAction(sidePotState(), { type: "fold" });
  const observation = observationFor(next, "p0");

  assert.deepEqual(observation.players[0].cards, cardHand("AS", "AD", "AH"));
  assert.deepEqual(observation.players[1].cards, cardHand("KS", "KD", "2H"));
  assert.deepEqual(observation.players[2].cards, cardHand("QS", "JD", "9H"));
  assert.deepEqual(observation.players[3].cards, [null, null, null]);
});

test("paid shows with all-in contenders resolve through side pots", () => {
  const state = {
    handId: 1,
    ante: 1,
    rules: { allowAllIn: true },
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "AD", "AH"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 5
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("KS", "KD", "2H"),
        status: "live",
        seen: true,
        stack: 10,
        contribution: 10
      },
      {
        id: "p2",
        name: "East",
        kind: "bot",
        cards: cardHand("QS", "JD", "9H"),
        status: "live",
        seen: true,
        stack: 10,
        contribution: 10
      }
    ],
    deck: [],
    dealerIndex: 2,
    currentPlayerId: "p1",
    currentStake: 2,
    pot: 25,
    terminal: false,
    winnerId: null,
    winnerIds: [],
    endReason: null,
    showdown: null,
    history: []
  };

  const next = applyAction(state, { type: "show" });

  assert.equal(next.endReason, "show");
  assert.equal(next.showdown.cost, 4);
  assert.deepEqual(next.showdown.pots.map((pot) => pot.amount), [15, 10, 4]);
  assert.deepEqual(next.showdown.pots.map((pot) => pot.winnerIds), [["p0"], ["p1"], ["p1"]]);
  assert.equal(next.players[0].stack, 15);
  assert.equal(next.players[1].stack, 20);
});

test("tied all-in pots split with odd chips awarded left of the dealer", () => {
  const state = {
    handId: 1,
    ante: 1,
    rules: { allowAllIn: true },
    players: [
      {
        id: "p0",
        name: "You",
        kind: "human",
        cards: cardHand("AS", "KD", "JH"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 5
      },
      {
        id: "p1",
        name: "North",
        kind: "bot",
        cards: cardHand("AH", "KS", "JD"),
        status: "all-in",
        seen: true,
        stack: 0,
        contribution: 5
      },
      {
        id: "p2",
        name: "East",
        kind: "bot",
        cards: cardHand("2C", "7D", "9H"),
        status: "live",
        seen: false,
        stack: 10,
        contribution: 5
      }
    ],
    deck: [],
    dealerIndex: 2,
    currentPlayerId: "p2",
    currentStake: 2,
    pot: 15,
    terminal: false,
    winnerId: null,
    winnerIds: [],
    endReason: null,
    showdown: null,
    history: []
  };

  const next = applyAction(state, { type: "fold" });

  assert.deepEqual(next.showdown.pots[0].winnerIds, ["p0", "p1"]);
  assert.deepEqual(next.showdown.payouts, [
    { playerId: "p0", amount: 8 },
    { playerId: "p1", amount: 7 }
  ]);
  assert.equal(next.players[0].stack, 8);
  assert.equal(next.players[1].stack, 7);
});

test("observations hide unseen cards and reveal shown hands", () => {
  const state = rulesState();
  let observation = observationFor(state, "p0");

  assert.deepEqual(observation.players[0].cards, [null, null, null]);
  assert.deepEqual(observation.players[1].cards, [null, null, null]);

  const afterLook = applyAction(state, { type: "look" });
  observation = observationFor(afterLook, "p0");
  assert.deepEqual(observation.players[0].cards, cardHand("AS", "KD", "JH"));

  afterLook.players[1].seen = true;
  const afterShow = applyAction(afterLook, { type: "show" });
  observation = observationFor(afterShow, "p0");
  assert.deepEqual(observation.players[1].cards, cardHand("QS", "QD", "2H"));
});

test("deterministic smoke test reaches a terminal state using only legal actions", () => {
  let state = newHand({ players, dealerIndex: 3 }, createSeededRng(9));

  for (let turn = 0; turn < 20 && !state.terminal; turn += 1) {
    const actions = legalActions(state, state.currentPlayerId);
    assert.ok(actions.length > 0);
    const action = actions.find((candidate) => candidate.type === "look")
      ?? actions.find((candidate) => candidate.type === "show")
      ?? actions.find((candidate) => candidate.type === "fold")
      ?? actions[0];
    state = applyAction(state, action);
  }

  assert.equal(state.terminal, true);
  assert.ok(state.winnerId);
});
