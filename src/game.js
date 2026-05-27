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
  const rules = {
    allowAllIn: Boolean(config.rules?.allowAllIn)
  };
  const startingStack = config.startingStack ?? DEFAULT_STACK;
  const playerConfigs = config.players ?? DEFAULT_PLAYERS;
  const dealerIndex = config.dealerIndex ?? playerConfigs.length - 1;
  const deck = shuffleDeck(config.deck ?? makeDeck(), rng);
  const players = playerConfigs.map((player, index) => {
    const stack = player.stack ?? startingStack;
    const canAnte = stack >= ante;
    const stackAfterAnte = canAnte ? stack - ante : stack;
    let status = "out";
    if (canAnte) {
      status = rules.allowAllIn && stackAfterAnte === 0 ? "all-in" : "live";
    }

    return {
      id: player.id ?? `p${index}`,
      name: player.name ?? `Player ${index + 1}`,
      kind: player.kind ?? "bot",
      cards: [],
      status,
      seen: false,
      stack: stackAfterAnte,
      contribution: canAnte ? ante : 0
    };
  });

  for (let cardIndex = 0; cardIndex < 3; cardIndex += 1) {
    for (const player of players) {
      if (player.status !== "out") {
        player.cards.push(deck.shift());
      }
    }
  }

  const dealer = players[dealerIndex];
  const firstPlayerId = nextLivePlayerIdFromIndex(players, dealerIndex);
  const pot = players.reduce((total, player) => total + player.contribution, 0);
  const contenderCount = players.filter((player) => player.status === "live" || player.status === "all-in").length;

  const state = {
    handId: config.handId ?? 1,
    ante,
    rules,
    players,
    deck,
    dealerIndex,
    currentPlayerId: firstPlayerId,
    currentStake: ante,
    pot,
    terminal: contenderCount < 2,
    winnerId: null,
    winnerIds: [],
    endReason: contenderCount < 2 ? "not-enough-players" : null,
    showdown: null,
    history: [
      {
        playerId: null,
        action: { type: "ante" },
        message: `Everyone antes ${ante}. ${dealMessage(dealer)}`
      }
    ]
  };

  if (!state.terminal && activePlayers(state).length <= 1) {
    resolvePots(state, "all-in");
  }

  return state;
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

  const minimumBet = minimumBetFor(state, player);
  const maximumBet = maximumBetFor(state, player);
  if (player.stack >= minimumBet) {
    actions.push({ type: "bet", amount: minimumBet, label: `Bet ${minimumBet}` });
  }

  if (maximumBet !== minimumBet && player.stack >= maximumBet) {
    actions.push({ type: "bet", amount: maximumBet, label: `Raise ${maximumBet}` });
  }

  if (canShortStackAllIn(state, player, minimumBet, show)) {
    actions.push({ type: "all-in", amount: player.stack, label: `All-in ${player.stack}` });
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
    if (player.stack === 0) {
      player.status = "all-in";
    }
    next.currentStake = player.seen ? action.amount / 2 : action.amount;
    const wentAllIn = player.status === "all-in";
    const message = wentAllIn
      ? actionMessage(player, `bets ${action.amount} and is all-in`, `bet ${action.amount} and are all-in`)
      : actionMessage(player, `bets ${action.amount}`, `bet ${action.amount}`);
    addHistory(next, player.id, action, message);
    return settleOrAdvance(next, player.id);
  }

  if (action.type === "all-in") {
    payIntoPot(next, player, action.amount);
    player.status = "all-in";
    addHistory(next, player.id, action, actionMessage(player, `goes all-in for ${action.amount}`, `go all-in for ${action.amount}`));
    return settleOrAdvance(next, player.id);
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
    rules: { ...(state.rules ?? {}) },
    pot: state.pot,
    currentStake: state.currentStake,
    currentPlayerId: state.currentPlayerId,
    dealerIndex: state.dealerIndex,
    terminal: state.terminal,
    winnerId: state.winnerId,
    winnerIds: [...(state.winnerIds ?? [])],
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
  if (action.type === "bet") {
    return `bet:${action.amount}`;
  }

  if (action.type === "all-in") {
    return `all-in:${action.amount}`;
  }

  return action.type;
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function getPlayer(state, playerId) {
  return state.players.find((player) => player.id === playerId) ?? null;
}

export function activePlayers(state) {
  return state.players.filter((player) => player.status === "live");
}

export function contendingPlayers(state) {
  return state.players.filter((player) => player.status === "live" || player.status === "all-in");
}

export function livePlayers(state) {
  return activePlayers(state);
}

export function showCost(state, playerId) {
  const player = getPlayer(state, playerId);
  const live = activePlayers(state);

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

  if (left.type === "bet" || left.type === "all-in") {
    return left.amount === right.amount;
  }

  return true;
}

function advanceAfterFold(state, foldingPlayer) {
  return settleOrAdvance(state, foldingPlayer.id);
}

function settleOrAdvance(state, fromPlayerId) {
  const contenders = contendingPlayers(state);

  if (contenders.length === 1) {
    finishHand(state, contenders[0].id, "folds");
    addHistory(state, contenders[0].id, { type: "win", amount: state.pot }, winMessage(contenders[0], state.pot));
    return state;
  }

  if (activePlayers(state).length <= 1 && contenders.length > 1) {
    resolvePots(state, "all-in");
    return state;
  }

  state.currentPlayerId = nextLivePlayerId(state, fromPlayerId);
  return state;
}

function applyShow(state, payer, action) {
  const cost = showCost(state, payer.id);
  const live = activePlayers(state);
  const opponent = live.find((player) => player.id !== payer.id);

  payIntoPot(state, payer, cost);
  addHistory(state, payer.id, action, actionMessage(payer, `pays ${cost} for a show`, `pay ${cost} for a show`));

  if (contendingPlayers(state).some((player) => player.status === "all-in")) {
    resolvePots(state, "show", { payerId: payer.id, cost });
    return state;
  }

  const comparison = compareHands(payer.cards, opponent.cards);
  const winner = comparison > 0 ? payer : comparison < 0 ? opponent : opponent;
  state.showdown = {
    payerId: payer.id,
    cost,
    participantIds: live.map((player) => player.id),
    winnerId: winner.id,
    winnerIds: [winner.id],
    isTie: comparison === 0,
    hands: live.map((player) => ({
      playerId: player.id,
      cards: player.cards.map((card) => ({ ...card })),
      evaluation: evaluateHand(player.cards)
    }))
  };

  finishHand(state, winner.id, comparison === 0 ? "show-tie" : "show");
  addHistory(state, winner.id, { type: "win", amount: state.pot }, winMessage(winner, state.pot));
  return state;
}

function finishHand(state, winnerId, reason) {
  const winner = getPlayer(state, winnerId);

  if (winner) {
    winner.stack += state.pot;
  }

  state.terminal = true;
  state.winnerId = winnerId;
  state.winnerIds = winnerId ? [winnerId] : [];
  state.endReason = reason;
  state.currentPlayerId = null;
}

function resolvePots(state, reason, details = {}) {
  const contenders = contendingPlayers(state);
  const pots = buildSidePots(state);
  const payouts = new Map();

  for (const pot of pots) {
    const winnerIds = bestHandPlayerIds(state, pot.eligibleIds);
    const orderedWinnerIds = orderPlayerIdsClockwiseFromDealer(state, winnerIds);
    const baseShare = Math.floor(pot.amount / orderedWinnerIds.length);
    const remainder = pot.amount % orderedWinnerIds.length;

    orderedWinnerIds.forEach((playerId, index) => {
      const share = baseShare + (index < remainder ? 1 : 0);
      payouts.set(playerId, (payouts.get(playerId) ?? 0) + share);
    });

    pot.winnerIds = orderedWinnerIds;
    pot.isTie = orderedWinnerIds.length > 1;
  }

  for (const [playerId, amount] of payouts) {
    const player = getPlayer(state, playerId);
    if (player) {
      player.stack += amount;
    }
  }

  const winnerIds = [...payouts.entries()]
    .filter(([, amount]) => amount > 0)
    .sort((left, right) => right[1] - left[1] || tableOrderIndex(state, left[0]) - tableOrderIndex(state, right[0]))
    .map(([playerId]) => playerId);
  const winnerId = winnerIds[0] ?? null;

  state.showdown = {
    payerId: details.payerId ?? null,
    cost: details.cost ?? null,
    participantIds: contenders.map((player) => player.id),
    winnerId,
    winnerIds,
    isTie: pots.some((pot) => pot.isTie),
    pots: pots.map((pot) => ({
      threshold: pot.threshold,
      amount: pot.amount,
      eligibleIds: [...pot.eligibleIds],
      winnerIds: [...pot.winnerIds],
      isTie: pot.isTie
    })),
    payouts: winnerIds.map((playerId) => ({ playerId, amount: payouts.get(playerId) ?? 0 })),
    hands: contenders.map((player) => ({
      playerId: player.id,
      cards: player.cards.map((card) => ({ ...card })),
      evaluation: evaluateHand(player.cards)
    }))
  };

  state.terminal = true;
  state.winnerId = winnerId;
  state.winnerIds = winnerIds;
  state.endReason = reason;
  state.currentPlayerId = null;

  for (const playerId of winnerIds) {
    const player = getPlayer(state, playerId);
    const amount = payouts.get(playerId) ?? 0;
    addHistory(state, playerId, { type: "win", amount }, winMessage(player, amount));
  }
}

function buildSidePots(state) {
  const contenders = contendingPlayers(state).filter((player) => player.contribution > 0);
  const levels = [...new Set(contenders.map((player) => player.contribution))]
    .sort((left, right) => left - right);
  const pots = [];
  let previous = 0;
  let allocated = 0;

  for (const threshold of levels) {
    // Each threshold adds the next covered layer. Folded chips count as dead money,
    // but only non-folded contenders at that contribution level can win the layer.
    const amount = state.players.reduce((total, player) => {
      return total + Math.max(0, Math.min(player.contribution, threshold) - previous);
    }, 0);

    if (amount > 0) {
      pots.push({
        threshold,
        amount,
        eligibleIds: contenders
          .filter((player) => player.contribution >= threshold)
          .map((player) => player.id),
        winnerIds: [],
        isTie: false
      });
      allocated += amount;
    }

    previous = threshold;
  }

  const unallocated = state.pot - allocated;
  if (unallocated > 0 && pots.length > 0) {
    pots[pots.length - 1].amount += unallocated;
  }

  return pots;
}

function bestHandPlayerIds(state, playerIds) {
  const players = playerIds.map((playerId) => getPlayer(state, playerId)).filter(Boolean);
  let winners = [];

  for (const player of players) {
    if (winners.length === 0) {
      winners = [player];
      continue;
    }

    const comparison = compareHands(player.cards, winners[0].cards);
    if (comparison > 0) {
      winners = [player];
    } else if (comparison === 0) {
      winners.push(player);
    }
  }

  return winners.map((player) => player.id);
}

function orderPlayerIdsClockwiseFromDealer(state, playerIds) {
  const wanted = new Set(playerIds);
  const ordered = [];

  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const player = state.players[(state.dealerIndex + offset) % state.players.length];
    if (wanted.has(player.id)) {
      ordered.push(player.id);
    }
  }

  return ordered;
}

function tableOrderIndex(state, playerId) {
  const index = state.players.findIndex((player) => player.id === playerId);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function minimumBetFor(state, player) {
  return player.seen ? state.currentStake * 2 : state.currentStake;
}

function maximumBetFor(state, player) {
  return player.seen ? state.currentStake * 4 : state.currentStake * 2;
}

function canShortStackAllIn(state, player, minimumBet, show) {
  if (!state.rules?.allowAllIn || player.stack <= 0) {
    return false;
  }

  return player.stack < minimumBet || (show !== null && player.stack < show);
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
    winnerIds: [...(showdown.winnerIds ?? [])],
    isTie: showdown.isTie,
    pots: (showdown.pots ?? []).map((pot) => ({
      threshold: pot.threshold,
      amount: pot.amount,
      eligibleIds: [...pot.eligibleIds],
      winnerIds: [...pot.winnerIds],
      isTie: pot.isTie
    })),
    payouts: (showdown.payouts ?? []).map((payout) => ({ ...payout }))
  };
}
