import { makeDeck, shuffleDeck } from "./cards.js";
import { compareHands, evaluateHand } from "./hands.js";

export const DEFAULT_STACK = 100;

export const DEFAULT_PLAYERS = [
  { id: "p0", name: "You", kind: "human" },
  { id: "p3", name: "West", kind: "bot" },
  { id: "p1", name: "North", kind: "bot" },
  { id: "p2", name: "East", kind: "bot" }
];

export function newHand(config = {}, rng = Math.random) {
  const ante = config.ante ?? 1;
  const startingStack = config.startingStack ?? DEFAULT_STACK;
  const playerConfigs = config.players ?? DEFAULT_PLAYERS;
  const dealerIndex = config.dealerIndex ?? playerConfigs.length - 1;
  const deck = shuffleDeck(config.deck ?? makeDeck(), rng);
  const players = playerConfigs.map((player, index) => {
    const stack = player.stack ?? startingStack;
    const canAnte = stack >= ante;

    return {
      id: player.id ?? `p${index}`,
      name: player.name ?? `Player ${index + 1}`,
      kind: player.kind ?? "bot",
      cards: [],
      status: canAnte ? "live" : "out",
      seen: false,
      stack: canAnte ? stack - ante : stack,
      contribution: canAnte ? ante : 0
    };
  });

  for (let cardIndex = 0; cardIndex < 3; cardIndex += 1) {
    for (const player of players) {
      if (player.status === "live") {
        player.cards.push(deck.shift());
      }
    }
  }

  const dealer = players[dealerIndex];
  const firstPlayerId = nextLivePlayerIdFromIndex(players, dealerIndex);
  const pot = players.reduce((total, player) => total + player.contribution, 0);

  return {
    handId: config.handId ?? 1,
    ante,
    players,
    deck,
    dealerIndex,
    currentPlayerId: firstPlayerId,
    currentStake: ante,
    pot,
    terminal: firstPlayerId === null,
    winnerId: null,
    endReason: firstPlayerId === null ? "not-enough-players" : null,
    showdown: null,
    history: [
      {
        playerId: null,
        action: { type: "ante" },
        message: `Everyone antes ${ante}. ${dealMessage(dealer)}`
      }
    ]
  };
}

export function legalActions(state, playerId) {
  if (state.terminal || state.currentPlayerId !== playerId) {
    return [];
  }

  const player = getPlayer(state, playerId);
  if (!player || player.status !== "live") {
    return [];
  }

  const actions = [{ type: "fold", label: "Fold" }];

  if (!player.seen) {
    actions.push({ type: "look", label: "Look" });
  }

  const show = showCost(state, playerId);
  if (show !== null && player.stack >= show) {
    actions.push({ type: "show", cost: show, label: `Show ${show}` });
  }

  const minimumBet = player.seen ? state.currentStake * 2 : state.currentStake;
  const maximumBet = player.seen ? state.currentStake * 4 : state.currentStake * 2;
  if (player.stack >= minimumBet) {
    actions.push({ type: "bet", amount: minimumBet, label: `Bet ${minimumBet}` });
  }

  if (maximumBet !== minimumBet && player.stack >= maximumBet) {
    actions.push({ type: "bet", amount: maximumBet, label: `Raise ${maximumBet}` });
  }

  return actions;
}

export function applyAction(state, action) {
  const legal = legalActions(state, state.currentPlayerId);
  const isLegal = legal.some((candidate) => sameAction(candidate, action));

  if (!isLegal) {
    throw new Error(`Illegal action: ${JSON.stringify(action)}`);
  }

  const next = cloneState(state);
  const player = getPlayer(next, next.currentPlayerId);

  if (action.type === "look") {
    player.seen = true;
    addHistory(next, player.id, action, actionMessage(player, "looks at their cards", "look at your cards"));
    return next;
  }

  if (action.type === "fold") {
    player.status = "folded";
    addHistory(next, player.id, action, actionMessage(player, "folds", "fold"));
    return advanceAfterFold(next, player);
  }

  if (action.type === "bet") {
    payIntoPot(next, player, action.amount);
    next.currentStake = player.seen ? action.amount / 2 : action.amount;
    addHistory(next, player.id, action, actionMessage(player, `bets ${action.amount}`, `bet ${action.amount}`));
    next.currentPlayerId = nextLivePlayerId(next, player.id);
    return next;
  }

  if (action.type === "show") {
    return applyShow(next, player, action);
  }

  throw new Error(`Unknown action type: ${action.type}`);
}

export function observationFor(state, viewerId) {
  return {
    handId: state.handId,
    ante: state.ante,
    pot: state.pot,
    currentStake: state.currentStake,
    currentPlayerId: state.currentPlayerId,
    dealerIndex: state.dealerIndex,
    terminal: state.terminal,
    winnerId: state.winnerId,
    endReason: state.endReason,
    viewerId,
    showdown: state.showdown ? publicShowdown(state.showdown) : null,
    players: state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      kind: player.kind,
      status: player.status,
      seen: player.seen,
      stack: player.stack,
      contribution: player.contribution,
      isDealer: index === state.dealerIndex,
      isViewer: player.id === viewerId,
      cards: visibleCardsFor(state, player, viewerId)
    })),
    history: state.history.map((entry) => ({ ...entry }))
  };
}

export function actionKey(action) {
  return action.type === "bet" ? `bet:${action.amount}` : action.type;
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function getPlayer(state, playerId) {
  return state.players.find((player) => player.id === playerId) ?? null;
}

export function livePlayers(state) {
  return state.players.filter((player) => player.status === "live");
}

export function showCost(state, playerId) {
  const player = getPlayer(state, playerId);
  const live = livePlayers(state);

  if (!player || player.status !== "live" || live.length !== 2) {
    return null;
  }

  if (!player.seen) {
    return state.currentStake;
  }

  const opponent = live.find((candidate) => candidate.id !== playerId);
  return opponent.seen ? state.currentStake * 2 : null;
}

function sameAction(left, right) {
  if (left.type !== right.type) {
    return false;
  }

  if (left.type === "bet") {
    return left.amount === right.amount;
  }

  return true;
}

function advanceAfterFold(state, foldingPlayer) {
  const live = livePlayers(state);

  if (live.length === 1) {
    finishHand(state, live[0].id, "folds");
    addHistory(state, live[0].id, { type: "win" }, winMessage(live[0], state.pot));
    return state;
  }

  state.currentPlayerId = nextLivePlayerId(state, foldingPlayer.id);
  return state;
}

function applyShow(state, payer, action) {
  const cost = showCost(state, payer.id);
  const live = livePlayers(state);
  const opponent = live.find((player) => player.id !== payer.id);
  const comparison = compareHands(payer.cards, opponent.cards);
  const winner = comparison > 0 ? payer : comparison < 0 ? opponent : opponent;

  payIntoPot(state, payer, cost);
  state.showdown = {
    payerId: payer.id,
    cost,
    participantIds: live.map((player) => player.id),
    winnerId: winner.id,
    isTie: comparison === 0,
    hands: live.map((player) => ({
      playerId: player.id,
      cards: player.cards.map((card) => ({ ...card })),
      evaluation: evaluateHand(player.cards)
    }))
  };

  finishHand(state, winner.id, comparison === 0 ? "show-tie" : "show");
  addHistory(state, payer.id, action, actionMessage(payer, `pays ${cost} for a show`, `pay ${cost} for a show`));
  addHistory(state, winner.id, { type: "win" }, winMessage(winner, state.pot));
  return state;
}

function finishHand(state, winnerId, reason) {
  const winner = getPlayer(state, winnerId);

  if (winner) {
    winner.stack += state.pot;
  }

  state.terminal = true;
  state.winnerId = winnerId;
  state.endReason = reason;
  state.currentPlayerId = null;
}

function nextLivePlayerId(state, fromPlayerId) {
  const startIndex = state.players.findIndex((player) => player.id === fromPlayerId);

  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const candidate = state.players[(startIndex + offset) % state.players.length];
    if (candidate.status === "live") {
      return candidate.id;
    }
  }

  return null;
}

function visibleCardsFor(state, player, viewerId) {
  const revealedByShow = Boolean(
    state.terminal &&
      state.showdown &&
      state.showdown.participantIds.includes(player.id)
  );
  const ownSeenCards = player.id === viewerId && player.seen;

  if (ownSeenCards || revealedByShow) {
    return player.cards.map((card) => ({ ...card }));
  }

  return player.cards.map(() => null);
}

function addHistory(state, playerId, action, message) {
  state.history.push({
    playerId,
    action: { ...action },
    message
  });
}

function actionMessage(player, thirdPerson, secondPerson) {
  return `${player.name} ${player.name === "You" ? secondPerson : thirdPerson}.`;
}

function dealMessage(dealer) {
  return dealer.name === "You" ? "You deal." : `${dealer.name} deals.`;
}

function winMessage(player, pot) {
  return actionMessage(player, `wins ${pot}`, `win ${pot}`);
}

function payIntoPot(state, player, amount) {
  if (player.stack < amount) {
    throw new Error(`${player.name} cannot afford ${amount}.`);
  }

  player.stack -= amount;
  player.contribution += amount;
  state.pot += amount;
}

function nextLivePlayerIdFromIndex(players, startIndex) {
  for (let offset = 1; offset <= players.length; offset += 1) {
    const candidate = players[(startIndex + offset) % players.length];
    if (candidate.status === "live") {
      return candidate.id;
    }
  }

  return null;
}

function publicShowdown(showdown) {
  return {
    payerId: showdown.payerId,
    cost: showdown.cost,
    participantIds: [...showdown.participantIds],
    winnerId: showdown.winnerId,
    isTie: showdown.isTie
  };
}
