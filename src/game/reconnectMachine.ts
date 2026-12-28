/**
 * Server-Authoritative 15-Second Reconnection State Machine
 * Mirrors the exact contract required for Firebase Functions / RTDB presence / Firestore transactions.
 * All terminal results are recorded strictly once via idempotent resultId guard.
 */

export const GRACE_PERIOD_MS = 15_000;

export type ConnectionMatchState =
  | 'ACTIVE'
  | 'P1_DISCONNECTED'
  | 'P2_DISCONNECTED'
  | 'BOTH_DISCONNECTED'
  | 'COMPLETED_WIN'
  | 'COMPLETED_FORFEIT'
  | 'COMPLETED_DRAW'
  | 'VOIDED_NO_RATING';

export interface ReconnectAuditLog {
  id: number;
  atMs: number;
  event: string;
  detailFa: string;
  stateAfter: ConnectionMatchState;
}

export interface ReconnectSnapshot {
  matchId: string;
  resultId: string;
  state: ConnectionMatchState;
  nowMs: number;
  p1Connected: boolean;
  p2Connected: boolean;
  p1DeadlineMs: number | null;
  p2DeadlineMs: number | null;
  winnerSlot: 0 | 1 | null;
  ratingChanged: boolean;
  resultRecorded: boolean;
  recordedResultIds: string[];
  duplicateWriteBlockedCount: number;
  logs: ReconnectAuditLog[];
}

export function createReconnectSnapshot(matchId = 'online-demo-01', nowMs = 0): ReconnectSnapshot {
  return {
    matchId,
    resultId: `res-${matchId}-final`,
    state: 'ACTIVE',
    nowMs,
    p1Connected: true,
    p2Connected: true,
    p1DeadlineMs: null,
    p2DeadlineMs: null,
    winnerSlot: null,
    ratingChanged: false,
    resultRecorded: false,
    recordedResultIds: [],
    duplicateWriteBlockedCount: 0,
    logs: [
      {
        id: 1,
        atMs: nowMs,
        event: 'MATCH_STARTED',
        detailFa: 'هر دو بازیکن متصل هستند و بازی در حالت فعال آغاز شد.',
        stateAfter: 'ACTIVE',
      },
    ],
  };
}

function isTerminal(state: ConnectionMatchState): boolean {
  return (
    state === 'COMPLETED_WIN' ||
    state === 'COMPLETED_FORFEIT' ||
    state === 'COMPLETED_DRAW' ||
    state === 'VOIDED_NO_RATING'
  );
}

function recordTerminalIdempotent(
  snap: ReconnectSnapshot,
  nextState: ConnectionMatchState,
  winnerSlot: 0 | 1 | null,
  ratingChanged: boolean,
  event: string,
  detailFa: string
): ReconnectSnapshot {
  if (snap.recordedResultIds.includes(snap.resultId)) {
    return {
      ...snap,
      duplicateWriteBlockedCount: snap.duplicateWriteBlockedCount + 1,
      logs: [
        {
          id: snap.logs.length + 1,
          atMs: snap.nowMs,
          event: 'IDEMPOTENT_DUPLICATE_IGNORED',
          detailFa: `درخواست تکراری ثبت نتیجه (${snap.resultId}) مسدود شد.`,
          stateAfter: snap.state,
        },
        ...snap.logs,
      ],
    };
  }

  return {
    ...snap,
    state: nextState,
    winnerSlot,
    ratingChanged,
    resultRecorded: true,
    recordedResultIds: [...snap.recordedResultIds, snap.resultId],
    logs: [
      {
        id: snap.logs.length + 1,
        atMs: snap.nowMs,
        event,
        detailFa,
        stateAfter: nextState,
      },
      ...snap.logs,
    ],
  };
}

export function disconnectPlayer(snap: ReconnectSnapshot, slot: 0 | 1): ReconnectSnapshot {
  if (isTerminal(snap.state)) return snap;

  const p1Connected = slot === 0 ? false : snap.p1Connected;
  const p2Connected = slot === 1 ? false : snap.p2Connected;
  const p1DeadlineMs =
    slot === 0 ? snap.p1DeadlineMs ?? snap.nowMs + GRACE_PERIOD_MS : snap.p1DeadlineMs;
  const p2DeadlineMs =
    slot === 1 ? snap.p2DeadlineMs ?? snap.nowMs + GRACE_PERIOD_MS : snap.p2DeadlineMs;

  const nextState: ConnectionMatchState =
    !p1Connected && !p2Connected
      ? 'BOTH_DISCONNECTED'
      : !p1Connected
      ? 'P1_DISCONNECTED'
      : 'P2_DISCONNECTED';

  return {
    ...snap,
    p1Connected,
    p2Connected,
    p1DeadlineMs,
    p2DeadlineMs,
    state: nextState,
    logs: [
      {
        id: snap.logs.length + 1,
        atMs: snap.nowMs,
        event: slot === 0 ? 'P1_DISCONNECTED' : 'P2_DISCONNECTED',
        detailFa: `ارتباط بازیکن ${slot + 1} قطع شد. مهلت دقیق بازگشت: ۱۵ ثانیه (تا ${((slot === 0 ? p1DeadlineMs! : p2DeadlineMs!) / 1000).toFixed(1)}s).`,
        stateAfter: nextState,
      },
      ...snap.logs,
    ],
  };
}

export function reconnectPlayer(snap: ReconnectSnapshot, slot: 0 | 1): ReconnectSnapshot {
  if (isTerminal(snap.state)) return snap;

  // Check if player's deadline already expired at current server timestamp
  const ticked = advanceClock(snap, 0);
  if (isTerminal(ticked.state)) return ticked;

  const p1Connected = slot === 0 ? true : ticked.p1Connected;
  const p2Connected = slot === 1 ? true : ticked.p2Connected;
  const p1DeadlineMs = slot === 0 ? null : ticked.p1DeadlineMs;
  const p2DeadlineMs = slot === 1 ? null : ticked.p2DeadlineMs;

  const nextState: ConnectionMatchState =
    p1Connected && p2Connected
      ? 'ACTIVE'
      : !p1Connected
      ? 'P1_DISCONNECTED'
      : 'P2_DISCONNECTED';

  return {
    ...ticked,
    p1Connected,
    p2Connected,
    p1DeadlineMs,
    p2DeadlineMs,
    state: nextState,
    logs: [
      {
        id: ticked.logs.length + 1,
        atMs: ticked.nowMs,
        event: slot === 0 ? 'P1_RECONNECTED' : 'P2_RECONNECTED',
        detailFa:
          nextState === 'ACTIVE'
            ? `بازیکن ${slot + 1} پیش از پایان ۱۵ ثانیه بازگشت؛ بازی از سر گرفته شد.`
            : `بازیکن ${slot + 1} بازگشت؛ منتظر بازگشت حریف در مهلت باقی‌مانده.`,
        stateAfter: nextState,
      },
      ...ticked.logs,
    ],
  };
}

export function advanceClock(snap: ReconnectSnapshot, deltaMs: number): ReconnectSnapshot {
  if (isTerminal(snap.state)) {
    return { ...snap, nowMs: snap.nowMs + Math.max(0, deltaMs) };
  }

  const nextNow = snap.nowMs + Math.max(0, deltaMs);
  const current: ReconnectSnapshot = { ...snap, nowMs: nextNow };

  const p1Expired =
    !current.p1Connected && current.p1DeadlineMs !== null && nextNow >= current.p1DeadlineMs;
  const p2Expired =
    !current.p2Connected && current.p2DeadlineMs !== null && nextNow >= current.p2DeadlineMs;

  // Simultaneous disconnect where neither returned within 15s -> VOID, no rating change
  if (p1Expired && p2Expired) {
    return recordTerminalIdempotent(
      current,
      'VOIDED_NO_RATING',
      null,
      false,
      'MATCH_VOIDED_BOTH_EXPIRED',
      'مهلت ۱۵ ثانیه‌ای هر دو بازیکن به پایان رسید؛ بازی باطل شد و هیچ تغییری در امتیاز ثبت نمی‌شود.'
    );
  }

  // Only Player 1 expired -> Player 2 wins by forfeit
  if (p1Expired && !current.p2Connected) {
    // Player 2 is still disconnected (within their own 15s window) -> wait until either P2 returns or expires
    return current;
  }

  if (p2Expired && !current.p1Connected) {
    // Player 1 is still disconnected (within their own 15s window) -> wait until either P1 returns or expires
    return current;
  }

  if (p1Expired && current.p2Connected) {
    return recordTerminalIdempotent(
      current,
      'COMPLETED_FORFEIT',
      1,
      true,
      'P1_FORFEIT_TIMEOUT',
      'مهلت ۱۵ ثانیه‌ای بازیکن ۱ پایان یافت؛ بازیکن ۲ با انصراف فنی برنده شد (ثبت یکتا).'
    );
  }

  if (p2Expired && current.p1Connected) {
    return recordTerminalIdempotent(
      current,
      'COMPLETED_FORFEIT',
      0,
      true,
      'P2_FORFEIT_TIMEOUT',
      'مهلت ۱۵ ثانیه‌ای بازیکن ۲ پایان یافت؛ بازیکن ۱ با انصراف فنی برنده شد (ثبت یکتا).'
    );
  }

  return current;
}

export function attemptDuplicateResultWrite(snap: ReconnectSnapshot): ReconnectSnapshot {
  if (!snap.resultRecorded) {
    return {
      ...snap,
      logs: [
        {
          id: snap.logs.length + 1,
          atMs: snap.nowMs,
          event: 'NO_RESULT_TO_DUPLICATE',
          detailFa: 'هنوز نتیجه نهایی ثبت نشده است.',
          stateAfter: snap.state,
        },
        ...snap.logs,
      ],
    };
  }
  return recordTerminalIdempotent(
    snap,
    snap.state,
    snap.winnerSlot,
    snap.ratingChanged,
    'DUPLICATE_ATTEMPT',
    'تلاش مجدد برای ثبت نتیجه نهایی'
  );
}
