export function winnerText(observation) {
  const winnerIds = winnerIdsFor(observation);
  const names = winnerIds
    .map((playerId) => observation.players.find((player) => player.id === playerId)?.name)
    .filter(Boolean);

  return joinNames(names);
}

export function terminalWinnerMessage(observation) {
  const winners = winnersFor(observation);
  const potNoun = potNounFor(observation);

  if (winners.length === 1) {
    return `${winners[0].name} ${winners[0].name === "You" ? "win" : "wins"} the ${potNoun}.`;
  }

  const names = joinNames(winners.map((winner) => winner.name)) || "The winners";
  return `${names} win the ${potNoun}.`;
}

export function terminalCoachWinnerMessage(observation) {
  const winners = winnersFor(observation);
  const potNoun = potNounFor(observation);

  if (winners.length === 1) {
    const winner = winners[0];
    const stackNoun = winner.name === "You" ? "your stack" : "their stack";
    return `${winner.name} took the ${potNoun} and added the winnings to ${stackNoun}. Start a new hand to rotate the dealer.`;
  }

  const names = joinNames(winners.map((winner) => winner.name)) || "The winners";
  return `${names} claimed the ${potNoun} and added the winnings to their stacks. Start a new hand to rotate the dealer.`;
}

export function payoutText(playerName, amount) {
  return `${playerName} ${playerName === "You" ? "win" : "wins"} ${amount}`;
}

export function latestActionAnalysisText(entry) {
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
    const followUp = entry.message.startsWith("You ")
      ? "You stay in for covered pot layers, but the remaining live players can still create side pots."
      : "They stay in for covered pot layers, but the remaining live players can still create side pots.";
    return `${entry.message} ${followUp}`;
  }

  return entry.message;
}

function winnersFor(observation) {
  const winnerIds = winnerIdsFor(observation);
  return winnerIds
    .map((playerId) => observation.players.find((player) => player.id === playerId))
    .filter(Boolean);
}

function winnerIdsFor(observation) {
  return observation.winnerIds?.length ? observation.winnerIds : observation.winnerId ? [observation.winnerId] : [];
}

function potNounFor(observation) {
  return observation.showdown?.pots?.length > 1 ? "pots" : "pot";
}

function joinNames(names) {
  if (names.length <= 1) {
    return names[0] ?? "";
  }

  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
