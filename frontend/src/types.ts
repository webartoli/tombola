export type PrizeType = 'AMBO' | 'TERNO' | 'QUATERNA' | 'CINQUINA' | 'TOMBOLA';
export type LockMode = 'RIGHE' | 'SCHEDA';
export type ThemeId = 'nonna' | 'circolo' | 'minimal';
export type ColorMode = 'light' | 'dark';

export interface PlayerCard {
  id: string;
  label: string;
  grid: (number | null)[][];
}

export interface PlayerProfile {
  id: string;
  name: string;
  cards: PlayerCard[];
}

export interface ClaimRequest {
  id: string;
  playerName: string;
  cardId: string;
  cardLabel: string;
  prize: PrizeType;
  rowIndex: number | null;
  numbers?: number[];
  clientId: string;
  createdAt: number;
}

export interface WinnerRecord {
  prize: PrizeType;
  winners: {
    playerName: string;
    cardId: string;
    cardLabel: string;
    rowIndex: number | null;
  }[];
  numbers?: number[];
  drawnCount?: number;
  confirmedAt: number;
}

export interface GameState {
  roomName: string;
  exists: boolean;
  drawnNumbers: number[];
  currentPrize: PrizeType;
  lockMode: LockMode;
  boardTheme: ThemeId;
  boardColorMode: ColorMode;
  tvShowJoinQr: boolean;
  claims: ClaimRequest[];
  winners: WinnerRecord[];
  awardedPrizes: PrizeType[];
  createdAt: number;
  updatedAt: number;
}
