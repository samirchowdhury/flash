import test from "node:test";
import assert from "node:assert/strict";

import {
  latestActionAnalysisText,
  payoutText,
  terminalCoachWinnerMessage,
  terminalWinnerMessage
} from "../src/ui-text.js";

const players = [
  { id: "p0", name: "You" },
  { id: "p1", name: "North" },
  { id: "p2", name: "East" }
];

function terminalObservation(overrides = {}) {
  return {
    players,
    winnerId: "p0",
    winnerIds: ["p0"],
    showdown: null,
    ...overrides
  };
}

test("terminal text uses second-person grammar for a human winner and one pot", () => {
  const observation = terminalObservation();

  assert.equal(terminalWinnerMessage(observation), "You win the pot.");
  assert.equal(
    terminalCoachWinnerMessage(observation),
    "You took the pot and added the winnings to your stack. Start a new hand to rotate the dealer."
  );
});

test("terminal text pluralizes pots from side-pot count, not winner count", () => {
  const observation = terminalObservation({
    showdown: {
      pots: [{ amount: 10 }, { amount: 5 }]
    }
  });

  assert.equal(terminalWinnerMessage(observation), "You win the pots.");
  assert.equal(
    terminalCoachWinnerMessage(observation),
    "You took the pots and added the winnings to your stack. Start a new hand to rotate the dealer."
  );
});

test("terminal text keeps neutral stack pronouns for a bot winner", () => {
  const observation = terminalObservation({
    winnerId: "p1",
    winnerIds: ["p1"]
  });

  assert.equal(terminalWinnerMessage(observation), "North wins the pot.");
  assert.equal(
    terminalCoachWinnerMessage(observation),
    "North took the pot and added the winnings to their stack. Start a new hand to rotate the dealer."
  );
});

test("terminal text handles multiple payout winners including the human", () => {
  const observation = terminalObservation({
    winnerId: "p0",
    winnerIds: ["p0", "p1"],
    showdown: {
      pots: [{ amount: 10 }, { amount: 5 }]
    }
  });

  assert.equal(terminalWinnerMessage(observation), "You and North win the pots.");
  assert.equal(
    terminalCoachWinnerMessage(observation),
    "You and North claimed the pots and added the winnings to their stacks. Start a new hand to rotate the dealer."
  );
});

test("payout text uses second-person grammar for You", () => {
  assert.equal(payoutText("You", 10), "You win 10");
  assert.equal(payoutText("North", 10), "North wins 10");
});

test("latest all-in analysis uses second person when the actor is You", () => {
  assert.equal(
    latestActionAnalysisText({ action: { type: "all-in" }, message: "You go all-in for 3." }),
    "You go all-in for 3. You stay in for covered pot layers, but the remaining live players can still create side pots."
  );
  assert.equal(
    latestActionAnalysisText({ action: { type: "all-in" }, message: "North goes all-in for 3." }),
    "North goes all-in for 3. They stay in for covered pot layers, but the remaining live players can still create side pots."
  );
});
