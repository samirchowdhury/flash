import { cardName, createSeededRng, formatCard } from "./cards.js";
import { HAND_CATEGORIES, evaluateHand } from "./hands.js";
import { DEFAULT_STACK, applyAction, DEFAULT_PLAYERS, legalActions, newHand, observationFor } from "./game.js";
import { makeSimpleBotPolicy } from "./policies.js";

const HUMAN_ID = "p0";
const INITIAL_STACK = DEFAULT_STACK;
let players = DEFAULT_PLAYERS.map((player) => ({ ...player, stack: INITIAL_STACK }));
const rng = createSeededRng(Date.now() % 1000000);
const botPolicies = new Map(players.filter((player) => player.kind === "bot").map((player) => [
  player.id,
  makeSimpleBotPolicy(rng)
]));

const elements = {
  players: document.querySelector("#players"),
  pot: document.querySelector("#pot"),
  stake: document.querySelector("#stake"),
  turn: document.querySelector("#turn"),
  actions: document.querySelector("#actions"),
  coachTitle: document.querySelector("#coach-title"),
  coachPrev: document.querySelector("#coach-prev"),
  coachNext: document.querySelector("#coach-next"),
  coach: document.querySelector("#coach"),
  panelTabs: document.querySelectorAll(".mobile-panel-tab"),
  panels: document.querySelectorAll(".mobile-panel"),
  log: document.querySelector("#log"),
  newHand: document.querySelector("#new-hand"),
  rulesButton: document.querySelector("#rules-button"),
  rulesDialog: document.querySelector("#rules-dialog"),
  rulesPrev: document.querySelector("#rules-prev"),
  rulesNext: document.querySelector("#rules-next"),
  rulesPageTitle: document.querySelector("#rules-page-title"),
  rulesPageBody: document.querySelector("#rules-page-body"),
  rulesPageList: document.querySelector("#rules-page-list")
};

const rulePages = [
  {
    title: "Setup & Hands",
    body: "Flash uses a 52-card deck. Everyone antes, gets three private cards, and can play blind or look to become seen. Ace is high except in the special A-2-3 run.",
    items: [
      "Trio or trail: three cards of one rank. A-A-A is highest; 2-2-2 is lowest.",
      "Straight run: three consecutive cards in one suit. A-2-3 is highest, then A-K-Q, then K-Q-J down to 4-3-2. 2-A-K is not a run.",
      "Normal run: three consecutive cards not all in one suit. It uses the same run order as a straight run.",
      "Colour: three cards of one suit that are not a straight run. Compare highest card, then second, then lowest.",
      "Pair: two cards of one rank. Compare the pair rank first, then the odd card.",
      "High card: none of the above. Compare highest card, then second, then lowest.",
      "Any higher category beats any lower category, so even 4-3-2 as a run beats A-K-J as a colour."
    ]
  },
  {
    title: "Betting & Shows",
    body: "Betting starts left of the dealer and moves clockwise. The current stake starts at the ante and can change throughout the hand.",
    items: [
      "On your turn, fold or make a fresh legal bet. Unlike poker, you do not equalize past contributions.",
      "Blind players bet 1x to 2x the current stake; the stake for the next player becomes the amount paid.",
      "Seen players bet 2x to 4x the current stake; the stake for the next player becomes half the amount paid.",
      "Example: stake is 1, you look, and you bet 2. The stake stays 1, so later your seen options may still be 2 and 4 even if you already put in more than others.",
      "With exactly two live players, a blind player can pay the current stake for a show. A seen player cannot demand a show from a blind opponent.",
      "If both remaining players are seen, either can pay 2x the current stake for a show. Equal shown hands go to the player who did not pay.",
      `In this app everyone starts with ${INITIAL_STACK} chips. If you cannot afford the minimum bet, the house rule lets you go all-in with no reload or top-up.`,
      "All-in players take no more turns and can only win the pot layers covered by their chips; deeper stacks keep playing for side pots."
    ]
  }
];

let state;
let handId = 1;
let nextDealerIndex = players.findIndex((player) => player.id === "p3");
let currentHumanActions = [];
let currentCoachItems = [];
let coachIndex = 0;
let coachSignature = "";
let ruleIndex = 0;
let botTimer = null;
let activeMobilePanel = "coach";

elements.newHand.addEventListener("click", startHand);
elements.actions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action-index]");
  if (!button) {
    return;
  }

  const action = currentHumanActions[Number(button.dataset.actionIndex)];
  state = applyAction(state, action);
  render();
  scheduleBotTurn();
});
elements.coachPrev.addEventListener("click", () => {
  if (currentCoachItems.length <= 1) {
    return;
  }

  coachIndex = (coachIndex - 1 + currentCoachItems.length) % currentCoachItems.length;
  renderCoach();
});
elements.coachNext.addEventListener("click", () => {
  if (currentCoachItems.length <= 1) {
    return;
  }

  coachIndex = (coachIndex + 1) % currentCoachItems.length;
  renderCoach();
});
elements.panelTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    setActiveMobilePanel(tab.dataset.panel);
  });
});
elements.rulesButton.addEventListener("click", () => {
  renderRulePage();
  if (typeof elements.rulesDialog.showModal === "function") {
    elements.rulesDialog.showModal();
  } else {
    elements.rulesDialog.setAttribute("open", "");
  }
});
elements.rulesPrev.addEventListener("click", () => {
  ruleIndex = (ruleIndex - 1 + rulePages.length) % rulePages.length;
  renderRulePage();
});
elements.rulesNext.addEventListener("click", () => {
  ruleIndex = (ruleIndex + 1) % rulePages.length;
  renderRulePage();
});

startHand();

function startHand() {
  clearTimeout(botTimer);
  syncPlayersFromState();
  if (players.filter((player) => player.stack >= 1).length < 2) {
    players = DEFAULT_PLAYERS.map((player) => ({ ...player, stack: INITIAL_STACK }));
    nextDealerIndex = players.findIndex((player) => player.id === "p3");
  }

  state = newHand({ players, dealerIndex: nextDealerIndex, handId, rules: { allowAllIn: true } }, rng);
  handId += 1;
  nextDealerIndex = (nextDealerIndex + 1) % players.length;
  render();
  scheduleBotTurn();
}

function scheduleBotTurn() {
  clearTimeout(botTimer);

  if (state.terminal || state.currentPlayerId === HUMAN_ID) {
    return;
  }

  botTimer = setTimeout(() => {
    const bot = state.players.find((player) => player.id === state.currentPlayerId);
    const policy = botPolicies.get(bot.id);
    const observation = observationFor(state, bot.id);
    const actions = legalActions(state, bot.id);
    const action = policy({ observation, legalActions: actions }) ?? actions[0];
    state = applyAction(state, action);
    render();
    scheduleBotTurn();
  }, 550);
}

function render() {
  const observation = observationFor(state, HUMAN_ID);
  const currentPlayer = observation.players.find((player) => player.id === observation.currentPlayerId);
  const winner = observation.players.find((player) => player.id === observation.winnerId);

  elements.pot.textContent = String(observation.pot);
  elements.stake.textContent = String(observation.currentStake);
  elements.turn.textContent = observation.terminal ? winnerText(observation) || winner?.name || "-" : currentPlayer?.name ?? "-";
  elements.players.innerHTML = observation.players.map(renderPlayer).join("");
  renderActions(observation);
  updateCoachAdvice(observation);
  renderLog(observation);
}

function renderPlayer(player) {
  const classes = [
    "player",
    seatClass(player.id),
    player.id === state.currentPlayerId ? "current" : "",
    player.status === "folded" ? "folded" : "",
    player.status === "all-in" ? "all-in" : "",
    (state.winnerIds ?? [state.winnerId]).includes(player.id) ? "winner" : ""
  ].filter(Boolean).join(" ");
  const badges = [
    player.isDealer ? "Dealer" : "",
    player.seen ? "Seen" : "Blind",
    player.status === "folded" ? "Folded" : "",
    player.status === "all-in" ? "All-in" : ""
  ].filter(Boolean);

  return `
    <article class="${classes}" data-player-id="${escapeHtml(player.id)}">
      <div class="player-header">
        <span class="player-name">${escapeHtml(player.name)}</span>
        <span class="badges">${badges.map((badge) => `<span class="badge">${badge}</span>`).join("")}</span>
      </div>
      <div class="cards">
        ${player.cards.map(renderCard).join("")}
      </div>
      <div class="player-meta">
        <span>Put in ${player.contribution}</span>
        <span>Stack ${player.stack}</span>
      </div>
    </article>
  `;
}

function renderCard(card) {
  const src = card ? `./assets/cards/${formatCard(card)}.svg` : "./assets/cards/back.svg";
  const alt = card ? cardName(card) : "Hidden card";

  if (!card) {
    return `<img class="card back" src="${src}" alt="${alt}">`;
  }

  return `<img class="card" src="${src}" alt="${alt}">`;
}

function renderActions(observation) {
  currentHumanActions = legalActions(state, HUMAN_ID);
  const suggestedKey = actionKeyFor(suggestedAction(observation, currentHumanActions));

  if (observation.terminal) {
    elements.actions.innerHTML = `<div class="message">${escapeHtml(winnerText(observation) || "Someone")} ${observation.winnerIds?.length > 1 ? "win the pots" : "wins the pot"}.</div>`;
    return;
  }

  if (observation.currentPlayerId !== HUMAN_ID) {
    const player = observation.players.find((candidate) => candidate.id === observation.currentPlayerId);
    elements.actions.innerHTML = `<div class="message">${escapeHtml(player?.name ?? "Bot")} is thinking...</div>`;
    return;
  }

  elements.actions.innerHTML = currentHumanActions.map((action, index) => `
    <button type="button" class="${actionKeyFor(action) === suggestedKey ? "suggested" : ""}" data-action-index="${index}">${escapeHtml(action.label ?? labelForAction(action))}</button>
  `).join("");
}

function updateCoachAdvice(observation) {
  const nextItems = buildCoachAdvice(observation);
  const nextSignature = nextItems.join("\n---\n");

  if (nextSignature !== coachSignature) {
    currentCoachItems = nextItems;
    coachSignature = nextSignature;
    coachIndex = 0;
  }

  renderCoach();
}

function renderCoach() {
  const total = currentCoachItems.length || 1;
  const safeIndex = Math.min(coachIndex, total - 1);

  elements.coachTitle.textContent = `Coach ${safeIndex + 1}/${total}`;
  elements.coach.textContent = currentCoachItems[safeIndex] ?? "-";
  elements.coachPrev.disabled = total <= 1;
  elements.coachNext.disabled = total <= 1;
}

function renderRulePage() {
  const page = rulePages[ruleIndex];

  elements.rulesPageTitle.textContent = `${page.title} ${ruleIndex + 1}/${rulePages.length}`;
  elements.rulesPageBody.textContent = page.body;
  elements.rulesPageList.innerHTML = page.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function setActiveMobilePanel(panelName) {
  activeMobilePanel = panelName === "log" ? "log" : "coach";

  elements.panelTabs.forEach((tab) => {
    const isActive = tab.dataset.panel === activeMobilePanel;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  elements.panels.forEach((panel) => {
    const isActive = panel.id === `${activeMobilePanel}-panel`;
    panel.classList.toggle("active", isActive);
  });
}

function renderLog(observation) {
  elements.log.innerHTML = observation.history
    .slice(-10)
    .map((entry) => `<div class="log-entry">${escapeHtml(entry.message)}</div>`)
    .join("");
  elements.log.scrollTop = elements.log.scrollHeight;
}

function labelForAction(action) {
  if (action.type === "bet") {
    return `Bet ${action.amount}`;
  }

  if (action.type === "show") {
    return `Show ${action.cost}`;
  }

  if (action.type === "all-in") {
    return `All-in ${action.amount}`;
  }

  return action.type.slice(0, 1).toUpperCase() + action.type.slice(1);
}

function buildCoachAdvice(observation) {
  const items = [];
  const human = observation.players.find((player) => player.id === HUMAN_ID);
  const actions = legalActions(state, HUMAN_ID);
  const recommendation = suggestedAction(observation, actions);
  const visibleCards = human.cards.filter(Boolean);
  const hand = visibleCards.length === 3 ? evaluateHand(visibleCards) : null;
  const latest = observation.history.at(-1);

  if (observation.terminal) {
    items.push(`${winnerText(observation) || "The winner"} took the pot${observation.showdown?.pots?.length > 1 ? "s" : ""} and added the winnings to their stack. Start a new hand to rotate the dealer.`);
    items.push(terminalAnalysis());
    items.push("A hand can end by folds, by a paid show when exactly two active players remain, or by an all-in showdown when no further betting is possible.");
    return compactAdvice(items);
  }

  if (observation.currentPlayerId !== HUMAN_ID) {
    const actor = observation.players.find((player) => player.id === observation.currentPlayerId);
    items.push(`${actor?.name ?? "A bot"} is acting. Watch how the stake changes before your next decision.`);
    items.push(latestActionAnalysis(latest));
    items.push(`Current stake is ${observation.currentStake}; blind players can bet ${observation.currentStake} or ${observation.currentStake * 2}, while seen players pay double.`);
    return compactAdvice(items);
  }

  const allIn = actions.find((action) => action.type === "all-in");

  if (!human.seen) {
    if (allIn) {
      items.push(`You are short-stacked. You can look first, then either fold or go all-in for ${allIn.amount}.`);
      items.push("Going all-in keeps you eligible only for the pot layers your chips cover; deeper stacks can keep playing for side pots.");
    }
    items.push("Look is the clearest learning move. Betting blind is cheaper, but you are guessing.");
    items.push(`If you stay blind, your bets cost ${observation.currentStake} or ${observation.currentStake * 2}. After looking, your bets cost ${observation.currentStake * 2} or ${observation.currentStake * 4}.`);
    items.push("You are not matching what others put in. Each turn asks for a fresh bet based on the current stake; your earlier chips stay in the pot.");
    items.push("Blind play is mostly about price: you risk less per bet, but you do not know whether your hand deserves pressure.");
    return compactAdvice(items);
  }

  const show = actions.find((action) => action.type === "show");

  if (allIn && hand.category >= HAND_CATEGORIES.PAIR) {
    items.push(`${hand.label}. You cannot cover the minimum bet, but all-in keeps this hand alive for the pot you can cover.`);
  } else if (allIn) {
    items.push(`${hand.label}. All-in is available, but folding is reasonable if this hand is not worth your last ${allIn.amount}.`);
  } else if (show && hand.category >= HAND_CATEGORIES.PAIR) {
    items.push(`${hand.label}. A show is available; use it when you are ready to settle this heads-up pot.`);
  } else if (hand.category >= HAND_CATEGORIES.NORMAL_RUN) {
    items.push(`${hand.label}. This is strong; raising is reasonable if you want pressure.`);
  } else if (hand.category >= HAND_CATEGORIES.PAIR) {
    items.push(`${hand.label}. A minimum bet keeps you in without growing the pot too fast.`);
  } else {
    items.push(`${hand.label}. Folding is fine, or bet the minimum if you want to see what the bots do.`);
  }

  if (recommendation) {
    items.push(`Suggested move: ${labelForAction(recommendation)}. It is highlighted because it fits your current visibility, hand class, and show availability.`);
  }

  items.push(handDetail(hand));
  items.push(actionCostDetail(observation, actions));
  items.push(`Your stack is ${human.stack}. Bets, shows, and all-ins come out of it immediately; winning adds your payout back.`);

  if (show) {
    items.push(`Show costs ${show.cost}. If both shown hands are equal, the player who did not pay for the show wins.`);
  }

  return compactAdvice(items);
}

function suggestedAction(observation, actions) {
  if (observation.terminal || observation.currentPlayerId !== HUMAN_ID || actions.length === 0) {
    return null;
  }

  const human = observation.players.find((player) => player.id === HUMAN_ID);
  const look = actions.find((action) => action.type === "look");
  if (!human.seen && look) {
    return look;
  }

  const visibleCards = human.cards.filter(Boolean);
  const hand = visibleCards.length === 3 ? evaluateHand(visibleCards) : null;
  const show = actions.find((action) => action.type === "show");
  const allIn = actions.find((action) => action.type === "all-in");
  const bets = actions.filter((action) => action.type === "bet").sort((left, right) => left.amount - right.amount);
  const fold = actions.find((action) => action.type === "fold");

  if (show && hand?.category >= HAND_CATEGORIES.PAIR) {
    return show;
  }

  if (allIn) {
    return hand?.category >= HAND_CATEGORIES.PAIR ? allIn : fold ?? allIn;
  }

  if (hand?.category >= HAND_CATEGORIES.NORMAL_RUN) {
    return bets.at(-1) ?? show ?? fold;
  }

  if (hand?.category >= HAND_CATEGORIES.PAIR) {
    return bets[0] ?? show ?? fold;
  }

  return fold ?? bets[0] ?? show;
}

function seatClass(playerId) {
  return {
    p0: "seat-south",
    p1: "seat-north",
    p2: "seat-east",
    p3: "seat-west"
  }[playerId] ?? "";
}

function compactAdvice(items) {
  return [...new Set(items.filter(Boolean))];
}

function handDetail(hand) {
  if (!hand) {
    return "";
  }

  const descriptions = {
    [HAND_CATEGORIES.TRIO]: "A trio is the top class: three cards of the same rank.",
    [HAND_CATEGORIES.STRAIGHT_RUN]: "A straight run is three consecutive cards in one suit. It beats a normal run.",
    [HAND_CATEGORIES.NORMAL_RUN]: "A normal run is three consecutive cards across mixed suits.",
    [HAND_CATEGORIES.COLOUR]: "A colour is three cards in one suit. Compare the high cards if another colour appears.",
    [HAND_CATEGORIES.PAIR]: "A pair compares pair rank first, then the kicker.",
    [HAND_CATEGORIES.HIGH_CARD]: "High-card hands compare the highest card, then the next, then the last."
  };

  return descriptions[hand.category];
}

function actionCostDetail(observation, actions) {
  const bets = actions.filter((action) => action.type === "bet").sort((left, right) => left.amount - right.amount);
  const allIn = actions.find((action) => action.type === "all-in");

  if (allIn) {
    return `All-in for ${allIn.amount} is the short-stack house rule: you stay in for the pot layers your stack can cover, then take no more turns.`;
  }

  if (bets.length === 0) {
    return "";
  }

  return `Your available bets are ${bets.map((bet) => bet.amount).join(" and ")}. Flash does not ask you to equalize past contributions; each turn you either fold or make a new stake-based bet.`;
}

function latestActionAnalysis(entry) {
  if (!entry) {
    return "";
  }

  if (entry.action.type === "bet") {
    return `${entry.message} That changed the pressure point for the table: future legal bets are based on the current stake.`;
  }

  if (entry.action.type === "look") {
    return `${entry.message} Seen players know their cards, but their legal bets are more expensive.`;
  }

  if (entry.action.type === "fold") {
    return `${entry.message} Every fold moves the hand closer to a heads-up show or an uncontested pot.`;
  }

  if (entry.action.type === "all-in") {
    return `${entry.message} They stay in for covered pot layers, but the remaining live players can still create side pots.`;
  }

  return entry.message;
}

function terminalAnalysis() {
  if (!state.showdown) {
    return "The winner took it without a show, so no cards had to be compared.";
  }

  const hands = state.showdown.hands.map((hand) => {
    const player = state.players.find((candidate) => candidate.id === hand.playerId);
    return `${player?.name ?? hand.playerId}: ${hand.evaluation.label}`;
  });
  const payouts = state.showdown.payouts?.map((payout) => {
    const player = state.players.find((candidate) => candidate.id === payout.playerId);
    return `${player?.name ?? payout.playerId} wins ${payout.amount}`;
  });

  if (payouts?.length) {
    const tieNote = state.showdown.isTie ? " Tied all-in pots split, with odd chips awarded clockwise from left of dealer." : "";
    return `All-in result: ${hands.join(" vs ")}. ${payouts.join("; ")}.${tieNote}`;
  }

  const tieNote = state.showdown.isTie ? " Equal hands go to the player who did not pay for the show." : "";

  return `Show result: ${hands.join(" vs ")}.${tieNote}`;
}

function winnerText(observation) {
  const winnerIds = observation.winnerIds?.length ? observation.winnerIds : observation.winnerId ? [observation.winnerId] : [];
  const names = winnerIds
    .map((playerId) => observation.players.find((player) => player.id === playerId)?.name)
    .filter(Boolean);

  if (names.length <= 1) {
    return names[0] ?? "";
  }

  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function syncPlayersFromState() {
  if (!state) {
    return;
  }

  players = players.map((player) => {
    const current = state.players.find((candidate) => candidate.id === player.id);
    return current ? { ...player, stack: current.stack } : player;
  });
}

function actionKeyFor(action) {
  if (!action) {
    return "";
  }

  if (action.type === "bet") {
    return `bet:${action.amount}`;
  }

  if (action.type === "all-in") {
    return `all-in:${action.amount}`;
  }

  return action.type;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
