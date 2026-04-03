import { useState, useEffect, useRef } from "react";
import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Trophy, 
  Users, 
  Play, 
  ArrowRight, 
  RotateCcw, 
  Layers, 
  User as UserIcon,
  ChevronRight,
  Info
} from "lucide-react";

// Types from server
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
  downCards: Card[][];
  score: number;
  isAI?: boolean;
  personality?: string;
  style?: string;
}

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

const SUIT_COLORS = {
  hearts: "text-red-500",
  diamonds: "text-red-500",
  clubs: "text-slate-800",
  spades: "text-slate-800",
  joker: "text-purple-600"
};

const SUIT_SYMBOLS = {
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
  spades: "♠",
  joker: "★"
};

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [playerId, setPlayerId] = useState<string>("");
  const [name, setName] = useState("");
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [pendingSets, setPendingSets] = useState<Card[][]>([]);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const storedId = localStorage.getItem("shanghai_player_id") || Math.random().toString(36).substring(7);
    localStorage.setItem("shanghai_player_id", storedId);
    setPlayerId(storedId);

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}`);
    socketRef.current = socket;

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "STATE_UPDATE") {
        setGameState(data.state);
      }
    };

    return () => socket.close();
  }, []);

  const joinGame = () => {
    if (!name.trim()) return;
    socketRef.current?.send(JSON.stringify({ type: "JOIN", playerId, name }));
  };

  const startGame = () => {
    socketRef.current?.send(JSON.stringify({ type: "START_GAME" }));
  };

  const drawCard = (from: "deck" | "discard") => {
    socketRef.current?.send(JSON.stringify({ type: "DRAW", playerId, from }));
  };

  const discardCard = (cardId: string) => {
    socketRef.current?.send(JSON.stringify({ type: "DISCARD", playerId, cardId }));
    setSelectedCards([]);
  };

  const addToSet = () => {
    if (selectedCards.length === 0) return;
    const me = gameState?.players.find(p => p.id === playerId);
    if (!me) return;

    const cards = me.hand.filter(c => selectedCards.includes(c.id));
    setPendingSets([...pendingSets, cards]);
    setSelectedCards([]);
  };

  const goDown = () => {
    socketRef.current?.send(JSON.stringify({ type: "GO_DOWN", playerId, sets: pendingSets }));
    setPendingSets([]);
  };

  const playOnDown = (targetPlayerId: string, setIndex: number) => {
    if (selectedCards.length !== 1) return;
    socketRef.current?.send(JSON.stringify({ 
      type: "PLAY_ON_DOWN", 
      playerId, 
      targetPlayerId, 
      setIndex, 
      cardId: selectedCards[0] 
    }));
    setSelectedCards([]);
  };

  const resetGame = () => {
    socketRef.current?.send(JSON.stringify({ type: "RESET" }));
  };

  const [sortBy, setSortBy] = useState<"value" | "suit">("value");

  if (!gameState) return <div className="flex items-center justify-center h-screen bg-slate-950 text-white font-mono">INITIALIZING SHANGHAI ENGINE...</div>;

  const me = gameState.players.find(p => p.id === playerId);
  const myIndex = gameState.players.findIndex(p => p.id === playerId);
  const isMyTurn = me && gameState.players[gameState.currentTurnIndex]?.id === playerId;

  const sortedHand = me?.hand ? [...me.hand].sort((a, b) => {
    if (sortBy === "value") {
      // High to Low: Joker (50), A (11), K/Q/J (10), 10...2
      if (a.value !== b.value) return b.value - a.value;
      return a.suit.localeCompare(b.suit);
    } else {
      // By Suit: hearts, diamonds, clubs, spades, joker
      const suitOrder = { hearts: 0, diamonds: 1, clubs: 2, spades: 3, joker: 4 };
      if (suitOrder[a.suit] !== suitOrder[b.suit]) return suitOrder[a.suit] - suitOrder[b.suit];
      return b.value - a.value;
    }
  }) : [];

  // Reorder players so "Me" is at the bottom (index 0 for layout)
  const orderedPlayers = [...gameState.players];
  if (myIndex !== -1) {
    const before = orderedPlayers.splice(0, myIndex);
    orderedPlayers.push(...before);
  }

  if (gameState.status === "waiting") {
    return (
      <div className="min-h-screen bg-tournament-yellow text-tournament-ink flex flex-col items-center justify-center p-6 font-sans relative overflow-hidden">
        {/* Decorative Dragon/Snake Pattern */}
        <div className="absolute inset-0 opacity-5 pointer-events-none">
          <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M0,50 Q25,0 50,50 T100,50" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M0,60 Q25,10 50,60 T100,60" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </div>
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white/10 backdrop-blur-sm p-8 rounded-[40px] border-4 border-tournament-ink relative z-10 shadow-[20px_20px_0px_0px_rgba(26,26,26,1)]"
        >
          <div className="flex justify-center mb-6">
            <div className="p-4 bg-tournament-ink rounded-full">
              <Layers size={48} className="text-tournament-yellow" />
            </div>
          </div>
          <h1 className="text-7xl font-brush mb-2 text-center tracking-tighter leading-none">
            SHANGHAI
          </h1>
          <p className="text-tournament-ink/60 text-center mb-10 font-black uppercase text-sm tracking-[0.3em]">Survivor 2026</p>

          {!me ? (
            <div className="space-y-4">
              <div className="relative">
                <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-tournament-ink/40" size={20} />
                <input
                  type="text"
                  placeholder="Enter your name"
                  className="w-full bg-white/20 border-4 border-tournament-ink rounded-2xl px-12 py-4 focus:outline-none focus:ring-4 focus:ring-tournament-ink/20 transition-all text-lg font-black placeholder:text-tournament-ink/30"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && joinGame()}
                />
              </div>
              <button
                onClick={joinGame}
                className="w-full bg-tournament-ink text-tournament-yellow hover:scale-105 py-4 rounded-2xl font-black text-xl transition-all shadow-xl flex items-center justify-center gap-2 active:scale-95"
              >
                ENTER TOURNAMENT <ArrowRight size={24} />
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="flex items-center justify-between p-5 bg-tournament-ink text-tournament-yellow rounded-3xl border-4 border-tournament-ink">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-tournament-yellow text-tournament-ink rounded-full flex items-center justify-center font-black text-xl">
                    {me.name[0]}
                  </div>
                  <div>
                    <span className="font-black block text-lg uppercase tracking-tight">{me.name}</span>
                    <span className="text-[10px] font-black uppercase tracking-widest opacity-70">Ready to Ride the Wave</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] font-black text-tournament-ink uppercase tracking-widest px-1">
                  <div className="flex items-center gap-2">
                    <Users size={14} />
                    <span>Tournament Lobby ({gameState.players.length}/8)</span>
                  </div>
                  <span>Waiting...</span>
                </div>
                <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                  {gameState.players.map(p => (
                    <div key={p.id} className={`flex items-center justify-between p-3 rounded-2xl border-4 ${p.id === playerId ? "bg-tournament-ink text-tournament-yellow border-tournament-ink" : "bg-white/20 border-tournament-ink/10"}`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black ${p.id === playerId ? "bg-tournament-yellow text-tournament-ink" : "bg-tournament-ink text-tournament-yellow"}`}>
                          {p.name[0]}
                        </div>
                        <span className={`text-sm font-black uppercase tracking-tight ${p.id === playerId ? "text-tournament-yellow" : "text-tournament-ink"}`}>
                          {p.name} {p.isAI && <span className="text-[10px] opacity-50 ml-1">(AI)</span>}
                        </span>
                      </div>
                      {p.id === playerId && <span className="text-[10px] font-black uppercase tracking-widest">You</span>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4">
                <button
                  onClick={startGame}
                  className="w-full bg-tournament-ink text-tournament-yellow hover:scale-105 py-5 rounded-3xl font-brush text-3xl transition-all shadow-2xl flex items-center justify-center gap-3 active:scale-95"
                >
                  <Play size={28} fill="currentColor" /> START ROUND
                </button>
                <p className="text-center text-[10px] text-tournament-ink/60 mt-4 font-black uppercase tracking-widest">Only the strong survive the dragon</p>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-tournament-ink text-white flex flex-col overflow-hidden font-sans selection:bg-tournament-yellow/30">
      {/* HUD Header */}
      <header className="bg-tournament-yellow text-tournament-ink border-b-4 border-tournament-ink p-4 flex items-center justify-between sticky top-0 z-50 shadow-lg">
        <div className="flex items-center gap-6">
          <div className="flex flex-col">
            <h2 className="text-3xl font-brush tracking-tighter leading-none">SHANGHAI</h2>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] mt-1 opacity-70">Tournament Edition 2026</span>
          </div>
          
          <div className="h-8 w-1 bg-tournament-ink/20" />
          
          <div className="flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-[10px] font-black uppercase tracking-widest opacity-70">Current Round</span>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black">{gameState.currentRound + 1}</span>
                <span className="text-sm font-brush">{ROUND_REQUIREMENTS[gameState.currentRound]}</span>
              </div>
            </div>
            
            <div className="bg-tournament-ink text-tournament-yellow px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border-2 border-tournament-ink flex items-center gap-2">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              Joker Limit: 1
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex -space-x-2 mr-4">
            {gameState.players.map((p, i) => (
              <div 
                key={p.id}
                className={`w-10 h-10 rounded-full border-4 flex items-center justify-center text-sm font-black transition-all ${
                  gameState.currentTurnIndex === i 
                    ? "border-tournament-ink bg-white scale-125 z-10 shadow-xl" 
                    : "border-tournament-ink/20 opacity-40 hover:opacity-100 bg-tournament-ink text-tournament-yellow"
                } ${p.id === playerId && gameState.currentTurnIndex !== i ? "bg-tournament-ink border-white" : ""}`}
                title={`${p.name}: ${p.score} pts`}
              >
                {p.name[0]}
              </div>
            ))}
          </div>
          <button onClick={resetGame} className="w-10 h-10 flex items-center justify-center bg-tournament-ink text-tournament-yellow hover:scale-110 rounded-xl transition-all border-2 border-tournament-ink">
            <RotateCcw size={20} />
          </button>
        </div>
      </header>

      {/* Virtual Table View */}
      <main className="flex-1 relative overflow-hidden bg-tournament-yellow">
        {/* Decorative Wave Pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none overflow-hidden">
          <svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
            <path d="M0,500 C200,400 300,600 500,500 C700,400 800,600 1000,500 L1000,1000 L0,1000 Z" fill="currentColor" />
            <path d="M0,600 C200,500 300,700 500,600 C700,500 800,700 1000,600 L1000,1000 L0,1000 Z" fill="currentColor" opacity="0.5" />
          </svg>
        </div>

        {/* Table Surface */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-[90%] h-[80%] max-w-6xl bg-white/10 rounded-[100px] border-8 border-tournament-ink/10 relative">
            {/* Center Area: Deck & Discard */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-12">
              <div className="flex flex-col items-center gap-3">
                <div className="text-[10px] font-black text-tournament-ink uppercase tracking-widest">Deck</div>
                <button 
                  onClick={() => isMyTurn && drawCard("deck")}
                  disabled={!isMyTurn}
                  className={`group relative w-28 h-40 rounded-2xl border-4 border-tournament-ink bg-tournament-ink shadow-2xl transition-all ${
                    isMyTurn ? "hover:scale-105 cursor-pointer active:scale-95" : "opacity-50 grayscale"
                  }`}
                >
                  <div className="absolute inset-2 border-2 border-tournament-yellow/20 rounded-xl flex items-center justify-center overflow-hidden">
                    <div className="absolute inset-0 opacity-20">
                      <svg viewBox="0 0 100 100" className="w-full h-full text-tournament-yellow">
                        <path d="M50,10 Q90,50 50,90 Q10,50 50,10" fill="none" stroke="currentColor" strokeWidth="2" />
                        <circle cx="50" cy="50" r="20" fill="none" stroke="currentColor" strokeWidth="1" />
                      </svg>
                    </div>
                    <Layers size={40} className="text-tournament-yellow/50 group-hover:text-tournament-yellow transition-colors" />
                  </div>
                  <div className="absolute bottom-3 right-3 text-[10px] font-black text-tournament-yellow/50 group-hover:text-tournament-yellow">
                    {gameState.deck.length}
                  </div>
                </button>
              </div>

              <div className="flex flex-col items-center gap-3">
                <div className="text-[10px] font-black text-tournament-ink uppercase tracking-widest">Discard</div>
                <div className="relative w-28 h-40">
                  {gameState.discardPile.length > 0 ? (
                    <button 
                      onClick={() => isMyTurn && drawCard("discard")}
                      disabled={!isMyTurn}
                      className={`transition-all ${isMyTurn ? "hover:scale-105 cursor-pointer active:scale-95" : "opacity-50 grayscale"}`}
                    >
                      <CardView card={gameState.discardPile[gameState.discardPile.length - 1]} />
                      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] font-black text-tournament-ink whitespace-nowrap">
                        {gameState.discardPile.length} CARDS
                      </div>
                    </button>
                  ) : (
                    <div className="w-full h-full rounded-2xl border-4 border-dashed border-tournament-ink/20 flex items-center justify-center text-tournament-ink/20 italic text-xs">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Players Around Table */}
            {orderedPlayers.map((p, idx) => {
              const total = orderedPlayers.length;
              const angle = (idx / total) * 2 * Math.PI + Math.PI / 2;
              const radiusX = 42;
              const radiusY = 38;
              const x = 50 + radiusX * Math.cos(angle);
              const y = 50 + radiusY * Math.sin(angle);

              if (p.id === playerId) return null;

              const isTurn = gameState.players[gameState.currentTurnIndex]?.id === p.id;

              return (
                <motion.div 
                  key={p.id}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-3 z-20 group"
                >
                  <div className="relative">
                    <div className={`w-16 h-16 rounded-full border-4 flex items-center justify-center text-xl font-black shadow-2xl transition-all ${
                      isTurn ? "border-white bg-tournament-ink text-tournament-yellow scale-110" : "border-tournament-ink bg-tournament-ink text-tournament-yellow"
                    }`}>
                      {p.name[0]}
                    </div>
                    {p.isDown && (
                      <div className="absolute -top-2 -right-2 bg-tournament-ink text-tournament-yellow text-[8px] font-black px-2 py-1 rounded-full uppercase tracking-widest shadow-lg border border-tournament-yellow/20">
                        Down
                      </div>
                    )}
                    {isTurn && (
                      <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-white text-tournament-ink text-[8px] font-black px-3 py-1 rounded-full uppercase tracking-widest animate-pulse border border-tournament-ink">
                        Thinking
                      </div>
                    )}
                  </div>

                  <div className="text-center">
                    <div className="text-xs font-black text-tournament-ink uppercase tracking-tight">{p.name}</div>
                    <div className="text-[10px] font-bold text-tournament-ink/60 uppercase tracking-widest">{p.score} PTS • {p.hand.length} CARDS</div>
                  </div>

                  {p.isAI && (
                    <div className="absolute bottom-full mb-4 left-1/2 -translate-x-1/2 w-48 bg-tournament-ink text-tournament-yellow border-2 border-tournament-ink p-3 rounded-2xl shadow-2xl opacity-0 group-hover:opacity-100 pointer-events-none transition-all translate-y-2 group-hover:translate-y-0 z-50">
                      <div className="text-[10px] font-black uppercase tracking-widest mb-1 opacity-70">{p.personality}</div>
                      <div className="text-[10px] leading-relaxed italic">"{p.style}"</div>
                    </div>
                  )}

                  {p.isDown && (
                    <div className="flex gap-2 mt-2">
                      {p.downCards.map((set, sIdx) => (
                        <div 
                          key={sIdx} 
                          className={`flex -space-x-4 p-1 bg-tournament-ink/5 rounded-lg border-2 border-tournament-ink/10 transition-all ${
                            selectedCards.length === 1 && me?.isDown ? "hover:border-tournament-ink cursor-pointer hover:scale-110" : ""
                          }`}
                          onClick={() => selectedCards.length === 1 && me?.isDown && playOnDown(p.id, sIdx)}
                        >
                          {set.map(card => (
                            <div key={card.id} className="scale-50 origin-top-left -mr-8">
                              <CardView card={card} />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* My Down Cards */}
        {me?.isDown && (
          <div className="absolute bottom-64 left-1/2 -translate-x-1/2 flex gap-4 z-30">
            {me.downCards.map((set, sIdx) => (
              <div key={sIdx} className="flex flex-col items-center gap-2">
                <div className="text-[8px] font-black text-tournament-ink/60 uppercase tracking-widest">Set {sIdx + 1}</div>
                <div 
                  className="flex -space-x-12 p-2 bg-white/20 rounded-2xl border-4 border-tournament-ink shadow-xl"
                  onClick={() => selectedCards.length === 1 && playOnDown(me.id, sIdx)}
                >
                  {set.map(card => (
                    <div key={card.id} className="scale-75 origin-top-left -mr-6">
                      <CardView card={card} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Player Dashboard (Footer) */}
      <footer className="bg-tournament-ink text-white p-6 relative z-50 border-t-4 border-tournament-ink">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div className="flex flex-col">
                <span className="text-[10px] text-white/40 font-black uppercase tracking-widest">Your Hand</span>
                <span className="text-2xl font-black text-tournament-yellow">{me?.hand.length} <span className="text-xs text-white/40 font-bold uppercase tracking-widest ml-1">Cards</span></span>
              </div>

              <div className="h-10 w-1 bg-white/10" />

              <div className="flex bg-white/5 p-1 rounded-xl border border-white/10">
                <button 
                  onClick={() => setSortBy("value")}
                  className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === "value" ? "bg-tournament-yellow text-tournament-ink shadow-lg" : "text-white/40 hover:text-white"}`}
                >
                  Sort by Value
                </button>
                <button 
                  onClick={() => setSortBy("suit")}
                  className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === "suit" ? "bg-tournament-yellow text-tournament-ink shadow-lg" : "text-white/40 hover:text-white"}`}
                >
                  Sort by Suit
                </button>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {pendingSets.length > 0 && (
                <div className="flex items-center gap-3 mr-6 bg-tournament-yellow/10 border-2 border-tournament-yellow/20 px-4 py-2 rounded-2xl">
                  <span className="text-[10px] font-black text-tournament-yellow uppercase tracking-widest">Pending Sets:</span>
                  <div className="flex gap-2">
                    {pendingSets.map((set, i) => (
                      <div key={i} className="flex -space-x-2">
                        {set.map(c => <div key={c.id} className="w-4 h-6 bg-tournament-yellow rounded-sm border border-tournament-yellow/50" />)}
                      </div>
                    ))}
                  </div>
                  <button onClick={() => setPendingSets([])} className="text-red-400 hover:text-red-300 transition-colors">
                    <RotateCcw size={16} />
                  </button>
                </div>
              )}
              
              {isMyTurn && (
                <div className="flex items-center gap-3">
                  <button 
                    onClick={addToSet}
                    disabled={selectedCards.length === 0}
                    className="bg-white/10 hover:bg-white/20 disabled:opacity-30 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border-2 border-white/20 flex items-center gap-2 active:scale-95"
                  >
                    Add to Set ({selectedCards.length})
                  </button>
                  <button 
                    onClick={goDown}
                    disabled={pendingSets.length === 0 || me?.isDown}
                    className="bg-tournament-yellow text-tournament-ink hover:scale-105 disabled:opacity-30 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl flex items-center gap-2 active:scale-95"
                  >
                    Go Down
                  </button>
                  <button 
                    onClick={() => selectedCards.length === 1 && discardCard(selectedCards[0])}
                    disabled={selectedCards.length !== 1}
                    className="bg-red-600 hover:bg-red-500 disabled:opacity-30 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl flex items-center gap-2 active:scale-95"
                  >
                    Discard
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Cards Display */}
          <div className="relative h-48 flex items-end justify-center px-12">
            <div className="flex -space-x-12 hover:-space-x-6 transition-all duration-500">
              <AnimatePresence mode="popLayout">
                {sortedHand.map((card, i) => (
                  <motion.div
                    key={card.id}
                    layout
                    initial={{ opacity: 0, y: 50, rotate: (i - sortedHand.length / 2) * 2 }}
                    animate={{ 
                      opacity: 1, 
                      y: selectedCards.includes(card.id) ? -40 : 0,
                      rotate: (i - sortedHand.length / 2) * 2,
                      zIndex: i
                    }}
                    exit={{ opacity: 0, scale: 0.5, y: -100 }}
                    whileHover={{ y: -20, zIndex: 100 }}
                    onClick={() => {
                      if (selectedCards.includes(card.id)) {
                        setSelectedCards(selectedCards.filter(id => id !== card.id));
                      } else {
                        setSelectedCards([...selectedCards, card.id]);
                      }
                    }}
                    className="cursor-pointer relative"
                  >
                    <CardView card={card} selected={selectedCards.includes(card.id)} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </footer>

      {/* Overlays */}
      <AnimatePresence>
        {gameState.status === "round_end" && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-tournament-ink/95 backdrop-blur-xl z-[100] flex items-center justify-center p-6"
          >
            <div className="max-w-md w-full bg-tournament-yellow rounded-[40px] p-10 border-4 border-tournament-ink shadow-2xl text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-2 bg-tournament-ink" />
              <Trophy size={80} className="text-tournament-ink mx-auto mb-6 drop-shadow-xl" />
              <h2 className="text-5xl font-brush tracking-tighter mb-2 uppercase text-tournament-ink">Round Over</h2>
              <p className="text-tournament-ink/60 font-black uppercase tracking-widest text-[10px] mb-10">Tournament Standings</p>
              
              <div className="space-y-3 mb-10">
                {gameState.players.sort((a, b) => a.score - b.score).map((p, i) => (
                  <div key={p.id} className={`flex items-center justify-between p-4 rounded-2xl border-4 transition-all ${p.id === playerId ? "bg-tournament-ink text-tournament-yellow border-tournament-ink" : "bg-white/30 border-tournament-ink/10"}`}>
                    <div className="flex items-center gap-4">
                      <span className="font-brush text-3xl w-6">{i + 1}</span>
                      <span className="font-black uppercase tracking-tight">{p.name}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="font-black text-xl">{p.score}</span>
                      <span className="text-[8px] font-black uppercase tracking-widest opacity-50">Points</span>
                    </div>
                  </div>
                ))}
              </div>

              <button 
                onClick={startGame}
                className="w-full bg-tournament-ink text-tournament-yellow py-5 rounded-3xl font-brush text-3xl transition-all flex items-center justify-center gap-3 shadow-xl active:scale-95"
              >
                NEXT ROUND <ChevronRight size={28} />
              </button>
            </div>
          </motion.div>
        )}

        {gameState.status === "game_end" && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-tournament-yellow z-[100] flex items-center justify-center p-6"
          >
            {/* T-Shirt Style Champion Screen */}
            <div className="max-w-xl w-full text-tournament-ink text-center relative font-sans">
              <div className="absolute inset-0 opacity-5 pointer-events-none">
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <path d="M10,50 Q50,0 90,50 Q50,100 10,50" fill="none" stroke="currentColor" strokeWidth="0.5" />
                </svg>
              </div>

              <h1 className="text-8xl font-brush mb-2 tracking-tighter leading-none">SHANGHAI</h1>
              <h2 className="text-4xl font-brush mb-8 tracking-tight">CHAMPION 2026</h2>
              
              <div className="relative mb-12">
                <div className="w-64 h-64 mx-auto border-8 border-tournament-ink rounded-full flex items-center justify-center bg-white/20 relative overflow-hidden">
                  <Trophy size={120} className="text-tournament-ink drop-shadow-2xl" />
                  <div className="absolute inset-0 border-4 border-dashed border-tournament-ink/20 rounded-full animate-spin-slow" />
                </div>
                
                <div className="mt-8 space-y-4">
                  {gameState.players.sort((a, b) => a.score - b.score).map((p, i) => (
                    <div key={p.id} className={`flex items-center justify-between p-6 rounded-[30px] border-4 border-tournament-ink transition-all ${i === 0 ? "bg-tournament-ink text-tournament-yellow scale-110 shadow-[15px_15px_0px_0px_rgba(26,26,26,0.2)]" : "bg-white/30"}`}>
                      <div className="flex items-center gap-6">
                        <span className="font-brush text-4xl w-10">{i + 1}</span>
                        <div className="flex flex-col text-left">
                          <span className="font-black text-2xl uppercase tracking-tight">{p.name}</span>
                          {i === 0 && <span className="text-xs font-brush tracking-widest uppercase">Shanghai Assassin</span>}
                        </div>
                      </div>
                      <span className="font-brush text-4xl">{p.score}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button 
                onClick={resetGame}
                className="w-full bg-tournament-ink text-tournament-yellow py-6 rounded-[30px] font-brush text-4xl transition-all flex items-center justify-center gap-4 shadow-2xl active:scale-95"
              >
                <RotateCcw size={40} /> NEW TOURNAMENT
              </button>
              
              <p className="mt-8 font-brush text-2xl opacity-50 tracking-widest uppercase italic">Ride the Dragon • 2026</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Turn Notification */}
      <AnimatePresence>
        {isMyTurn && gameState.status === "playing" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5, y: 100 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: 100 }}
            className="fixed bottom-64 left-1/2 -translate-x-1/2 bg-tournament-ink text-tournament-yellow px-10 py-4 rounded-3xl font-brush text-3xl shadow-[0_20px_50px_rgba(26,26,26,0.4)] z-[60] border-4 border-tournament-ink pointer-events-none tracking-tighter uppercase"
          >
            Your Move!
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CardView: React.FC<{ card: Card; selected?: boolean }> = ({ card, selected }) => {
  return (
    <div className={`w-28 h-40 bg-white rounded-2xl shadow-2xl border-4 flex flex-col p-3 select-none transition-all duration-300 ${
      selected ? "border-tournament-ink ring-8 ring-tournament-ink/10 -translate-y-4" : "border-tournament-ink/5"
    }`}>
      <div className={`text-2xl font-brush leading-none ${SUIT_COLORS[card.suit]}`}>
        {card.rank}
      </div>
      <div className={`text-5xl flex-1 flex items-center justify-center ${SUIT_COLORS[card.suit]} drop-shadow-sm`}>
        {SUIT_SYMBOLS[card.suit]}
      </div>
      <div className={`text-2xl font-brush leading-none self-end rotate-180 ${SUIT_COLORS[card.suit]}`}>
        {card.rank}
      </div>
    </div>
  );
};

const MiniCard: React.FC<{ card: Card }> = ({ card }) => {
  return (
    <div className="w-8 h-12 bg-white rounded border-2 border-tournament-ink flex flex-col items-center justify-center shadow-sm">
      <span className={`text-[10px] font-brush leading-none ${SUIT_COLORS[card.suit]}`}>{card.rank}</span>
      <span className={`text-xs ${SUIT_COLORS[card.suit]}`}>{SUIT_SYMBOLS[card.suit]}</span>
    </div>
  );
};
