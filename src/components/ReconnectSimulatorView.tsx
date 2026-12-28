import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, ShieldCheck, Wifi, WifiOff, Clock } from 'lucide-react';
import {
  advanceClock,
  attemptDuplicateResultWrite,
  createReconnectSnapshot,
  disconnectPlayer,
  GRACE_PERIOD_MS,
  reconnectPlayer,
  type ConnectionMatchState,
  type ReconnectSnapshot,
} from '../game/reconnectMachine';

const STATE_LABEL_FA: Record<ConnectionMatchState, string> = {
  ACTIVE: 'فعال (هر دو متصل)',
  P1_DISCONNECTED: 'بازیکن ۱ قطع شده (شمارش معکوس ۱۵ ثانیه)',
  P2_DISCONNECTED: 'بازیکن ۲ قطع شده (شمارش معکوس ۱۵ ثانیه)',
  BOTH_DISCONNECTED: 'قطع اتصال هم‌زمان هر دو بازیکن',
  COMPLETED_WIN: 'پایان با برد عادی',
  COMPLETED_FORFEIT: 'پایان با باخت فنی (پایان ۱۵ ثانیه)',
  COMPLETED_DRAW: 'پایان با تساوی',
  VOIDED_NO_RATING: 'بازی باطل شد (بدون تغییر امتیاز)',
};

export const ReconnectSimulatorView: React.FC = () => {
  const [snap, setSnap] = useState<ReconnectSnapshot>(() => createReconnectSnapshot('arena-15s-demo', 0));
  const [autoRun, setAutoRun] = useState(false);

  useEffect(() => {
    if (!autoRun) return;
    const timer = window.setInterval(() => {
      setSnap((prev) => advanceClock(prev, 250));
    }, 250);
    return () => window.clearInterval(timer);
  }, [autoRun]);

  const p1Remain =
    snap.p1DeadlineMs !== null ? Math.max(0, (snap.p1DeadlineMs - snap.nowMs) / 1000) : null;
  const p2Remain =
    snap.p2DeadlineMs !== null ? Math.max(0, (snap.p2DeadlineMs - snap.nowMs) / 1000) : null;

  const isTerminal =
    snap.state === 'COMPLETED_FORFEIT' ||
    snap.state === 'VOIDED_NO_RATING' ||
    snap.state === 'COMPLETED_WIN' ||
    snap.state === 'COMPLETED_DRAW';

  return (
    <div className="space-y-6 animate-panel">
      <div className="space-y-1">
        <h2 className="text-xl font-bold">ماشین حالت قطع و وصل اتصال (مهلت دقیق ۱۵ ثانیه)</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          این شبیه‌ساز دقیقاً همان منطق سرورمحور (Firebase RTDB Presence + Firestore Transaction) را برای تست همه سناریوهای لبه اجرا می‌کند.
        </p>
      </div>

      {/* State overview row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 border border-[var(--border)] rounded-2xl p-4 bg-[var(--surface)]">
        <div className="md:col-span-2">
          <div className="text-xs text-[var(--text-secondary)]">وضعیت فعلی</div>
          <div className="text-base font-bold mt-1">{STATE_LABEL_FA[snap.state]}</div>
        </div>
        <div>
          <div className="text-xs text-[var(--text-secondary)]">زمان سرور (شبیه‌سازی)</div>
          <div className="text-base font-bold tabular-nums mt-1">{(snap.nowMs / 1000).toFixed(2)}s</div>
        </div>
        <div>
          <div className="text-xs text-[var(--text-secondary)]">تغییر امتیاز / ثبت یکتا</div>
          <div className="text-sm font-semibold mt-1 tabular-nums">
            {snap.resultRecorded
              ? `${snap.ratingChanged ? 'امتیاز اعمال شد' : 'بدون تغییر امتیاز'} · تکراری مسدود: ${snap.duplicateWriteBlockedCount}`
              : 'هنوز ثبت نشده'}
          </div>
        </div>
      </div>

      {/* Two player connection cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { slot: 0 as const, label: 'بازیکن ۱', connected: snap.p1Connected, remain: p1Remain },
          { slot: 1 as const, label: 'بازیکن ۲', connected: snap.p2Connected, remain: p2Remain },
        ].map((p) => {
          const pct = p.remain !== null ? Math.min(100, (p.remain / (GRACE_PERIOD_MS / 1000)) * 100) : 100;
          return (
            <div
              key={p.slot}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {p.connected ? (
                    <Wifi className="w-4 h-4" style={{ color: 'var(--success)' }} />
                  ) : (
                    <WifiOff className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                  )}
                  <span className="font-semibold">{p.label}</span>
                  {snap.winnerSlot === p.slot && (
                    <span className="text-xs font-semibold" style={{ color: 'var(--accent-strong)' }}>
                      · برنده
                    </span>
                  )}
                </div>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {p.connected
                    ? 'متصل'
                    : p.remain !== null
                    ? `مهلت باقی‌مانده: ${p.remain.toFixed(1)}s`
                    : 'قطع'}
                </span>
              </div>

              <div className="h-2 rounded-full overflow-hidden bg-[var(--board-bg)] border border-[var(--border)]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${p.connected ? 100 : pct}%`,
                    backgroundColor: p.connected
                      ? 'var(--success)'
                      : pct < 35
                      ? 'var(--danger)'
                      : 'var(--accent)',
                  }}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!p.connected || isTerminal}
                  onClick={() => setSnap((prev) => disconnectPlayer(prev, p.slot))}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  قطع اتصال
                </button>
                <button
                  type="button"
                  disabled={p.connected || isTerminal}
                  onClick={() => setSnap((prev) => reconnectPlayer(prev, p.slot))}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  اتصال مجدد
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Time controls & Idempotency test */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoRun((r) => !r)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--cell-hover)] cursor-pointer"
        >
          {autoRun ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {autoRun ? 'توقف زمان' : 'اجرای خودکار زمان'}
        </button>
        {[1000, 5000, 15000].map((ms) => (
          <button
            key={ms}
            type="button"
            onClick={() => setSnap((prev) => advanceClock(prev, ms))}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] tabular-nums cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            +{ms / 1000} ثانیه
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSnap((prev) => attemptDuplicateResultWrite(prev))}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--accent)] bg-[var(--cell-last)] hover:opacity-90 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          تست ثبت تکراری (Idempotency)
        </button>
        <button
          type="button"
          onClick={() => {
            setAutoRun(false);
            setSnap(createReconnectSnapshot(`arena-${Date.now().toString(36)}`, 0));
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          بازنشانی شبیه‌ساز
        </button>
      </div>

      {/* Audit log */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border)] text-xs font-semibold text-[var(--text-secondary)]">
          گزارش رویدادهای سرور (به ترتیب معکوس زمانی)
        </div>
        <div className="divide-y divide-[var(--border)] max-h-60 overflow-y-auto">
          {snap.logs.map((log) => (
            <div key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-4 text-xs">
              <div className="space-y-0.5">
                <div className="font-medium">{log.detailFa}</div>
                <div className="font-mono-ltr text-[11px] text-[var(--text-secondary)] text-right">
                  {log.event} → {log.stateAfter}
                </div>
              </div>
              <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
                {(log.atMs / 1000).toFixed(1)}s
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
