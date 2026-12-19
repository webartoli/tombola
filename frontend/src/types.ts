export type PrizeType = 'AMBO' | 'TERNO' | 'QUATERNA' | 'CINQUINA' | 'TOMBOLA';
export type LockMode = 'RIGHE' | 'SCHEDA';
export type ThemeId = 'nonna' | 'circolo' | 'minimal';
export type ColorMode = 'light' | 'dark';

export interface PlayerCard {
  id: string;
  label: string;
  /** 3 righe x 9 colonne. 0 = casella vuota */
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
  claims: ClaimRequest[];
  winners: WinnerRecord[];
  awardedPrizes: PrizeType[];
  createdAt: number;
  updatedAt: number;
}
