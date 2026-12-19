import type { GameState, PlayerCard, PrizeType } from '../types';

export const PRIZE_ORDER: PrizeType[] = ['AMBO', 'TERNO', 'QUATERNA', 'CINQUINA', 'TOMBOLA'];

export const PRIZE_REQUIRED: Record<PrizeType, number> = {
  AMBO: 2,
  TERNO: 3,
  QUATERNA: 4,
  CINQUINA: 5,
  TOMBOLA: 15,
};

export function createEmptyGrid(): (number | null)[][] {
  return Array.from({ length: 3 }, () => Array(9).fill(null));
}

export function validateGrid(grid: (number | null)[][]): { valid: boolean; message?: string } {
  const seen = new Set<number>();
  let total = 0;
  for (let r = 0; r < 3; r++) {
    let rowCount = 0;
    for (let c = 0; c < 9; c++) {
      const val = grid[r][c];
      if (val !== null) {
        if (val < 1 || val > 90 || !Number.isInteger(val)) {
          return { valid: false, message: `Numero non valido: ${val}` };
        }
        if (seen.has(val)) {
          return { valid: false, message: `Numero duplicato: ${val}` };
        }
        seen.add(val);
        rowCount++;
        total++;
      }
    }
    if (rowCount > 5) {
      return { valid: false, message: `La riga ${r + 1} ha più di 5 numeri.` };
    }
  }
  if (total !== 15) {
    return { valid: false, message: `La schedina deve avere esattamente 15 numeri (ora: ${total}).` };
  }
  return { valid: true };
}

export function getLockedStatus(cardId: string, state: GameState): {
  cardLocked: boolean;
  lockedRows: Set<number>;
} {
  const lockedRows = new Set<number>();
  let cardLocked = false;
  if (state.currentPrize === 'TOMBOLA') {
    return { cardLocked: false, lockedRows };
  }
  for (const w of state.winners) {
    if (w.prize === 'TOMBOLA') continue;
    for (const item of w.winners) {
      if (item.cardId === cardId) {
        if (state.lockMode === 'SCHEDA') {
          cardLocked = true;
        } else if (state.lockMode === 'RIGHE' && item.rowIndex !== null) {
          lockedRows.add(item.rowIndex);
        }
      }
    }
  }
  return { cardLocked, lockedRows };
}

export interface EligibleWin {
  prize: PrizeType;
  rowIndex: number | null;
}

export function checkEligibleWin(card: PlayerCard, state: GameState): EligibleWin | null {
  const target = state.currentPrize;
  if (state.awardedPrizes.includes(target)) return null;

  const drawnSet = new Set(state.drawnNumbers);
  const { cardLocked, lockedRows } = getLockedStatus(card.id, state);

  if (target === 'TOMBOLA') {
    let hits = 0;
    for (const row of card.grid) {
      for (const n of row) {
        if (n !== null && drawnSet.has(n)) hits++;
      }
    }
    return hits === 15 ? { prize: 'TOMBOLA', rowIndex: null } : null;
  }

  if (cardLocked) return null;

  const required = PRIZE_REQUIRED[target];
  for (let r = 0; r < 3; r++) {
    if (lockedRows.has(r)) continue;
    let hits = 0;
    for (const n of card.grid[r]) {
      if (n !== null && drawnSet.has(n)) hits++;
    }
    if (hits >= required) {
      return { prize: target, rowIndex: r };
    }
  }
  return null;
}

export function getCardProgress(card: PlayerCard, state: GameState): { maxRowHits: number; totalHits: number } {
  const drawnSet = new Set(state.drawnNumbers);
  let maxRowHits = 0;
  let totalHits = 0;
  for (const row of card.grid) {
    let rHits = 0;
    for (const n of row) {
      if (n !== null && drawnSet.has(n)) {
        rHits++;
        totalHits++;
      }
    }
    if (rHits > maxRowHits) maxRowHits = rHits;
  }
  return { maxRowHits, totalHits };
}
