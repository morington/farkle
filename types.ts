export interface DieState {
  id: number;
  value: number;
  isHeld: boolean;
  isLocked: boolean;
  isRolling: boolean;
  position: {
    x: number; // percentage 0-100
    y: number; // percentage 0-100
    rotation: number; // degrees
  };
}

export type GamePhase = 'menu' | 'player_turn' | 'computer_turn' | 'game_over';
export type TurnPhase = 'rolling' | 'selecting' | 'farkle';

export type TableColor = 'green' | 'red' | 'blue' | 'black' | 'purple';
export type TablePattern = 'plain' | 'felt' | 'wood' | 'leather';
export type DiceStyle = 'classic' | 'bone' | 'gold' | 'neon';

export interface GameSettings {
  targetScore: number;
  tableColor: TableColor;
  tablePattern: TablePattern;
  diceStyle: DiceStyle;
}

export interface ScoringGroup {
  dice: number[];
  score: number;
  description: string;
  originalIds?: number[];
}

export interface ScoringResult {
  score: number;
  groups: ScoringGroup[];
  leftoverDice: number[];
}

export interface HistoryEntry {
  round: number;
  turn: number; // Global turn counter
  actor: 'Игрок' | 'Компьютер';
  score: number;
  totalScore: number;
  event?: 'Farkle' | 'Win';
  groups?: ScoringGroup[]; // Added to store the dice combinations used
}