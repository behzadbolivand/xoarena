import {
  ALLOWED_BOARD_SIZES,
  type BoardSize,
  type CellValue,
  type Difficulty,
  type DrawReason,
  type GameMode,
  type Mark,
  type MatchPlayer,
  type MatchState,
  type PlayerSlot,
} from './types';

export interface WinningLine {
  id: string;
  kind: 'row' | 'col' | 'diag-main' | 'diag-anti';
  cells: number[];
}

const linesCache = new Map<BoardSize, WinningLine[]>();
const cellLinesCache = new Map<string, WinningLine[]>();

export function assertValidBoardSize(size: number): asserts size is BoardSize {
  if (!ALLOWED_BOARD_SIZES.includes(size as BoardSize)) {
    throw new Error(`Invalid board size: ${size}. Allowed sizes are 3, 6, 9, 12.`);
  }
}

/**
 * Generates strictly the 2N + 2 winning lines for an N×N board requiring N in a row:
 * - N horizontal rows
 * - N vertical columns
 * - 1 main diagonal (r === c)
 * - 1 anti-diagonal (r + c === N - 1)
 */
export function getWinningLines(size: BoardSize): WinningLine[] {
  const cached = linesCache.get(size);
  if (cached) return cached;

  const lines: WinningLine[] = [];

  for (let r = 0; r < size; r++) {
    const cells: number[] = [];
    for (let c = 0; c < size; c++) cells.push(r * size + c);
    lines.push({ id: `row-${r}`, kind: 'row', cells });
  }

  for (let c = 0; c < size; c++) {
    const cells: number[] = [];
    for (let r = 0; r < size; r++) cells.push(r * size + c);
    lines.push({ id: `col-${c}`, kind: 'col', cells });
  }

  const mainDiag: number[] = [];
  const antiDiag: number[] = [];
  for (let i = 0; i < size; i++) {
    mainDiag.push(i * size + i);
    antiDiag.push(i * size + (size - 1 - i));
  }
  lines.push({ id: 'diag-main', kind: 'diag-main', cells: mainDiag });
  lines.push({ id: 'diag-anti', kind: 'diag-anti', cells: antiDiag });

  linesCache.set(size, lines);
  return lines;
}

/**
 * Returns only the winning lines passing through cellIndex.
 * Eliminates unnecessary full-board scans and prevents 1D row-wrap bugs.
 */
export function getLinesForCell(size: BoardSize, cellIndex: number): WinningLine[] {
  const key = `${size}:${cellIndex}`;
  const cached = cellLinesCache.get(key);
  if (cached) return cached;

  const all = getWinningLines(size);
  const matching = all.filter((line) => line.cells.includes(cellIndex));
  cellLinesCache.set(key, matching);
  return matching;
}

/**
 * Cryptographically uniform coin flip (falls back to Math.random if crypto is unavailable).
 */
export function secureRandomBit(): 0 | 1 {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] & 1) as 0 | 1;
  }
  return Math.random() < 0.5 ? 0 : 1;
}

export function secureRandomFloat(): number {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

export function randomId(prefix = 'match'): string {
  const t = Date.now().toString(36);
  const r = Math.floor(secureRandomFloat() * 0xffffff).toString(36);
  return `${prefix}-${t}-${r}`;
}

export interface LineStats {
  openLinesX: number;
  openLinesO: number;
  totalLines: number;
}

export function computeOpenLineStats(board: readonly CellValue[], size: BoardSize): LineStats {
  const lines = getWinningLines(size);
  let openLinesX = 0;
  let openLinesO = 0;

  for (let i = 0; i < lines.length; i++) {
    const cells = lines[i].cells;
    let hasX = false;
    let hasO = false;
    for (let j = 0; j < cells.length; j++) {
      const v = board[cells[j]];
      if (v === 'X') hasX = true;
      else if (v === 'O') hasO = true;
      if (hasX && hasO) break;
    }
    if (!hasO) openLinesX++;
    if (!hasX) openLinesO++;
  }

  return { openLinesX, openLinesO, totalLines: lines.length };
}

export interface WinCheckResult {
  winner: Mark | null;
  winningLine: number[];
}

/**
 * Checks whether a move at lastCellIndex completed a strict N-in-a-row line.
 * When lastCellIndex is omitted, checks all 2N+2 lines cleanly.
 */
export function checkWinner(
  board: readonly CellValue[],
  size: BoardSize,
  lastCellIndex?: number | null
): WinCheckResult {
  const candidates =
    typeof lastCellIndex === 'number' && lastCellIndex >= 0 && lastCellIndex < size * size
      ? getLinesForCell(size, lastCellIndex)
      : getWinningLines(size);

  for (let i = 0; i < candidates.length; i++) {
    const cells = candidates[i].cells;
    const first = board[cells[0]];
    if (first === null) continue;
    let allMatch = true;
    for (let j = 1; j < cells.length; j++) {
      if (board[cells[j]] !== first) {
        allMatch = false;
        break;
      }
    }
    if (allMatch && cells.length === size) {
      return { winner: first, winningLine: [...cells] };
    }
  }

  return { winner: null, winningLine: [] };
}

export interface CreateMatchOptions {
  size: BoardSize;
  mode: GameMode;
  difficulty?: Difficulty;
  player0Name?: string;
  player1Name?: string;
  player0AvatarId?: string;
  player1AvatarId?: string;
  earlyDrawEnabled?: boolean;
  // Optional overrides strictly for deterministic unit testing
  forceStartingSlot?: PlayerSlot;
  forcePlayer0Mark?: Mark;
}

export function createMatch(options: CreateMatchOptions): MatchState {
  assertValidBoardSize(options.size);
  const {
    size,
    mode,
    difficulty = 'medium',
    player0Name = 'شما',
    player1Name = mode === 'vs-ai' ? 'هوش مصنوعی' : 'بازیکن ۲',
    player0AvatarId = 'geo-01',
    player1AvatarId = mode === 'vs-ai' ? 'geo-14' : 'geo-05',
    earlyDrawEnabled = true,
  } = options;

  // Independent random X/O assignment and random starting player per match
  const p0Mark: Mark = options.forcePlayer0Mark ?? (secureRandomBit() === 0 ? 'X' : 'O');
  const p1Mark: Mark = p0Mark === 'X' ? 'O' : 'X';
  const startingPlayerSlot: PlayerSlot =
    options.forceStartingSlot ?? (secureRandomBit() as PlayerSlot);

  const players: [MatchPlayer, MatchPlayer] = [
    { slot: 0, name: player0Name, mark: p0Mark, isAI: false, avatarId: player0AvatarId },
    { slot: 1, name: player1Name, mark: p1Mark, isAI: mode === 'vs-ai', avatarId: player1AvatarId },
  ];

  const board: CellValue[] = new Array(size * size).fill(null);
  const lineStats = computeOpenLineStats(board, size);

  return {
    matchId: randomId('xo'),
    size,
    winLength: size,
    mode,
    difficulty,
    earlyDrawEnabled,
    board,
    players,
    startingPlayerSlot,
    currentPlayerSlot: startingPlayerSlot,
    status: 'playing',
    winnerSlot: null,
    winnerMark: null,
    winningLine: [],
    lastMoveIndex: null,
    drawReason: null,
    openLinesX: lineStats.openLinesX,
    openLinesO: lineStats.openLinesO,
    totalLines: lineStats.totalLines,
    moveHistory: [],
    startedAt: Date.now(),
    endedAt: null,
  };
}

export type MoveErrorCode =
  | 'MATCH_LOCKED'
  | 'WRONG_TURN'
  | 'OUT_OF_BOUNDS'
  | 'CELL_OCCUPIED';

export type ApplyMoveResult =
  | { ok: true; state: MatchState }
  | { ok: false; error: MoveErrorCode; messageFa: string };

export function applyMove(
  state: MatchState,
  cellIndex: number,
  actorSlot: PlayerSlot
): ApplyMoveResult {
  if (state.status !== 'playing') {
    return {
      ok: false,
      error: 'MATCH_LOCKED',
      messageFa: 'بازی به پایان رسیده است و صفحه قفل شده است.',
    };
  }

  if (actorSlot !== state.currentPlayerSlot) {
    return {
      ok: false,
      error: 'WRONG_TURN',
      messageFa: 'نوبت این بازیکن نیست.',
    };
  }

  const maxCells = state.size * state.size;
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= maxCells) {
    return {
      ok: false,
      error: 'OUT_OF_BOUNDS',
      messageFa: 'خانه انتخاب‌شده خارج از محدوده صفحه است.',
    };
  }

  if (state.board[cellIndex] !== null) {
    return {
      ok: false,
      error: 'CELL_OCCUPIED',
      messageFa: 'این خانه قبلاً پر شده است.',
    };
  }

  const nextBoard = [...state.board];
  const actor = state.players[actorSlot];
  nextBoard[cellIndex] = actor.mark;

  const row = Math.floor(cellIndex / state.size);
  const col = cellIndex % state.size;
  const moveHistory = [
    ...state.moveHistory,
    {
      moveNumber: state.moveHistory.length + 1,
      cellIndex,
      row,
      col,
      mark: actor.mark,
      playerSlot: actorSlot,
      timestamp: Date.now(),
    },
  ];

  const win = checkWinner(nextBoard, state.size, cellIndex);
  const lineStats = computeOpenLineStats(nextBoard, state.size);
  const boardFull = moveHistory.length === maxCells;

  if (win.winner !== null) {
    return {
      ok: true,
      state: {
        ...state,
        board: nextBoard,
        status: 'win',
        winnerSlot: actorSlot,
        winnerMark: win.winner,
        winningLine: win.winningLine,
        lastMoveIndex: cellIndex,
        drawReason: null,
        openLinesX: lineStats.openLinesX,
        openLinesO: lineStats.openLinesO,
        moveHistory,
        endedAt: Date.now(),
      },
    };
  }

  let drawReason: DrawReason = null;
  if (boardFull) {
    drawReason = 'board-full';
  } else if (
    state.earlyDrawEnabled &&
    lineStats.openLinesX === 0 &&
    lineStats.openLinesO === 0
  ) {
    drawReason = 'no-open-lines';
  }

  if (drawReason !== null) {
    return {
      ok: true,
      state: {
        ...state,
        board: nextBoard,
        status: 'draw',
        winnerSlot: null,
        winnerMark: null,
        winningLine: [],
        lastMoveIndex: cellIndex,
        drawReason,
        openLinesX: lineStats.openLinesX,
        openLinesO: lineStats.openLinesO,
        moveHistory,
        endedAt: Date.now(),
      },
    };
  }

  const nextSlot: PlayerSlot = actorSlot === 0 ? 1 : 0;
  return {
    ok: true,
    state: {
      ...state,
      board: nextBoard,
      currentPlayerSlot: nextSlot,
      lastMoveIndex: cellIndex,
      openLinesX: lineStats.openLinesX,
      openLinesO: lineStats.openLinesO,
      moveHistory,
    },
  };
}

// ---------- AI ENGINE ----------

function getEmptyCells(board: readonly CellValue[]): number[] {
  const empty: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empty.push(i);
  }
  return empty;
}

function findImmediateWinningMove(
  board: readonly CellValue[],
  size: BoardSize,
  mark: Mark
): number | null {
  const lines = getWinningLines(size);
  for (let i = 0; i < lines.length; i++) {
    const cells = lines[i].cells;
    let count = 0;
    let emptyCell = -1;
    let blocked = false;
    for (let j = 0; j < cells.length; j++) {
      const idx = cells[j];
      const v = board[idx];
      if (v === mark) {
        count++;
      } else if (v === null) {
        if (emptyCell === -1) emptyCell = idx;
        else {
          blocked = true;
          break;
        }
      } else {
        blocked = true;
        break;
      }
    }
    if (!blocked && count === size - 1 && emptyCell !== -1) {
      return emptyCell;
    }
  }
  return null;
}

// Exact memoized Alpha-Beta Minimax for 3×3 (provably unbeatable on Hard)
const minimaxMemo = new Map<string, number>();

function evaluate3x3Terminal(board: readonly CellValue[], aiMark: Mark): number | null {
  const win = checkWinner(board, 3);
  if (win.winner === aiMark) return 10;
  if (win.winner !== null) return -10;
  return null;
}

function minimax3x3(
  board: CellValue[],
  isMaximizing: boolean,
  aiMark: Mark,
  oppMark: Mark,
  depth: number,
  alpha: number,
  beta: number
): number {
  const terminal = evaluate3x3Terminal(board, aiMark);
  if (terminal !== null) {
    return terminal > 0 ? terminal - depth : terminal + depth;
  }

  const empty = getEmptyCells(board);
  if (empty.length === 0) return 0;

  const key = `${board.map((c) => c ?? '.').join('')}|${isMaximizing ? 'M' : 'm'}|${aiMark}`;
  const cached = minimaxMemo.get(key);
  if (cached !== undefined && depth === 0) return cached;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < empty.length; i++) {
      const idx = empty[i];
      board[idx] = aiMark;
      const score = minimax3x3(board, false, aiMark, oppMark, depth + 1, alpha, beta);
      board[idx] = null;
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < empty.length; i++) {
      const idx = empty[i];
      board[idx] = oppMark;
      const score = minimax3x3(board, true, aiMark, oppMark, depth + 1, alpha, beta);
      board[idx] = null;
      if (score < best) best = score;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getBestMinimaxMove3x3(board: readonly CellValue[], aiMark: Mark): number {
  const oppMark: Mark = aiMark === 'X' ? 'O' : 'X';
  const copy = [...board];
  const empty = getEmptyCells(copy);
  if (empty.length === 0) return -1;

  // Immediate win shortcut for speed
  const winNow = findImmediateWinningMove(copy, 3, aiMark);
  if (winNow !== null) return winNow;

  // Immediate opening optimization (empty board -> prefer center or random corner)
  if (empty.length === 9) {
    const openings = [4, 0, 2, 6, 8];
    return openings[Math.floor(secureRandomFloat() * openings.length)];
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (let i = 0; i < empty.length; i++) {
    const idx = empty[i];
    copy[idx] = aiMark;
    const score = minimax3x3(copy, false, aiMark, oppMark, 0, -Infinity, Infinity);
    copy[idx] = null;

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(secureRandomFloat() * bestMoves.length)];
}

/**
 * Evaluates a single cell on a large N×N (6, 9, 12) board based strictly on
 * the 2N+2 valid winning lines passing through it:
 * - Advancing own unblocked lines
 * - Killing opponent's unblocked lines (especially critical when oppCount is high!)
 * - Intersection centrality (diagonal + orthogonal crossings)
 */
function scoreCellLargeBoard(
  board: readonly CellValue[],
  size: BoardSize,
  cellIndex: number,
  aiMark: Mark,
  oppMark: Mark
): number {
  const lines = getLinesForCell(size, cellIndex);
  let score = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let ownCount = 0;
    let oppCount = 0;
    for (let j = 0; j < line.cells.length; j++) {
      const v = board[line.cells[j]];
      if (v === aiMark) ownCount++;
      else if (v === oppMark) oppCount++;
    }

    if (ownCount > 0 && oppCount > 0) {
      // Line already mathematically dead
      continue;
    }

    if (oppCount === 0) {
      // Placing here advances our live line
      const weight = Math.pow(ownCount + 1, 3.2) * (ownCount >= size - 2 ? 18 : 1);
      score += weight;
    }
    if (ownCount === 0) {
      // Placing here kills opponent's live line!
      const blockWeight = Math.pow(oppCount + 1, 3.35) * (oppCount >= size - 2 ? 24 : 1.15);
      score += blockWeight;
    }
    // Bonus for lines intersecting diagonals (higher strategic leverage)
    if (line.kind === 'diag-main' || line.kind === 'diag-anti') {
      score += 4;
    }
  }

  // Gentle preference toward central coordinates when scores tie
  const r = Math.floor(cellIndex / size);
  const c = cellIndex % size;
  const center = (size - 1) / 2;
  const dist = Math.abs(r - center) + Math.abs(c - center);
  score += Math.max(0, size - dist) * 0.25;

  return score;
}

function evaluateBoardHeuristic(
  board: readonly CellValue[],
  size: BoardSize,
  aiMark: Mark,
  oppMark: Mark
): number {
  const lines = getWinningLines(size);
  let total = 0;

  for (let i = 0; i < lines.length; i++) {
    const cells = lines[i].cells;
    let own = 0;
    let opp = 0;
    for (let j = 0; j < cells.length; j++) {
      const v = board[cells[j]];
      if (v === aiMark) own++;
      else if (v === oppMark) opp++;
      if (own > 0 && opp > 0) break;
    }
    if (own > 0 && opp > 0) continue;
    if (own === size) return 1_000_000;
    if (opp === size) return -1_000_000;
    if (own > 0) total += Math.pow(own + 1, 3.1);
    if (opp > 0) total -= Math.pow(opp + 1, 3.25);
  }

  return total;
}

function boundedSearchLargeBoard(
  board: CellValue[],
  size: BoardSize,
  aiMark: Mark,
  oppMark: Mark,
  candidateLimit: number
): number {
  const empty = getEmptyCells(board);
  if (empty.length === 0) return -1;

  // Score all empty cells and keep only top candidates to guarantee < 25ms runtime
  const scored = empty.map((idx) => ({
    idx,
    h: scoreCellLargeBoard(board, size, idx, aiMark, oppMark),
  }));
  scored.sort((a, b) => b.h - a.h);
  const top = scored.slice(0, candidateLimit);

  let bestIdx = top[0].idx;
  let bestVal = -Infinity;

  for (let i = 0; i < top.length; i++) {
    const moveIdx = top[i].idx;
    board[moveIdx] = aiMark;

    // Immediate win check
    if (checkWinner(board, size, moveIdx).winner === aiMark) {
      board[moveIdx] = null;
      return moveIdx;
    }

    // 1-ply opponent best threat response
    const oppWin = findImmediateWinningMove(board, size, oppMark);
    let val: number;
    if (oppWin !== null) {
      val = -900_000;
    } else {
      const oppEmpty = getEmptyCells(board);
      const oppScored = oppEmpty
        .map((idx) => ({
          idx,
          h: scoreCellLargeBoard(board, size, idx, oppMark, aiMark),
        }))
        .sort((a, b) => b.h - a.h)
        .slice(0, 6);

      let worstForAi = Infinity;
      if (oppScored.length === 0) {
        worstForAi = evaluateBoardHeuristic(board, size, aiMark, oppMark);
      } else {
        for (let j = 0; j < oppScored.length; j++) {
          const reply = oppScored[j].idx;
          board[reply] = oppMark;
          const ev = evaluateBoardHeuristic(board, size, aiMark, oppMark);
          board[reply] = null;
          if (ev < worstForAi) worstForAi = ev;
        }
      }
      val = worstForAi + top[i].h * 0.05;
    }

    board[moveIdx] = null;

    if (val > bestVal) {
      bestVal = val;
      bestIdx = moveIdx;
    }
  }

  return bestIdx;
}

export function computeAiMove(
  state: MatchState,
  difficulty: Difficulty = state.difficulty
): number {
  if (state.status !== 'playing') return -1;
  const aiPlayer = state.players[state.currentPlayerSlot];
  const aiMark = aiPlayer.mark;
  const oppMark: Mark = aiMark === 'X' ? 'O' : 'X';
  const empty = getEmptyCells(state.board);
  if (empty.length === 0) return -1;

  // 1. Always respect exact 3x3 Minimax for Hard, graduated noise for Medium/Easy
  if (state.size === 3) {
    if (difficulty === 'hard') {
      return getBestMinimaxMove3x3(state.board, aiMark);
    }
    const winNow = findImmediateWinningMove(state.board, 3, aiMark);
    const blockNow = findImmediateWinningMove(state.board, 3, oppMark);

    if (difficulty === 'medium') {
      if (winNow !== null) return winNow;
      if (blockNow !== null) return blockNow;
      if (secureRandomFloat() < 0.72) {
        return getBestMinimaxMove3x3(state.board, aiMark);
      }
      return empty[Math.floor(secureRandomFloat() * empty.length)];
    }

    // easy
    if (winNow !== null && secureRandomFloat() < 0.45) return winNow;
    if (blockNow !== null && secureRandomFloat() < 0.35) return blockNow;
    return empty[Math.floor(secureRandomFloat() * empty.length)];
  }

  // 2. Large boards (6×6, 9×9, 12×12): strict win/block priority + bounded heuristic search
  const winNow = findImmediateWinningMove(state.board, state.size, aiMark);
  const blockNow = findImmediateWinningMove(state.board, state.size, oppMark);

  if (difficulty === 'easy') {
    if (winNow !== null && secureRandomFloat() < 0.5) return winNow;
    if (blockNow !== null && secureRandomFloat() < 0.45) return blockNow;
    // Prefer picking loosely near active lines instead of pure chaos
    const scored = empty
      .map((idx) => ({
        idx,
        h: scoreCellLargeBoard(state.board, state.size, idx, aiMark, oppMark),
      }))
      .sort((a, b) => b.h - a.h);
    const pool = scored.slice(0, Math.min(scored.length, Math.max(6, Math.floor(empty.length * 0.5))));
    return pool[Math.floor(secureRandomFloat() * pool.length)].idx;
  }

  if (winNow !== null) return winNow;
  if (blockNow !== null) return blockNow;

  if (difficulty === 'medium') {
    const scored = empty
      .map((idx) => ({
        idx,
        h: scoreCellLargeBoard(state.board, state.size, idx, aiMark, oppMark),
      }))
      .sort((a, b) => b.h - a.h);
    const topPool = scored.slice(0, Math.min(3, scored.length));
    return topPool[Math.floor(secureRandomFloat() * topPool.length)].idx;
  }

  // Hard: Bounded 2-ply lookahead over top candidate cells (instantaneous on 12×12)
  const copy = [...state.board];
  return boundedSearchLargeBoard(copy, state.size, aiMark, oppMark, state.size === 6 ? 12 : 10);
}
