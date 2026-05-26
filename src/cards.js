export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
export const SUITS = ["C", "D", "H", "S"];

export const RANK_VALUE = Object.fromEntries(RANKS.map((rank, index) => [rank, index + 2]));

export function makeDeck() {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}

export function parseCard(code) {
  if (typeof code !== "string" || code.length < 2) {
    throw new Error(`Invalid card code: ${code}`);
  }

  const suit = code.slice(-1).toUpperCase();
  const rawRank = code.slice(0, -1).toUpperCase();
  const rank = rawRank === "10" ? "T" : rawRank;

  if (!RANK_VALUE[rank] || !SUITS.includes(suit)) {
    throw new Error(`Invalid card code: ${code}`);
  }

  return { rank, suit };
}

export function formatCard(card) {
  return `${card.rank}${card.suit}`;
}

export function cardName(card) {
  const rankNames = {
    A: "Ace",
    K: "King",
    Q: "Queen",
    J: "Jack",
    T: "Ten",
    "9": "Nine",
    "8": "Eight",
    "7": "Seven",
    "6": "Six",
    "5": "Five",
    "4": "Four",
    "3": "Three",
    "2": "Two"
  };
  const suitNames = {
    C: "Clubs",
    D: "Diamonds",
    H: "Hearts",
    S: "Spades"
  };

  return `${rankNames[card.rank]} of ${suitNames[card.suit]}`;
}

export function isRedSuit(suit) {
  return suit === "D" || suit === "H";
}

export function shuffleDeck(deck, rng = Math.random) {
  const shuffled = deck.map((card) => ({ ...card }));

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}

export function createSeededRng(seed = 1) {
  let state = seed >>> 0;

  return function rng() {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
