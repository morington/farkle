import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DieState, GamePhase, TurnPhase, ScoringGroup, GameSettings, HistoryEntry, TableColor, TablePattern, DiceStyle } from './types';
import { TABLE_STYLES, PATTERN_STYLES, WIN_SCORES, AI_MESSAGES, DICE_STYLES } from './constants';
import { calculateScoringGroups, hasScoringCombination } from './utils/scoring';
import { Die } from './components/Die';
import { InfoPanel } from './components/InfoPanel';
import { Dices, Save, RotateCcw, Settings, X, Trophy, User, Bot, AlertTriangle, ScrollText, Play, BookOpen, ChevronLeft, ChevronRight, Menu } from 'lucide-react';

const INITIAL_DICE_COUNT = 6;
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper to generate random positions without overlapping
const generateRandomPosition = (existingPositions: {x: number, y: number}[]) => {
  // Use a centralized zone to avoid UI overlap (Header/InfoPanel)
  // Range: X (15%-85%), Y (30%-85%)
  // Increased minY to 30 to avoid the "Pot" info panel at the top.
  // The active dice container ends above the tray, so we can use up to ~85-90% of Y safely.
  const minX = 15;
  const maxX = 85;
  const minY = 30;
  const maxY = 85;
  
  const minDistance = 13; // Minimum distance between dice (%)
  let attempts = 0;
  
  while (attempts < 200) {
    const x = Math.random() * (maxX - minX) + minX;
    const y = Math.random() * (maxY - minY) + minY;
    
    // Check collision
    const collision = existingPositions.some(pos => {
      const dx = pos.x - x;
      const dy = pos.y - y;
      return Math.sqrt(dx * dx + dy * dy) < minDistance;
    });

    if (!collision) {
      return { x, y, rotation: Math.random() * 360 };
    }
    attempts++;
  }
  // Fallback if crowded
  return { 
    x: Math.random() * (maxX - minX) + minX, 
    y: Math.random() * (maxY - minY) + minY, 
    rotation: Math.random() * 360 
  };
};

const generateDiceState = (count: number): DieState[] => {
  const dice: DieState[] = [];
  const positions: {x: number, y: number}[] = [];

  for (let i = 0; i < count; i++) {
    const pos = generateRandomPosition(positions);
    positions.push({ x: pos.x, y: pos.y });
    
    dice.push({
      id: i,
      value: 1,
      isHeld: false,
      isLocked: false,
      isRolling: false,
      position: pos
    });
  }
  return dice;
};

// --- Mini Die Component for History & Rules ---
const MiniDie: React.FC<{ value: number; style: DiceStyle; size?: string }> = ({ value, style, size = "w-5 h-5" }) => {
  const visuals = DICE_STYLES[style];
  const getPips = (val: number) => {
    const pipClass = `${visuals.pip} absolute rounded-full w-[20%] h-[20%] transform -translate-x-1/2 -translate-y-1/2`;
    const pip = (top: string, left: string) => <div className={pipClass} style={{ top, left }} />;
    switch (val) {
      case 1: return <>{pip('50%', '50%')}</>;
      case 2: return <>{pip('20%', '80%')} {pip('80%', '20%')}</>;
      case 3: return <>{pip('20%', '80%')} {pip('50%', '50%')} {pip('80%', '20%')}</>;
      case 4: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      case 5: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('50%', '50%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      case 6: return <>{pip('20%', '20%')} {pip('20%', '80%')} {pip('50%', '20%')} {pip('50%', '80%')} {pip('80%', '20%')} {pip('80%', '80%')}</>;
      default: return null;
    }
  };

  return (
    <div className={`relative ${size} ${visuals.bg} rounded-sm shadow-sm border ${visuals.border} flex justify-center items-center shrink-0`}>
      {getPips(value)}
    </div>
  );
};

const App: React.FC = () => {
  // --- Settings ---
  const [settings, setSettings] = useState<GameSettings>({
    targetScore: 2000,
    tableColor: 'blue', 
    tablePattern: 'plain',
    diceStyle: 'bone'
  });
  
  // --- Game State ---
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('selecting');
  const [playerScore, setPlayerScore] = useState(0);
  const [computerScore, setComputerScore] = useState(0);
  const [currentRoundLockedScore, setCurrentRoundLockedScore] = useState(0);
  
  // --- UI State ---
  const [message, setMessage] = useState("");
  const [aiChat, setAiChat] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false); 
  const [showHistory, setShowHistory] = useState(false); 
  const [gameHistory, setGameHistory] = useState<HistoryEntry[]>([]);
  const [turnCounter, setTurnCounter] = useState(1);
  const [winner, setWinner] = useState<'player' | 'computer' | null>(null);

  // --- Dice & Logic State ---
  const [dice, setDice] = useState<DieState[]>(generateDiceState(INITIAL_DICE_COUNT));
  const [hasRolledOnce, setHasRolledOnce] = useState(false);
  const [turnAccumulatedGroups, setTurnAccumulatedGroups] = useState<ScoringGroup[]>([]);

  // --- Refs ---
  const lastActionRef = useRef<number>(Date.now());
  const idleTimeoutRef = useRef<number | null>(null);

  // --- Derived State ---
  const [lockedGroups, setLockedGroups] = useState<ScoringGroup[]>([]);
  const [heldPotentialScore, setHeldPotentialScore] = useState(0);
  const [heldIsInvalid, setHeldIsInvalid] = useState(false);

  useEffect(() => {
    const lockedValues = dice.filter(d => d.isLocked).map(d => d.value);
    const lockedRes = calculateScoringGroups(lockedValues);
    setLockedGroups(lockedRes.groups);

    const heldDice = dice.filter(d => d.isHeld && !d.isLocked);
    if (heldDice.length > 0) {
      const heldRes = calculateScoringGroups(heldDice.map(d => d.value));
      setHeldPotentialScore(heldRes.score);
      setHeldIsInvalid(heldRes.leftoverDice.length > 0 || heldRes.score === 0);
    } else {
      setHeldPotentialScore(0);
      setHeldIsInvalid(false);
    }
  }, [dice]);

  // --- AI Chat ---
  const triggerAiChat = (category: keyof typeof AI_MESSAGES) => {
    const phrases = AI_MESSAGES[category];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    setAiChat(phrase);
    setTimeout(() => setAiChat(null), 4000);
  };

  const resetIdleTimer = () => {
    lastActionRef.current = Date.now();
    if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    if (phase === 'player_turn' && !winner && turnPhase !== 'farkle') {
      idleTimeoutRef.current = window.setTimeout(() => {
        triggerAiChat('idle');
      }, 15000);
    }
  };

  useEffect(() => {
    resetIdleTimer();
    return () => { if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current); };
  }, [phase, turnPhase, dice]);

  const getWeightedRoll = () => {
    const r = Math.random();
    if (r < 0.14) return 1;
    if (r < 0.32) return 2;
    if (r < 0.50) return 3;
    if (r < 0.68) return 4;
    if (r < 0.82) return 5;
    return 6;
  };

  // --- Core Game Functions ---

  const addToHistory = (actor: 'Игрок' | 'Компьютер', score: number, total: number, event?: 'Farkle' | 'Win', groups?: ScoringGroup[]) => {
    setGameHistory(prev => [{
      round: Math.ceil(turnCounter / 2),
      turn: turnCounter,
      actor,
      score,
      totalScore: total,
      event,
      groups
    }, ...prev]);
    setTurnCounter(prev => prev + 1);
  };

  const startGame = () => {
    setPlayerScore(0);
    setComputerScore(0);
    setWinner(null);
    setGameHistory([]);
    setTurnCounter(1);
    setPhase('player_turn');
    startPlayerTurn();
    triggerAiChat('greeting');
    setShowRules(false);
    setShowHistory(false);
  };

  const quitGame = () => {
    setPhase('menu');
    setWinner(null);
  };

  const startPlayerTurn = () => {
    setPhase('player_turn');
    setCurrentRoundLockedScore(0);
    setTurnAccumulatedGroups([]);
    setHasRolledOnce(false);
    setDice(generateDiceState(INITIAL_DICE_COUNT));
    setTurnPhase('selecting'); 
    setMessage("Твой ход");
  };

  const startComputerTurn = () => {
    setPhase('computer_turn');
    setCurrentRoundLockedScore(0);
    setTurnAccumulatedGroups([]);
    setHasRolledOnce(false);
    setDice(generateDiceState(INITIAL_DICE_COUNT));
    setMessage("Компьютер...");
  };

  const endTurn = (actor: 'player' | 'computer', scoreEarned: number, isFarkle: boolean, groups?: ScoringGroup[]) => {
    if (actor === 'player') {
      const newScore = playerScore + scoreEarned;
      setPlayerScore(newScore);
      addToHistory('Игрок', scoreEarned, newScore, isFarkle ? 'Farkle' : undefined, groups);
      
      if (isFarkle) triggerAiChat('player_farkle');
      else if (scoreEarned > 500) triggerAiChat('player_big_score');

      if (newScore >= settings.targetScore) {
        setWinner('player');
        setPhase('game_over');
        addToHistory('Игрок', 0, newScore, 'Win');
      } else {
        startComputerTurn();
      }
    } else {
      const newScore = computerScore + scoreEarned;
      setComputerScore(newScore);
      addToHistory('Компьютер', scoreEarned, newScore, isFarkle ? 'Farkle' : undefined, groups);

      if (isFarkle) triggerAiChat('ai_farkle');
      else if (scoreEarned > 500) triggerAiChat('ai_big_score');

      if (newScore >= settings.targetScore) {
        setWinner('computer');
        setPhase('game_over');
        addToHistory('Компьютер', 0, newScore, 'Win');
      } else {
        startPlayerTurn();
      }
    }
  };

  // --- Player Actions ---

  const rollDice = useCallback(async () => {
    if (phase !== 'player_turn') return;
    resetIdleTimer();

    if (hasRolledOnce) {
       const heldDice = dice.filter(d => d.isHeld && !d.isLocked);
       if (heldDice.length === 0) {
         setMessage("Выбери кубики!");
         return;
       }
       if (heldIsInvalid) {
         setMessage("Неверный выбор!");
         return;
       }
       
       let newDice = dice.map(d => d.isHeld ? { ...d, isLocked: true, isHeld: false } : d);
       
       // HOT DICE CHECK
       if (newDice.every(d => d.isLocked)) {
          const currentBoardGroups = calculateScoringGroups(newDice.map(d => d.value)).groups;
          setTurnAccumulatedGroups(prev => [...prev, ...currentBoardGroups]);
          
          setMessage("ГОРЯЧИЕ КОСТИ!");
          // Reset all dice to free for hot dice, and regenerate positions
          const freshDice = generateDiceState(INITIAL_DICE_COUNT);
          setDice(freshDice);
          
          await delay(800);
       } else {
          setDice(newDice);
       }
       setCurrentRoundLockedScore(prev => prev + heldPotentialScore);
    }
    
    setMessage("Бросок...");
    setTurnPhase('rolling');
    setHasRolledOnce(true);

    // Prepare positions for next roll
    // We only move dice that are NOT locked.
    // Locked dice stay where they are.
    const lockedPositions = dice.filter(d => d.isLocked).map(d => d.position);
    
    setDice(prev => prev.map(d => {
       if (!d.isLocked) {
         return { ...d, isRolling: true };
       }
       return d;
    }));

    await delay(100); // Short delay to start animation state

    // Calculate new positions for rolling dice
    setDice(prev => {
        const nextDice = prev.map(d => {
            if (!d.isLocked) {
                // Generate position avoiding existing locked ones AND newly generated ones for this turn
                const currentLockedPos = prev.filter(pd => pd.isLocked).map(pd => pd.position);
                const newPos = generateRandomPosition([...lockedPositions, ...currentLockedPos]); 
                // Note: simplified collision here, ideally we track all allocated positions in this batch
                lockedPositions.push(newPos); // Add to temp array so next die avoids this one
                return { ...d, position: newPos };
            }
            return d;
        });
        return nextDice;
    });

    await delay(600);

    setDice(prev => {
      const nextDice = prev.map(d => {
         if (!d.isLocked) {
           return { ...d, value: getWeightedRoll(), isRolling: false };
         }
         return d;
      });
      
      const activeValues = nextDice.filter(d => !d.isLocked).map(d => d.value);
      if (activeValues.length > 0 && !hasScoringCombination(activeValues)) {
         setTimeout(() => {
             setMessage("ФАРКЛ!");
             setTurnPhase('farkle'); 
         }, 500);
      } else {
         setMessage("Твой выбор");
      }
      return nextDice;
    });

    setTurnPhase('selecting');
  }, [dice, hasRolledOnce, heldIsInvalid, heldPotentialScore, phase]);


  const acknowledgeFarkle = () => {
      endTurn('player', 0, true);
  };

  const bankScore = () => {
    resetIdleTimer();
    if (phase !== 'player_turn') return;
    if (heldIsInvalid) {
      setMessage("Ошибочный выбор!");
      return;
    }
    const totalTurnScore = currentRoundLockedScore + heldPotentialScore;
    if (totalTurnScore === 0) {
      setMessage("Очков нет");
      return;
    }
    
    const finalValues = dice.filter(d => d.isLocked || d.isHeld).map(d => d.value);
    const finalGroups = calculateScoringGroups(finalValues).groups;
    const allGroups = [...turnAccumulatedGroups, ...finalGroups];

    setMessage(`В банк: ${totalTurnScore}`);
    endTurn('player', totalTurnScore, false, allGroups);
  };

  const toggleDie = (id: number) => {
    resetIdleTimer();
    if (phase !== 'player_turn' || turnPhase !== 'selecting') return;
    setDice(prev => prev.map(d => d.id === id ? { ...d, isHeld: !d.isHeld } : d));
  };

  // --- AI Logic ---

  useEffect(() => {
    if (phase === 'computer_turn') {
      runAI();
    }
  }, [phase]);

  const runAI = async () => {
    await delay(800);
    
    let aiAccumulatedScore = 0;
    let aiTurnGroups: ScoringGroup[] = [];
    // Reset AI dice to random positions
    let currentDiceState = generateDiceState(INITIAL_DICE_COUNT);
    
    setDice(currentDiceState);
    setHasRolledOnce(true); 
    let keepPlaying = true;

    while (keepPlaying) {
      setMessage("Компьютер бросает...");
      
      // Update positions for AI roll
      const lockedPositions = currentDiceState.filter(d => d.isLocked).map(d => d.position);
      currentDiceState = currentDiceState.map(d => {
        if (!d.isLocked) {
           const newPos = generateRandomPosition(lockedPositions);
           lockedPositions.push(newPos);
           return { ...d, isRolling: true, position: newPos };
        }
        return d;
      });
      setDice([...currentDiceState]);
      
      await delay(600);

      currentDiceState = currentDiceState.map(d => 
        !d.isLocked ? { ...d, value: getWeightedRoll(), isRolling: false } : d
      );
      setDice([...currentDiceState]); 

      const activeValues = currentDiceState.filter(d => !d.isLocked).map(d => d.value);
      if (!hasScoringCombination(activeValues)) {
        setMessage("ФАРКЛ!");
        await delay(1500);
        endTurn('computer', 0, true);
        keepPlaying = false;
        return; 
      }

      setMessage("Анализ...");
      await delay(1000);

      const result = calculateScoringGroups(activeValues);
      
      let groupsToTake = [...result.groups];
      if (groupsToTake.length > 1 && Math.random() < 0.15) {
         groupsToTake.sort((a, b) => a.score - b.score);
         groupsToTake.shift();
      }

      aiTurnGroups = [...aiTurnGroups, ...groupsToTake];

      const turnScore = groupsToTake.reduce((sum, g) => sum + g.score, 0);
      aiAccumulatedScore += turnScore;
      setMessage(`Компьютер: +${turnScore}`);

      const idsToHold: number[] = [];
      const availableIndices = currentDiceState.map((d, i) => (!d.isLocked ? i : -1)).filter(i => i !== -1);
      const valuesToMatch = [...activeValues];
      const indicesToMatch = [...availableIndices];

      groupsToTake.forEach(group => {
         group.dice.forEach(val => {
            const matchIdx = valuesToMatch.indexOf(val);
            if (matchIdx !== -1) {
               const realIndex = indicesToMatch[matchIdx];
               idsToHold.push(currentDiceState[realIndex].id);
               valuesToMatch.splice(matchIdx, 1);
               indicesToMatch.splice(matchIdx, 1);
            }
         });
      });

      for (const id of idsToHold) {
        currentDiceState = currentDiceState.map(d => d.id === id ? { ...d, isHeld: true } : d);
        setDice([...currentDiceState]);
        await delay(200);
      }
      await delay(500);

      const diceLeft = valuesToMatch.length;
      if (diceLeft === 0) {
        setMessage("ГОРЯЧИЕ КОСТИ!");
        await delay(1000);
        // Hot dice for AI - regenerate all positions
        currentDiceState = generateDiceState(INITIAL_DICE_COUNT);
        setDice([...currentDiceState]);
        continue;
      }

      const shouldBank = (aiAccumulatedScore >= 400) || (diceLeft <= 2) || (computerScore + aiAccumulatedScore >= settings.targetScore);

      if (shouldBank) {
         setMessage(`Компьютер: стоп (${aiAccumulatedScore})`);
         keepPlaying = false;
         await delay(1000);
         endTurn('computer', aiAccumulatedScore, false, aiTurnGroups);
      } else {
         setMessage("Риск...");
         currentDiceState = currentDiceState.map(d => d.isHeld ? { ...d, isLocked: true, isHeld: false } : d);
         setDice([...currentDiceState]);
         await delay(1000);
      }
    }
  };

  // --- Render Helpers ---

  const getBackground = () => {
      switch(settings.tableColor) {
          case 'black': return 'bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 via-[#0a0a0a] to-black';
          case 'blue': return 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800 via-blue-950 to-black';
          case 'green': return 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-green-900/40 via-slate-950 to-black';
          case 'purple': return 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/40 via-slate-950 to-black';
          case 'red': return 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-900/30 via-slate-950 to-black';
          default: return 'bg-black';
      }
  };

  // Rule Row Component
  const RuleRow = ({ dice, score }: { dice: number[], score: number }) => (
    <div className="flex justify-between items-center py-2 border-b border-white/5">
       <div className="flex gap-1">
          {dice.map((d, i) => <MiniDie key={i} value={d} style={settings.diceStyle} />)}
       </div>
       <span className="text-yellow-400 font-bold font-display">{score}</span>
    </div>
  );

  // Separation of dice
  const activeDice = dice.filter(d => !d.isHeld && !d.isLocked);
  const stashedDice = dice.filter(d => d.isHeld || d.isLocked);

  return (
    <div className={`h-screen flex flex-col overflow-hidden text-gray-200 font-sans ${getBackground()} transition-all duration-700`}>
      
      {/* --- HEADER --- */}
      <header className="h-14 md:h-16 glass-panel border-b-0 border-b-white/5 flex justify-between items-center px-4 md:px-6 z-50 shrink-0">
        <div className="flex items-center gap-2 md:gap-4">
           {phase !== 'menu' && (
             <button 
               onClick={() => setShowRules(true)}
               className="p-2 glass-button rounded-full hover:bg-white/10 transition-colors text-yellow-400 hover:text-yellow-300"
               title="Комбинации"
             >
               <BookOpen size={20} />
             </button>
           )}
           <div className="flex items-center gap-3">
              <div className="p-1.5 md:p-2 bg-gradient-to-br from-yellow-500 to-orange-600 rounded-lg shadow-lg hidden md:block">
                <Dices className="text-white w-4 h-4 md:w-5 md:h-5" />
              </div>
              <h1 className="text-lg md:text-xl font-display font-bold tracking-wide text-white">FARKLE</h1>
           </div>
        </div>
        
        <div className="flex gap-2">
           {phase !== 'menu' && (
             <>
               {/* History Toggle (Visible on all screens now) */}
               <button onClick={() => setShowHistory(true)} className="p-2 glass-button rounded-full hover:bg-white/10 transition-colors text-blue-300" title="История">
                  <ScrollText size={20} />
               </button>
               
               <button onClick={quitGame} className="p-2 glass-button rounded-full hover:bg-white/10 transition-colors text-white/70 hover:text-white hidden sm:block" title="Выйти">
                  <RotateCcw size={20} />
               </button>
             </>
           )}
           <button onClick={() => setShowSettings(true)} className="p-2 glass-button rounded-full hover:bg-white/10 transition-colors text-white/70 hover:text-white" title="Настройки">
             <Settings size={20} />
           </button>
        </div>
      </header>

      {/* --- MAIN LAYOUT --- */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        
        {/* LEFT SIDEBAR: RULES */}
        <aside className={`absolute top-0 left-0 bottom-0 w-80 glass-panel z-50 transition-transform duration-300 border-r border-white/10 flex flex-col ${showRules ? 'translate-x-0' : '-translate-x-full'}`}>
             <div className="p-4 border-b border-white/10 flex justify-between items-center bg-black/40 shrink-0">
                <h2 className="text-lg font-display font-bold text-white flex items-center gap-2"><BookOpen size={18}/> Комбинации</h2>
                <button onClick={() => setShowRules(false)} className="text-white/50 hover:text-white"><ChevronLeft /></button>
             </div>
             <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-6 text-sm bg-black/60 min-h-0">
                
                <section>
                  <h3 className="text-xs uppercase text-white/40 font-bold mb-2 tracking-widest">Одиночные</h3>
                  <RuleRow dice={[1]} score={100} />
                  <RuleRow dice={[5]} score={50} />
                </section>

                <section>
                  <h3 className="text-xs uppercase text-white/40 font-bold mb-2 tracking-widest">Сеты (3 шт)</h3>
                  <RuleRow dice={[1,1,1]} score={1000} />
                  <RuleRow dice={[6,6,6]} score={600} />
                  <RuleRow dice={[5,5,5]} score={500} />
                  <RuleRow dice={[4,4,4]} score={400} />
                  <RuleRow dice={[3,3,3]} score={300} />
                  <RuleRow dice={[2,2,2]} score={200} />
                </section>

                <section>
                  <h3 className="text-xs uppercase text-white/40 font-bold mb-2 tracking-widest">Двойки (Спец)</h3>
                  <RuleRow dice={[2,2,2,2]} score={400} />
                  <RuleRow dice={[2,2,2,2,2]} score={800} />
                  <RuleRow dice={[2,2,2,2,2,2]} score={1600} />
                </section>

                <section>
                  <h3 className="text-xs uppercase text-white/40 font-bold mb-2 tracking-widest">Стриты</h3>
                  <RuleRow dice={[1,2,3,4,5,6]} score={1500} />
                  <RuleRow dice={[2,3,4,5,6]} score={750} />
                  <RuleRow dice={[1,2,3,4,5]} score={500} />
                </section>
             </div>
        </aside>

        {/* CLICK BACKDROP FOR RULES */}
        {showRules && <div className="absolute inset-0 bg-black/50 z-40" onClick={() => setShowRules(false)}></div>}

        {/* CENTER: GAME TABLE */}
        <section className="flex-1 flex flex-col relative z-0 min-w-0">
           
           {/* AI Chat Bubble */}
           {aiChat && (
             <div className="absolute top-16 md:top-24 left-1/2 -translate-x-1/2 z-40 animate-pop-up w-full max-w-xs px-4 pointer-events-none">
                <div className="glass-panel px-4 py-3 rounded-2xl rounded-bl-sm shadow-2xl border-l-4 border-l-yellow-500 flex items-center gap-3">
                   <Bot size={20} className="text-yellow-500 shrink-0" />
                   <span className="text-sm font-medium leading-tight">{aiChat}</span>
                </div>
             </div>
           )}

           {/* Info HUD */}
           {phase !== 'menu' && (
              <div className="absolute top-2 md:top-6 left-0 right-0 z-20 px-4 pointer-events-none">
                 <InfoPanel 
                    currentRoundScore={currentRoundLockedScore + heldPotentialScore} 
                    targetScore={settings.targetScore}
                    message={message}
                 />
              </div>
           )}

           {/* Dice Rendering Area */}
           <div className="flex-1 relative p-2 md:p-4 overflow-hidden flex flex-col">
              
              {/* MENU OVERLAY */}
              {phase === 'menu' && (
                 <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
                 <div className="glass-panel p-6 md:p-14 rounded-3xl shadow-2xl animate-fade-in max-w-lg w-full text-center border border-white/10 relative overflow-hidden mx-4">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-yellow-500 to-transparent opacity-50"></div>
                    
                    <h2 className="text-5xl md:text-6xl font-display font-bold text-white mb-2 tracking-tighter">FARKLE</h2>
                    <p className="text-white/40 mb-10 font-light tracking-widest uppercase text-xs">Kingdom Edition</p>
                    
                    <div className="space-y-3 mb-8">
                       <p className="text-left text-xs uppercase text-white/30 font-bold pl-1">Цель игры:</p>
                       <div className="grid grid-cols-3 gap-2 md:gap-3">
                        {WIN_SCORES.map(score => (
                          <button key={score} onClick={() => { setSettings(s => ({...s, targetScore: score})); startGame(); }}
                            className={`py-2 md:py-3 rounded-xl text-sm font-bold transition-all border ${settings.targetScore === score ? 'bg-white text-black border-white shadow-lg shadow-white/10' : 'bg-transparent text-white/50 border-white/10 hover:border-white/30'}`}>
                            {score}
                          </button>
                        ))}
                       </div>
                    </div>

                    <button onClick={startGame} className="w-full py-4 md:py-5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-lg rounded-2xl shadow-xl shadow-blue-900/30 transition-all hover:scale-[1.02] flex items-center justify-center gap-2">
                       <Play fill="currentColor" size={18} /> Начать Игру
                    </button>
                 </div>
                 </div>
              )}

              {/* GAME OVER OVERLAY */}
              {phase === 'game_over' && (
                 <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
                 <div className="glass-panel p-8 md:p-10 rounded-3xl shadow-2xl animate-pop-up max-w-md w-full z-50 text-center border-t-4 border-t-yellow-500 mx-4">
                    <div className="inline-flex p-4 bg-yellow-500/10 rounded-full mb-6">
                       <Trophy size={48} className={` ${winner === 'player' ? 'text-yellow-400' : 'text-gray-500'}`} />
                    </div>
                    <h2 className="text-3xl md:text-4xl font-display text-white mb-2 font-bold">
                      {winner === 'player' ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}
                    </h2>
                    <p className="text-white/60 mb-8 text-sm">
                      {winner === 'player' ? 'Превосходная игра!' : 'Компьютер оказался удачливее.'}
                    </p>
                    <div className="flex gap-3">
                      <button onClick={quitGame} className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-semibold transition-colors border border-white/10">Меню</button>
                      <button onClick={startGame} className="flex-1 py-3 bg-white text-black hover:bg-gray-200 rounded-xl font-semibold transition-colors shadow-lg">Реванш</button>
                    </div>
                 </div>
                 </div>
              )}

              {/* TABLE AREA - ACTIVE DICE */}
              {(phase === 'player_turn' || phase === 'computer_turn') && (
                 <div className="flex-1 relative w-full h-full min-h-[250px]">
                      
                      {!hasRolledOnce && phase === 'player_turn' && (
                         <div className="absolute inset-0 flex flex-col justify-center items-center animate-pulse opacity-50 pointer-events-none select-none z-10">
                            <Dices size={48} className="mb-2" />
                            <span className="text-xl font-display tracking-widest">БРОСАЙ КУБИКИ</span>
                         </div>
                      )}

                      {/* ACTIVE DICE ONLY */}
                      {(hasRolledOnce || phase === 'computer_turn') && activeDice.map((d, i) => (
                        <Die 
                          key={d.id} 
                          die={d} 
                          onClick={toggleDie} 
                          style={settings.diceStyle}
                          index={i}
                          isStashed={false}
                        />
                      ))}
                 </div>
              )}
              
              {/* STASH TRAY - HELD/LOCKED DICE */}
              {(phase === 'player_turn' || phase === 'computer_turn') && stashedDice.length > 0 && (
                <div className="h-20 md:h-24 glass-panel border-x-0 border-b-0 border-t border-white/10 bg-black/40 flex items-center justify-center gap-2 md:gap-4 relative z-20 animate-fade-in shrink-0">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] md:text-xs font-bold uppercase tracking-widest text-white/20 -rotate-90 md:rotate-0">
                       Склад
                    </div>
                    {stashedDice.map((d, i) => (
                        <Die 
                          key={d.id} 
                          die={d} 
                          onClick={toggleDie} 
                          style={settings.diceStyle}
                          index={i}
                          isStashed={true}
                        />
                    ))}
                </div>
              )}

           </div>

           {/* BOTTOM BAR: Controls */}
           {phase !== 'menu' && (
             <div className="h-24 md:h-28 glass-panel border-t border-white/10 border-x-0 border-b-0 flex items-center justify-between px-3 md:px-6 z-30 relative shrink-0">
                
                {/* Player Stats */}
                <div className={`flex items-center gap-2 md:gap-4 ${phase === 'player_turn' ? 'opacity-100 scale-100 md:scale-105' : 'opacity-40 scale-95'} transition-all duration-500`}>
                   <div className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-900/50">
                      <User className="text-white w-5 h-5 md:w-6 md:h-6" />
                   </div>
                   <div className="flex flex-col">
                      <span className="text-[10px] md:text-xs font-bold text-blue-300 uppercase tracking-wider">Игрок</span>
                      <span className="text-2xl md:text-3xl font-display font-bold text-white">{playerScore}</span>
                   </div>
                </div>

                {/* ACTION AREA */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex gap-2 md:gap-4">
                   {phase === 'player_turn' ? (
                     turnPhase === 'farkle' ? (
                        <button 
                          onClick={acknowledgeFarkle}
                          className="h-12 md:h-14 px-4 md:px-8 bg-red-500/10 hover:bg-red-500/20 border border-red-500 text-red-500 rounded-full font-bold flex items-center gap-2 transition-all shadow-[0_0_20px_rgba(239,68,68,0.2)] animate-pulse"
                        >
                           <AlertTriangle size={20} />
                           <span className="text-sm md:text-base whitespace-nowrap">FARKLE</span>
                        </button>
                     ) : (
                       <>
                         <button 
                           onClick={rollDice}
                           disabled={hasRolledOnce && (dice.filter(d => d.isHeld && !d.isLocked).length === 0 || heldIsInvalid)}
                           className={`h-14 w-16 md:w-auto md:h-16 md:px-10 rounded-xl md:rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-all active:scale-95 shadow-xl
                             ${(!hasRolledOnce || (hasRolledOnce && !heldIsInvalid && heldPotentialScore > 0)) 
                               ? 'bg-white text-black hover:bg-gray-100' 
                               : 'bg-white/5 text-white/20 cursor-not-allowed border border-white/5'}
                           `}
                         >
                           <Dices size={24} />
                           <span className="hidden md:inline">{!hasRolledOnce ? "БРОСОК" : "ЕЩЕ"}</span>
                         </button>
                         
                         <button 
                           onClick={bankScore}
                           disabled={!hasRolledOnce || heldIsInvalid || (currentRoundLockedScore === 0 && heldPotentialScore === 0)}
                           className={`h-14 w-16 md:w-auto md:h-16 md:px-8 rounded-xl md:rounded-2xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-xl
                              ${(hasRolledOnce && !heldIsInvalid && (currentRoundLockedScore > 0 || heldPotentialScore > 0))
                                ? 'bg-gradient-to-br from-green-500 to-emerald-600 text-white hover:brightness-110 shadow-green-900/30'
                                : 'bg-white/5 text-white/20 cursor-not-allowed border border-white/5'}
                           `}
                         >
                           <Save size={24} />
                           <span className="hidden md:inline">БАНК</span>
                         </button>
                       </>
                     )
                   ) : (
                      <div className="flex items-center gap-2 md:gap-3 px-4 md:px-6 py-2 md:py-3 rounded-full bg-white/5 border border-white/10">
                         <div className="w-2 h-2 bg-yellow-500 rounded-full animate-ping"></div>
                         <span className="text-white/60 text-xs md:text-sm font-medium tracking-wide whitespace-nowrap">Ход AI...</span>
                      </div>
                   )}
                </div>

                {/* Computer Stats */}
                <div className={`flex items-center gap-2 md:gap-4 flex-row-reverse text-right ${phase === 'computer_turn' ? 'opacity-100 scale-100 md:scale-105' : 'opacity-40 scale-95'} transition-all duration-500`}>
                   <div className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-red-500 to-orange-600 flex items-center justify-center shadow-lg shadow-red-900/50">
                      <Bot className="text-white w-5 h-5 md:w-6 md:h-6" />
                   </div>
                   <div className="flex flex-col">
                      <span className="text-[10px] md:text-xs font-bold text-red-300 uppercase tracking-wider">AI</span>
                      <span className="text-2xl md:text-3xl font-display font-bold text-white">{computerScore}</span>
                   </div>
                </div>
             </div>
           )}
        </section>

        {/* RIGHT SIDEBAR: History Log */}
        {/* Absolute on all screens now */}
        {phase !== 'menu' && (
           <>
           <aside className={`absolute top-0 right-0 bottom-0 w-80 glass-panel border-l border-white/10 border-y-0 border-r-0 z-50 flex flex-col bg-black/80 transition-transform duration-300 ${showHistory ? 'translate-x-0' : 'translate-x-full'}`}>
              <div className="p-4 border-b border-white/10 flex justify-between items-center shrink-0">
                 <div className="flex items-center gap-2">
                    <ScrollText size={16} className="text-white/50" />
                    <h2 className="text-sm font-bold uppercase tracking-widest text-white/80">История</h2>
                 </div>
                 <button onClick={() => setShowHistory(false)} className="text-white/50 hover:text-white"><ChevronRight /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-6 min-h-0">
                 {gameHistory.length === 0 && (
                    <div className="text-center text-white/20 mt-10 text-sm italic">
                       Игра началась...
                    </div>
                 )}
                 {gameHistory.map((entry, i) => (
                    <div key={i} className="animate-fade-in relative pl-4 pb-2 border-l-2 border-white/5">
                       {/* Timeline Dot */}
                       <div className={`absolute -left-[5px] top-0 w-2.5 h-2.5 rounded-full ${entry.actor === 'Игрок' ? 'bg-blue-500' : 'bg-red-500'}`}></div>

                       <div className="flex justify-between items-start mb-2">
                          <span className={`text-xs font-bold uppercase tracking-wide ${entry.actor === 'Игрок' ? 'text-blue-400' : 'text-red-400'}`}>
                             {entry.actor}
                          </span>
                          <span className={`text-sm font-display font-bold ${entry.event === 'Farkle' ? 'text-red-500' : 'text-green-400'}`}>
                             {entry.event === 'Farkle' ? 'FARKLE' : `+${entry.score}`}
                          </span>
                       </div>

                       {/* Visual Dice Groups - Vertical Stack */}
                       {entry.groups && entry.groups.length > 0 ? (
                          <div className="flex flex-col gap-1.5 mb-2 mt-2">
                             {entry.groups.map((g, idx) => (
                                <div key={idx} className="flex gap-2 items-center bg-white/5 p-1.5 rounded-lg border border-white/5">
                                   <div className="flex gap-1">
                                      {g.dice.map((dVal, dIdx) => (
                                        <MiniDie key={dIdx} value={dVal} style={settings.diceStyle} size="w-4 h-4" />
                                      ))}
                                   </div>
                                </div>
                             ))}
                          </div>
                       ) : (
                          entry.event !== 'Farkle' && <div className="text-xs text-white/30 italic">Нет комбинаций</div>
                       )}

                       <div className="text-[10px] text-white/30 font-medium border-t border-white/5 pt-1 mt-1">
                          Всего: {entry.totalScore}
                       </div>
                    </div>
                 ))}
              </div>
           </aside>
           {/* Backdrop for history (all screens) */}
           {showHistory && <div className="absolute inset-0 bg-black/50 z-40" onClick={() => setShowHistory(false)}></div>}
           </>
        )}

        {/* SETTINGS MODAL */}
        {showSettings && (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex justify-center items-center p-4">
             <div className="bg-[#111] w-full max-w-md border border-white/10 rounded-3xl shadow-2xl overflow-hidden animate-pop-up">
                <div className="p-6 border-b border-white/10 flex justify-between items-center bg-white/5">
                   <h2 className="text-xl font-display font-bold text-white">Настройки</h2>
                   <button onClick={() => setShowSettings(false)} className="text-white/50 hover:text-white transition-colors"><X /></button>
                </div>
                
                <div className="p-6 space-y-6">
                   {/* Table Color */}
                   <div>
                     <label className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-3 block">Атмосфера</label>
                     <div className="flex gap-3">
                        {(Object.keys(TABLE_STYLES) as TableColor[]).map(color => (
                           <button 
                             key={color}
                             onClick={() => setSettings(s => ({...s, tableColor: color}))}
                             className={`w-10 h-10 rounded-full border-2 transition-all ${TABLE_STYLES[color]} ${settings.tableColor === color ? 'border-white scale-110 shadow-[0_0_15px_rgba(255,255,255,0.3)]' : 'border-transparent opacity-40 hover:opacity-100'}`}
                             title={color}
                           />
                        ))}
                     </div>
                   </div>

                   {/* Dice Style */}
                   <div>
                     <label className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-3 block">Стиль костей</label>
                     <div className="grid grid-cols-2 gap-3">
                        {(Object.keys(DICE_STYLES) as DiceStyle[]).map(ds => (
                           <button 
                             key={ds}
                             onClick={() => setSettings(s => ({...s, diceStyle: ds}))}
                             className={`py-3 px-4 rounded-xl border text-sm capitalize font-medium flex justify-between items-center transition-all ${settings.diceStyle === ds ? 'bg-white text-black border-white' : 'bg-white/5 text-white/50 border-white/5 hover:bg-white/10'}`}
                           >
                             {ds}
                             {settings.diceStyle === ds && <div className="w-2 h-2 rounded-full bg-green-500"></div>}
                           </button>
                        ))}
                     </div>
                   </div>
                </div>
             </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default App;