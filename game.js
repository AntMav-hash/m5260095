const COLORS = ["red", "blue", "green", "yellow"];
const PLAYERS = ["You", "Mia", "Leo", "Ava"];
const AVATARS = ["", "🦊", "🐼", "🐸"];
const opponentEls = document.querySelector("#opponents");
const playerHandEl = document.querySelector("#player-hand");
const discardEl = document.querySelector("#discard-pile");
const statusEl = document.querySelector("#status");
const deckCountEl = document.querySelector("#deck-count");
const handCountEl = document.querySelector("#hand-count");
const currentColorEl = document.querySelector("#current-color");
const drawButton = document.querySelector("#draw-button");
const drawPile = document.querySelector("#draw-pile");
const colorDialog = document.querySelector("#color-dialog");

let state;

function makeDeck() {
  const deck = [];
  for (const color of COLORS) {
    deck.push({ color, value: "0" });
    for (let number = 1; number <= 9; number += 1) {
      deck.push({ color, value: String(number) }, { color, value: String(number) });
    }
    for (const action of ["skip", "reverse", "draw2"]) {
      deck.push({ color, value: action }, { color, value: action });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    deck.push({ color: "wild", value: "wild" }, { color: "wild", value: "wild4" });
  }
  return shuffle(deck);
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function newGame() {
  const deck = makeDeck();
  const players = PLAYERS.map(() => []);
  for (let i = 0; i < 7; i += 1) {
    for (const hand of players) hand.push(deck.pop());
  }

  const firstCardIndex = deck.findIndex((card) => card.color !== "wild" && /^\d$/.test(card.value));
  const firstCard = deck.splice(firstCardIndex, 1)[0];
  state = {
    deck,
    discard: [firstCard],
    players,
    current: 0,
    direction: 1,
    currentColor: firstCard.color,
    drawnCardIndex: null,
    waitingForColor: false,
    gameOver: false,
    message: "Your turn. Play a matching card or draw one.",
  };
  render();
}

function topCard() {
  return state.discard[state.discard.length - 1];
}

function formatValue(value) {
  return {
    skip: "⊘",
    reverse: "⇄",
    draw2: "+2",
    wild: "✦",
    wild4: "+4",
  }[value] ?? value;
}

function canPlay(card) {
  const top = topCard();
  return card.color === "wild" || card.color === state.currentColor || card.value === top.value;
}

function renderCard(card, label, extraClass = "") {
  const element = document.createElement("div");
  element.className = `card ${card.color} ${extraClass}`.trim();
  const value = document.createElement("span");
  value.className = "card-label";
  value.textContent = label;
  element.append(value);
  return element;
}

function render() {
  opponentEls.replaceChildren();
  state.players.slice(1).forEach((hand, index) => {
    const playerIndex = index + 1;
    const player = document.createElement("div");
    player.className = `opponent${state.current === playerIndex ? " is-active" : ""}`;
    player.innerHTML = `<div class="avatar">${AVATARS[playerIndex]}</div><p class="opponent-name">${PLAYERS[playerIndex]}</p><p class="opponent-cards">${hand.length} cards</p>`;
    opponentEls.append(player);
  });

  discardEl.replaceChildren(renderCard(topCard(), formatValue(topCard().value)));
  currentColorEl.textContent = `Color: ${state.currentColor}`;
  currentColorEl.style.color = `var(--${state.currentColor})`;
  deckCountEl.textContent = `${state.deck.length} cards`;
  handCountEl.textContent = `(${state.players[0].length})`;
  statusEl.textContent = state.message;
  drawButton.disabled = state.current !== 0 || state.gameOver || state.waitingForColor || state.drawnCardIndex !== null;
  drawPile.disabled = drawButton.disabled;

  playerHandEl.replaceChildren();
  state.players[0].forEach((card, index) => {
    const element = renderCard(card, formatValue(card.value));
    const playable = canPlay(card);
    const canPlayDrawnCard = state.drawnCardIndex === index;
    const isEnabled = state.current === 0 && !state.gameOver && !state.waitingForColor &&
      (state.drawnCardIndex === null ? playable : canPlayDrawnCard);
    element.setAttribute("role", "button");
    element.setAttribute("tabindex", isEnabled ? "0" : "-1");
    element.setAttribute("aria-label", `${card.color} ${formatValue(card.value)}${playable ? ", playable" : ""}`);
    element.setAttribute("aria-disabled", String(!isEnabled));
    element.classList.toggle("unplayable", !playable);
    element.addEventListener("click", () => isEnabled && playCard(0, index));
    element.addEventListener("keydown", (event) => {
      if (isEnabled && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        playCard(0, index);
      }
    });
    playerHandEl.append(element);
  });
}

function drawCards(playerIndex, count) {
  for (let i = 0; i < count; i += 1) {
    if (state.deck.length === 0) reshuffleDiscard();
    if (state.deck.length === 0) break;
    state.players[playerIndex].push(state.deck.pop());
  }
}

function reshuffleDiscard() {
  if (state.discard.length <= 1) return;
  const currentTop = state.discard.pop();
  state.deck = shuffle(state.discard);
  state.discard = [currentTop];
}

function nextPlayer(steps = 1) {
  state.current = (state.current + state.direction * steps + state.players.length) % state.players.length;
}

function drawForPlayer(playerIndex) {
  drawCards(playerIndex, 1);
  if (playerIndex === 0) {
    const index = state.players[0].length - 1;
    state.drawnCardIndex = canPlay(state.players[0][index]) ? index : null;
    state.message = state.drawnCardIndex === null
      ? "You drew a card. Your turn is over."
      : "You drew a playable card. Play it to continue.";
    if (state.drawnCardIndex === null) {
      nextPlayer();
      advanceTurn();
    }
  } else {
    state.message = `${PLAYERS[playerIndex]} drew a card.`;
    nextPlayer();
    advanceTurn();
  }
}

function playCard(playerIndex, cardIndex) {
  if (state.gameOver || state.current !== playerIndex || state.waitingForColor) return;
  const hand = state.players[playerIndex];
  const card = hand[cardIndex];
  if (!card || !canPlay(card)) return;
  if (state.drawnCardIndex !== null && cardIndex !== state.drawnCardIndex && playerIndex === 0) return;

  hand.splice(cardIndex, 1);
  state.discard.push(card);
  state.drawnCardIndex = null;
  state.currentColor = card.color === "wild" ? state.currentColor : card.color;

  if (hand.length === 0) {
    state.gameOver = true;
    state.message = playerIndex === 0
      ? "You win! Start a new game to play again."
      : `${PLAYERS[playerIndex]} wins! Start a new game to play again.`;
    render();
    return;
  }

  if (card.color === "wild") {
    if (playerIndex === 0) {
      state.waitingForColor = true;
      state.message = "Choose a color.";
      render();
      colorDialog.showModal();
      return;
    }
    state.currentColor = chooseBotColor(hand);
  }

  applyAction(card, playerIndex);
}

function chooseBotColor(hand) {
  const counts = COLORS.map((color) => ({
    color,
    count: hand.filter((card) => card.color === color).length,
  }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].color;
}

function applyAction(card, playerIndex) {
  if (card.value === "reverse") state.direction *= -1;
  if (card.value === "draw2" || card.value === "wild4") {
    nextPlayer();
    const amount = card.value === "draw2" ? 2 : 4;
    drawCards(state.current, amount);
    state.message = `${PLAYERS[state.current]} draws ${amount} cards.`;
    nextPlayer();
  } else if (card.value === "skip") {
    nextPlayer(2);
    state.message = `${PLAYERS[playerIndex]} played Skip.`;
  } else {
    nextPlayer();
    state.message = `${PLAYERS[playerIndex]} played ${formatValue(card.value)}.`;
  }
  advanceTurn();
}

function advanceTurn() {
  render();
  if (!state.gameOver && state.current !== 0) {
    window.setTimeout(playBotTurn, 750);
  } else if (!state.gameOver && state.current === 0) {
    state.message = `Your turn. Color: ${state.currentColor}.`;
    render();
  }
}

function playBotTurn() {
  if (state.current === 0 || state.gameOver) return;
  const playerIndex = state.current;
  const hand = state.players[playerIndex];
  const playableIndex = hand.findIndex((card) => canPlay(card));
  if (playableIndex === -1) {
    drawForPlayer(playerIndex);
    return;
  }
  playCard(playerIndex, playableIndex);
}

drawButton.addEventListener("click", () => {
  if (state.current !== 0 || state.gameOver || state.drawnCardIndex !== null) return;
  drawForPlayer(0);
  render();
});

drawPile.addEventListener("click", () => drawButton.click());

document.querySelector("#new-game").addEventListener("click", newGame);

colorDialog.addEventListener("close", () => {
  if (!state.waitingForColor) return;
  const color = colorDialog.returnValue;
  if (!COLORS.includes(color)) {
    colorDialog.showModal();
    return;
  }
  state.waitingForColor = false;
  state.currentColor = color;
  state.message = `You chose ${color}.`;
  applyAction(topCard(), 0);
});

newGame();
