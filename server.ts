import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import path from "path";
import { nanoid } from "nanoid";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const PORT = 3000;

// Game State Types
type Suit = "hearts" | "diamonds" | "clubs" | "spades" | "joker";
type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A" | "Joker";

interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  value: number;
}

interface Player {
  id: string;
  name: string;
  hand: Card[];
  isDown: boolean;
  downCards: Card[][]; // Array of sets/runs
  score: number;
  isAI?: boolean;
  personality?: string;
  style?: string;
}

const AI_PROFILES = [
  { name: "Old Man Jenkins", personality: "Conservative", style: "Slow and steady, waits for the perfect hand." },
  { name: "The Shark", personality: "Aggressive", style: "Takes risks, discards high value cards early." },
  { name: "Lucky Lucy", personality: "Balanced", style: "Plays it safe, but knows when to go for it." },
  { name: "Sly Fox", personality: "Strategic", style: "Watches the discard pile closely." },
  { name: "Braveheart", personality: "Risk-taker", style: "Always goes for the big runs." },
  { name: "Quiet Quinn", personality: "Observant", style: "Keeps a low profile until they win." },
  { name: "Fast Eddie", personality: "Speedy", style: "Plays fast and tries to catch others off guard." },
  { name: "Grandma Rose", personality: "Friendly", style: "Just here for the fun, but surprisingly good." }
];

interface GameState {
  id: string;
  players: Player[];
  deck: Card[];
  discardPile: Card[];
  currentTurnIndex: number;
  currentRound: number;
  status: "waiting" | "playing" | "round_end" | "game_end";
}

const ROUND_REQUIREMENTS = [
  "2 Sets of 3",
  "1 Set of 3, 1 Run of 4",
  "2 Runs of 4",
  "3 Sets of 3",
  "2 Sets of 3, 1 Run of 4",
  "1 Set of 3, 2 Runs of 4",
  "3 Runs of 4"
];

let gameState: GameState = {
  id: nanoid(),
  players: [],
  deck: [],
  discardPile: [],
  currentTurnIndex: 0,
  currentRound: 0,
  status: "waiting",
};

// Helper to create a deck
function createDeck(): Card[] {
  const suits: Suit[] = ["hearts", "diamonds", "clubs", "spades"];
  const ranks: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  const deck: Card[] = [];

  // Three decks
  for (let i = 0; i < 3; i++) {
    for (const suit of suits) {
      for (let r = 0; r < ranks.length; r++) {
        const rank = ranks[r];
        let value = r + 2;
        if (rank === "A") value = 11;
        if (["J", "Q", "K"].includes(rank)) value = 10;
        deck.push({ id: nanoid(), suit, rank, value });
      }
    }
    // 2 Jokers per deck
    deck.push({ id: nanoid(), suit: "joker", rank: "Joker", value: 50 });
    deck.push({ id: nanoid(), suit: "joker", rank: "Joker", value: 50 });
  }
  // Shuffle using Fisher-Yates
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function broadcast(data: any) {
  const message = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wss.on("connection", (ws) => {
  console.log("New client connected");

  ws.on("message", (message) => {
    const data = JSON.parse(message.toString());

    switch (data.type) {
      case "JOIN":
        if (gameState.status === "waiting" && gameState.players.length < 8) {
          const newPlayer: Player = {
            id: data.playerId || nanoid(),
            name: data.name || `Player ${gameState.players.length + 1}`,
            hand: [],
            isDown: false,
            downCards: [],
            score: 0,
            isAI: false
          };
          gameState.players.push(newPlayer);
          broadcast({ type: "STATE_UPDATE", state: gameState });
        }
        break;

      case "START_GAME":
        if (gameState.players.length >= 1) {
          // Fill with AI players if less than 5
          if (gameState.players.length < 5) {
            const needed = 5 - gameState.players.length;
            const availableProfiles = [...AI_PROFILES].sort(() => Math.random() - 0.5);
            for (let i = 0; i < needed; i++) {
              const profile = availableProfiles[i];
              gameState.players.push({
                id: nanoid(),
                name: profile.name,
                personality: profile.personality,
                style: profile.style,
                hand: [],
                isDown: false,
                downCards: [],
                score: 0,
                isAI: true
              });
            }
          }
          gameState.status = "playing";
          startRound();
        }
        break;

      case "DRAW":
        handleDraw(data.playerId, data.from);
        break;

      case "DISCARD":
        handleDiscard(data.playerId, data.cardId);
        break;

      case "GO_DOWN":
        handleGoDown(data.playerId, data.sets);
        break;

      case "PLAY_ON_DOWN":
        handlePlayOnDown(data.playerId, data.targetPlayerId, data.setIndex, data.cardId);
        break;
      
      case "RESET":
        gameState = {
          id: nanoid(),
          players: [],
          deck: [],
          discardPile: [],
          currentTurnIndex: 0,
          currentRound: 0,
          status: "waiting",
        };
        broadcast({ type: "STATE_UPDATE", state: gameState });
        break;
    }
  });

  ws.send(JSON.stringify({ type: "STATE_UPDATE", state: gameState }));
});

function startRound() {
  gameState.deck = createDeck();
  gameState.discardPile = [gameState.deck.pop()!];
  gameState.players.forEach((p) => {
    p.hand = gameState.deck.splice(0, 11);
    p.isDown = false;
    p.downCards = [];
  });
  gameState.status = "playing";
  broadcast({ type: "STATE_UPDATE", state: gameState });
}

function handleDraw(playerId: string, from: "deck" | "discard") {
  const player = gameState.players.find((p) => p.id === playerId);
  const currentPlayer = gameState.players[gameState.currentTurnIndex];
  
  if (!player || player.id !== currentPlayer.id) return;

  let card: Card | undefined;
  if (from === "deck") {
    card = gameState.deck.pop();
    if (gameState.deck.length === 0) {
      // Reshuffle discard pile if deck is empty
      const topDiscard = gameState.discardPile.pop()!;
      gameState.deck = gameState.discardPile.sort(() => Math.random() - 0.5);
      gameState.discardPile = [topDiscard];
    }
  } else {
    card = gameState.discardPile.pop();
  }

  if (card) {
    player.hand.push(card);
    broadcast({ type: "STATE_UPDATE", state: gameState });
  }
}

function handleDiscard(playerId: string, cardId: string) {
  const player = gameState.players.find((p) => p.id === playerId);
  const currentPlayer = gameState.players[gameState.currentTurnIndex];

  if (!player || player.id !== currentPlayer.id) return;

  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) return;

  const [card] = player.hand.splice(cardIndex, 1);
  gameState.discardPile.push(card);

  // Check for win
  if (player.hand.length === 0) {
    endRound(player);
  } else {
    gameState.currentTurnIndex = (gameState.currentTurnIndex + 1) % gameState.players.length;
    broadcast({ type: "STATE_UPDATE", state: gameState });
    checkAITurn();
  }
}

function checkAITurn() {
  const currentPlayer = gameState.players[gameState.currentTurnIndex];
  if (currentPlayer && currentPlayer.isAI && gameState.status === "playing") {
    setTimeout(() => {
      performAITurn(currentPlayer);
    }, 2000); // 2 second delay for realism
  }
}

function performAITurn(ai: Player) {
  // 1. Draw
  // Simple AI: Always draw from deck
  handleDraw(ai.id, "deck");

  // 2. Discard
  setTimeout(() => {
    const randomCard = ai.hand[Math.floor(Math.random() * ai.hand.length)];
    if (randomCard) {
      handleDiscard(ai.id, randomCard.id);
    }
  }, 1500);
}

function handleGoDown(playerId: string, sets: Card[][]) {
  const player = gameState.players.find((p) => p.id === playerId);
  if (!player || player.isDown) return;

  // Validation: One Joker per set/run
  for (const set of sets) {
    const jokerCount = set.filter(c => c.rank === "Joker").length;
    if (jokerCount > 1) {
      console.log("Validation failed: More than one Joker in a set/run");
      return;
    }
  }
  
  // Remove cards from hand
  sets.forEach(set => {
    set.forEach(card => {
      const idx = player.hand.findIndex(c => c.id === card.id);
      if (idx !== -1) player.hand.splice(idx, 1);
    });
  });

  player.isDown = true;
  player.downCards = sets;
  broadcast({ type: "STATE_UPDATE", state: gameState });
}

function handlePlayOnDown(playerId: string, targetPlayerId: string, setIndex: number, cardId: string) {
  const player = gameState.players.find(p => p.id === playerId);
  const targetPlayer = gameState.players.find(p => p.id === targetPlayerId);
  if (!player || !targetPlayer || !player.isDown || !targetPlayer.isDown) return;

  const cardIdx = player.hand.findIndex(c => c.id === cardId);
  if (cardIdx === -1) return;

  const card = player.hand[cardIdx];
  
  // Validation: One Joker per set/run
  if (card.rank === "Joker") {
    const jokerCount = targetPlayer.downCards[setIndex].filter(c => c.rank === "Joker").length;
    if (jokerCount >= 1) {
      console.log("Validation failed: Target set already has a Joker");
      return;
    }
  }

  player.hand.splice(cardIdx, 1);
  targetPlayer.downCards[setIndex].push(card);
  
  if (player.hand.length === 0) {
    endRound(player);
  } else {
    broadcast({ type: "STATE_UPDATE", state: gameState });
  }
}

function endRound(winner: Player) {
  gameState.status = "round_end";
  
  // Calculate scores
  gameState.players.forEach(p => {
    let roundScore = 0;
    p.hand.forEach(c => {
      if (c.rank === "Joker") roundScore += 50;
      else if (["J", "Q", "K", "10"].includes(c.rank)) roundScore += 10;
      else if (c.rank === "A") roundScore += 15;
      else roundScore += 5;
    });
    p.score += roundScore;
  });

  if (gameState.currentRound === 6) {
    gameState.status = "game_end";
  } else {
    gameState.currentRound++;
  }
  
  broadcast({ type: "STATE_UPDATE", state: gameState });
}

async function start() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start();
