import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Move,
  RotateCcw,
  Trophy,
  ZoomIn,
  ZoomOut,
  ArrowRight,
  Cpu,
  Users,
} from 'lucide-react';
import { AvatarGlyph } from '../game/avatars';
import type { MatchState } from '../game/types';
import { MarkGlyph } from './MarkGlyph';

interface GameBoardViewProps {
  match: MatchState;
  isAiThinking: boolean;
  onCellClick: (cellIndex: number) => void;
  onRematch: () => void;
  onOpenResult: () => void;
  onExitToSetup: () => void;
}

const DEFAULT_CELL_PX: Record<number, number> = {
  3: 98,
  6: 62,
  9: 52,
  12: 46,
};

export const GameBoardView: React.FC<GameBoardViewProps> = ({
  match,
  isAiThinking,
  onCellClick,
  onRematch,
  onOpenResult,
  onExitToSetup,
}) => {
  const isLarge = match.size >= 6;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  // Reset viewport cleanly whenever match ID or board size changes
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [match.matchId, match.size]);

  const cellSize = DEFAULT_CELL_PX[match.size] ?? 48;
  const gap = match.size === 3 ? 10 : match.size === 6 ? 6 : 4;
  const boardPixelSize = match.size * cellSize + (match.size - 1) * gap;

  const winSet = useMemo(() => new Set(match.winningLine), [match.winningLine]);

  // Compute exact SVG winning-line strike vector in pixel coordinates
  const winLineCoords = useMemo(() => {
    if (match.winningLine.length < 2) return null;
    const firstIdx = match.winningLine[0];
    const lastIdx = match.winningLine[match.winningLine.length - 1];
    const r1 = Math.floor(firstIdx / match.size);
    const c1 = firstIdx % match.size;
    const r2 = Math.floor(lastIdx / match.size);
    const c2 = lastIdx % match.size;
    const half = cellSize / 2;
    return {
      x1: c1 * (cellSize + gap) + half,
      y1: r1 * (cellSize + gap) + half,
      x2: c2 * (cellSize + gap) + half,
      y2: r2 * (cellSize + gap) + half,
    };
  }, [match.winningLine, match.size, cellSize, gap]);

  const activePlayer = match.players[match.currentPlayerSlot];
  const winnerPlayer =
    match.winnerSlot !== null ? match.players[match.winnerSlot] : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLarge && zoom <= 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds.active || ds.pointerId !== e.pointerId) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (!ds.moved && Math.hypot(dx, dy) > 6) {
      ds.moved = true;
      setIsDragging(true);
    }
    if (ds.moved) {
      const limit = Math.max(240, boardPixelSize * zoom * 0.55);
      setPan({
        x: Math.max(-limit, Math.min(limit, ds.originX + dx)),
        y: Math.max(-limit, Math.min(limit, ds.originY + dy)),
      });
    }
  };

  const handlePointerUp = () => {
    const ds = dragStateRef.current;
    ds.active = false;
    setIsDragging(false);
    // Keep moved flag true for one microtask so synthetic click can ignore drag release
    if (ds.moved) {
      window.setTimeout(() => {
        dragStateRef.current.moved = false;
      }, 40);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isLarge) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => Math.max(0.55, Math.min(2.1, +(z + step).toFixed(2))));
  };

  const safeZoomOut = () => setZoom((z) => Math.max(0.55, +(z - 0.18).toFixed(2)));
  const safeZoomIn = () => setZoom((z) => Math.min(2.1, +(z + 0.18).toFixed(2)));
  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleCellTap = (idx: number) => {
    if (dragStateRef.current.moved) return;
    onCellClick(idx);
  };

  return (
    <div className="flex flex-col gap-4 w-full max-w-5xl mx-auto animate-panel">
      {/* Compact top control & metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={onExitToSetup}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت به تنظیمات
        </button>

        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
          <span className="font-semibold text-[var(--text)]">
            {match.size}×{match.size}
          </span>
          <span aria-hidden="true">·</span>
          <span>{match.winLength} در یک ردیف</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            {match.mode === 'vs-ai' ? (
              <>
                <Cpu className="w-3.5 h-3.5" />
                {match.difficulty === 'hard'
                  ? 'سخت'
                  : match.difficulty === 'medium'
                  ? 'متوسط'
                  : 'آسان'}
              </>
            ) : (
              <>
                <Users className="w-3.5 h-3.5" />
                دو‌نفره آفلاین
              </>
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span>حرکت {match.moveHistory.length}</span>
        </div>

        <button
          type="button"
          onClick={onRematch}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          بازی تازه
        </button>
      </div>

      {/* Player turn header (avatars live strictly OUTSIDE board cells) */}
      <div className="grid grid-cols-2 gap-3">
        {match.players.map((p) => {
          const isTurn = match.status === 'playing' && match.currentPlayerSlot === p.slot;
          const isWinner = match.status === 'win' && match.winnerSlot === p.slot;
          return (
            <div
              key={p.slot}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors ${
                isWinner
                  ? 'border-[var(--accent)] bg-[var(--cell-win)]'
                  : isTurn
                  ? 'border-[var(--accent)] bg-[var(--surface-elevated)]'
                  : 'border-[var(--border)] bg-[var(--surface)] opacity-85'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <AvatarGlyph avatarId={p.avatarId} size={38} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{p.name}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {isWinner
                      ? 'برنده مسابقه'
                      : isTurn
                      ? p.isAI && isAiThinking
                        ? 'در حال بررسی حرکت...'
                        : 'نوبت فعلی'
                      : match.startingPlayerSlot === p.slot
                      ? 'شروع‌کننده تصادفی'
                      : 'در انتظار نوبت'}
                  </div>
                </div>
              </div>
              <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-[var(--board-bg)] border border-[var(--border)] p-1.5">
                <MarkGlyph mark={p.mark} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Unboxed line health indicator (crucial for 6×6, 9×9, 12×12 clarity) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] px-1 tabular-nums">
        <div className="flex items-center gap-3">
          <span>
            خطوط باز <strong style={{ color: 'var(--mark-x)' }}>X</strong>: {match.openLinesX} از {match.totalLines}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            خطوط باز <strong style={{ color: 'var(--mark-o)' }}>O</strong>: {match.openLinesO} از {match.totalLines}
          </span>
        </div>
        <span>بدون تایمر اجباری نوبت</span>
      </div>

      {/* Status banner when game finishes */}
      {match.status !== 'playing' && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--accent)] bg-[var(--cell-win)]">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-strong)' }} />
            <span>
              {match.status === 'win' && winnerPlayer
                ? `پایان بازی: ${winnerPlayer.name} (${winnerPlayer.mark}) با تکمیل ${match.winLength} خانه هم‌ردیف برنده شد.`
                : match.drawReason === 'no-open-lines'
                ? 'تساوی ریاضی: تمام خطوط برد ممکن توسط دو طرف مسدود شده‌اند.'
                : 'تساوی: تمام خانه‌های صفحه پر شدند.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenResult}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--accent)] bg-[var(--surface-elevated)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              خلاصه نتیجه
            </button>
            <button
              type="button"
              onClick={onRematch}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              مسابقه مجدد
            </button>
          </div>
        </div>
      )}

      {/* Board Viewport with pan & zoom for 6×6, 9×9, 12×12 */}
      <div
        className={`relative w-full rounded-2xl border border-[var(--border)] bg-[var(--board-bg)] overflow-hidden select-none ${
          isLarge ? 'h-[480px] sm:h-[560px] touch-none' : 'min-h-[360px] sm:min-h-[420px]'
        } flex items-center justify-center ${isDragging ? 'cursor-grabbing' : isLarge ? 'cursor-grab' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        dir="ltr"
      >
        <div
          className="relative"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
            width: `${boardPixelSize}px`,
            height: `${boardPixelSize}px`,
          }}
        >
          <div
            className="grid w-full h-full"
            style={{
              gridTemplateColumns: `repeat(${match.size}, ${cellSize}px)`,
              gridTemplateRows: `repeat(${match.size}, ${cellSize}px)`,
              gap: `${gap}px`,
            }}
          >
            {match.board.map((val, idx) => {
              const isLast = match.lastMoveIndex === idx;
              const isWin = winSet.has(idx);
              const disabled =
                match.status !== 'playing' || val !== null || isAiThinking;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCellTap(idx)}
                  disabled={disabled && val === null && match.status === 'playing' && isAiThinking}
                  aria-label={`خانه ${Math.floor(idx / match.size) + 1}، ستون ${(idx % match.size) + 1}`}
                  className={`relative flex items-center justify-center rounded-lg border transition-colors ${
                    isWin
                      ? 'border-[var(--accent)] bg-[var(--cell-win)] animate-win'
                      : isLast
                      ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                      : 'border-[var(--border)] bg-[var(--cell-bg)] hover:bg-[var(--cell-hover)]'
                  } ${
                    match.status === 'playing' && val === null && !isAiThinking
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }`}
                  style={{
                    width: `${cellSize}px`,
                    height: `${cellSize}px`,
                    padding: match.size === 3 ? '16px' : match.size === 6 ? '11px' : '9px',
                  }}
                >
                  {val && <MarkGlyph mark={val} animate={isLast} />}
                  {isLast && !isWin && (
                    <span
                      className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-strong)' }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Crisp 2D winning-line geometric overlay */}
          {winLineCoords && (
            <svg
              width={boardPixelSize}
              height={boardPixelSize}
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <line
                x1={winLineCoords.x1}
                y1={winLineCoords.y1}
                x2={winLineCoords.x2}
                y2={winLineCoords.y2}
                stroke="var(--accent-strong)"
                strokeWidth={match.size === 3 ? 6 : 4}
                strokeLinecap="round"
                opacity="0.85"
              />
            </svg>
          )}
        </div>

        {/* Pan/Zoom floating toolbar strictly for large boards */}
        {isLarge && (
          <div
            className="absolute bottom-3 left-3 flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/95 backdrop-blur-sm"
            dir="rtl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={safeZoomOut}
              className="p-2 rounded-lg hover:bg-[var(--cell-hover)] transition-colors cursor-pointer"
              title="کوچک‌نمایی"
              aria-label="کوچک‌نمایی"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-1.5 text-xs font-medium tabular-nums min-w-[44px] text-center">
              {Math.round(zoom * 100)}٪
            </span>
            <button
              type="button"
              onClick={safeZoomIn}
              className="p-2 rounded-lg hover:bg-[var(--cell-hover)] transition-colors cursor-pointer"
              title="بزرگ‌نمایی"
              aria-label="بزرگ‌نمایی"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="p-2 rounded-lg hover:bg-[var(--cell-hover)] transition-colors cursor-pointer"
              title="بازنشانی نما"
              aria-label="بازنشانی نما"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {isLarge && (
          <div
            className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[var(--text-secondary)] rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]/90 pointer-events-none"
            dir="rtl"
          >
            <Move className="w-3 h-3" />
            برای جابه‌جایی بکشید · اسکرول برای بزرگ‌نمایی
          </div>
        )}
      </div>

      {/* Subtle footer helper */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span>
          {match.status === 'playing'
            ? `نوبت ${activePlayer.name} (${activePlayer.mark}) — پس از اتمام بازی، صفحه به‌صورت خودکار قفل می‌شود.`
            : 'صفحه قفل است؛ برای شروع دوباره از دکمه «مسابقه مجدد» استفاده کنید.'}
        </span>
        <span>حالت آفلاین روی رده‌بندی آنلاین تأثیری ندارد.</span>
      </div>
    </div>
  );
};
