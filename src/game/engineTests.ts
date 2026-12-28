import {
  applyMove,
  checkWinner,
  computeAiMove,
  createMatch,
  getWinningLines,
  secureRandomBit,
} from './engine';
import {
  advanceClock,
  attemptDuplicateResultWrite,
  createReconnectSnapshot,
  disconnectPlayer,
  GRACE_PERIOD_MS,
  reconnectPlayer,
} from './reconnectMachine';
import type { BoardSize, CellValue } from './types';

export interface EngineTestCaseResult {
  id: string;
  category: 'engine' | 'ai' | 'reconnect';
  titleFa: string;
  passed: boolean;
  durationMs: number;
  detailFa: string;
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function runOne(
  id: string,
  category: EngineTestCaseResult['category'],
  titleFa: string,
  fn: () => string
): EngineTestCaseResult {
  const t0 = now();
  try {
    const detailFa = fn();
    return { id, category, titleFa, passed: true, durationMs: +(now() - t0).toFixed(2), detailFa };
  } catch (err) {
    return {
      id,
      category,
      titleFa,
      passed: false,
      durationMs: +(now() - t0).toFixed(2),
      detailFa: err instanceof Error ? err.message : String(err),
    };
  }
}

function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export function runAllEngineTests(): EngineTestCaseResult[] {
  const results: EngineTestCaseResult[] = [];

  results.push(
    runOne('line-count', 'engine', 'تعداد دقیق خطوط برد (2N+2) در همه حالت‌ها', () => {
      const sizes: BoardSize[] = [3, 6, 9, 12];
      for (const s of sizes) {
        const lines = getWinningLines(s);
        assert(lines.length === 2 * s + 2, `برای ${s}×${s} انتظار ${2 * s + 2} خط بود، دریافت: ${lines.length}`);
        assert(lines.every((l) => l.cells.length === s), `همه خطوط ${s}×${s} باید دقیقاً طول ${s} داشته باشند.`);
      }
      return 'تأیید شد: ۳×۳ (۸ خط)، ۶×۶ (۱۴ خط)، ۹×۹ (۲۰ خط)، ۱۲×۱۲ (۲۶ خط).';
    })
  );

  results.push(
    runOne('3x3-all-dirs', 'engine', 'تشخیص برد افقی، عمودی، قطر اصلی و فرعی در ۳×۳', () => {
      const cases = [
        [0, 1, 2],
        [1, 4, 7],
        [0, 4, 8],
        [2, 4, 6],
      ];
      for (const line of cases) {
        const b: CellValue[] = new Array(9).fill(null);
        for (const idx of line) b[idx] = 'X';
        const res = checkWinner(b, 3, line[2]);
        assert(res.winner === 'X' && res.winningLine.length === 3, `تشخیص برد در ${line.join(',')} شکست خورد.`);
      }
      return 'هر ۴ جهت برد در ۳×۳ بدون خطا تشخیص داده شد.';
    })
  );

  results.push(
    runOne('strict-n-in-a-row', 'engine', 'جلوگیری از برد کاذب با N-1 مهره در ۶×۶، ۹×۹ و ۱۲×۱۲', () => {
      const sizes: BoardSize[] = [6, 9, 12];
      for (const s of sizes) {
        const b: CellValue[] = new Array(s * s).fill(null);
        for (let i = 0; i < s - 1; i++) b[i] = 'O';
        const noWin = checkWinner(b, s, s - 2);
        assert(noWin.winner === null, `نباید با ${s - 1} مهره در ${s}×${s} برد اعلام شود.`);
        b[s - 1] = 'O';
        const yesWin = checkWinner(b, s, s - 1);
        assert(yesWin.winner === 'O' && yesWin.winningLine.length === s, `با ${s} مهره در ${s}×${s} باید برد اعلام شود.`);
      }
      return 'قانون سخت‌گیرانه N در یک ردیف برای ۶، ۹ و ۱۲ تأیید شد.';
    })
  );

  results.push(
    runOne('no-row-wrap', 'engine', 'عدم خطای سرریز سطر در آرایه یک‌بعدی (Anti-Wrap)', () => {
      const b: CellValue[] = new Array(9).fill(null);
      b[2] = 'X';
      b[3] = 'X';
      b[4] = 'X';
      const res = checkWinner(b, 3, 4);
      assert(res.winner === null, 'ترکیب خانه‌های [2,3,4] نباید برد تلقی شود.');
      return 'خانه [2,3,4] به‌درستی رد شد؛ سرریز سطر وجود ندارد.';
    })
  );

  results.push(
    runOne('move-locks', 'engine', 'قفل‌شدن صفحه پس از پایان، خانه تکراری و نوبت اشتباه', () => {
      let st = createMatch({ size: 3, mode: 'local-2p', forceStartingSlot: 0, forcePlayer0Mark: 'X' });
      const wrongTurn = applyMove(st, 0, 1);
      assert(!wrongTurn.ok && wrongTurn.error === 'WRONG_TURN', 'نوبت اشتباه رد نشد.');

      const outBounds = applyMove(st, 99, 0);
      assert(!outBounds.ok && outBounds.error === 'OUT_OF_BOUNDS', 'خانه خارج از محدوده رد نشد.');

      const m1 = applyMove(st, 0, 0); assert(m1.ok, 'حرکت ۱'); st = m1.state;
      const dup = applyMove(st, 0, 1);
      assert(!dup.ok && dup.error === 'CELL_OCCUPIED', 'خانه پر رد نشد.');

      const m2 = applyMove(st, 3, 1); assert(m2.ok, 'حرکت ۲'); st = m2.state;
      const m3 = applyMove(st, 1, 0); assert(m3.ok, 'حرکت ۳'); st = m3.state;
      const m4 = applyMove(st, 4, 1); assert(m4.ok, 'حرکت ۴'); st = m4.state;
      const m5 = applyMove(st, 2, 0); assert(m5.ok, 'حرکت ۵ (برد)'); st = m5.state;
      assert(st.status === 'win', 'بازی باید با برد تمام شود.');

      const afterWin = applyMove(st, 8, 1);
      assert(!afterWin.ok && afterWin.error === 'MATCH_LOCKED', 'پس از برد نباید حرکت جدید پذیرفته شود.');
      return 'تمامی گاردهای امنیتی حرکت (قفل پس از پایان، تکراری، نوبت، محدوده) پاس شدند.';
    })
  );

  results.push(
    runOne('early-draw-dead-board', 'engine', 'تشخیص تساوی زودهنگام ریاضی در ۱۲×۱۲ (نبود خط باز)', () => {
      let st = createMatch({
        size: 12,
        mode: 'local-2p',
        earlyDrawEnabled: true,
        forceStartingSlot: 0,
        forcePlayer0Mark: 'X',
      });
      // Place X on diagonal-ish safe cells to block all lines? Even simpler:
      const slot0Moves: number[] = [];
      const slot1Moves: number[] = [];
      for (let r = 0; r < 12; r++) {
        if (r % 2 === 0) {
          slot0Moves.push(r * 12 + 0); // X
          slot1Moves.push(r * 12 + 1); // O
        } else {
          slot1Moves.push(r * 12 + 0); // O
          slot0Moves.push(r * 12 + 1); // X
        }
      }
      for (let c = 2; c < 12; c++) {
        slot0Moves.push(0 * 12 + c); // X -> row 0 (already has O), col c, anti-diag (0,11)
        slot1Moves.push(1 * 12 + c); // O -> row 1 (already has X), col c
      }
      // Kill main diagonal: (0,0) is X, so add (2,2)=O and dummy (3,3)=X
      slot1Moves.push(2 * 12 + 2);
      slot0Moves.push(3 * 12 + 3);
      let i0 = 0;
      let i1 = 0;
      while (st.status === 'playing' && (i0 < slot0Moves.length || i1 < slot1Moves.length)) {
        const actor = st.currentPlayerSlot;
        const move = actor === 0 ? slot0Moves[i0++] : slot1Moves[i1++];
        if (move === undefined) break;
        const res = applyMove(st, move, actor);
        assert(res.ok, `خطا در اعمال حرکت ${move} تست تساوی.`);
        st = res.state;
      }
      assert(st.status === 'draw' && st.drawReason === 'no-open-lines', `انتظار تساوی زودهنگام بود، وضعیت: ${st.status}`);
      return `تساوی ریاضی در حرکت ${st.moveHistory.length} از ۱۴۴ بدون اتلاف وقت تشخیص داده شد.`;
    })
  );

  results.push(
    runOne('random-assignment', 'engine', 'تصادفی‌سازی مستقل شروع‌کننده و تخصیص X/O', () => {
      let p0X = 0;
      let p0Start = 0;
      const samples = 400;
      for (let i = 0; i < samples; i++) {
        const m = createMatch({ size: 3, mode: 'local-2p' });
        if (m.players[0].mark === 'X') p0X++;
        if (m.startingPlayerSlot === 0) p0Start++;
        assert(m.players[0].mark !== m.players[1].mark, 'هر دو بازیکن نباید یک نماد داشته باشند.');
      }
      const xRatio = p0X / samples;
      const sRatio = p0Start / samples;
      assert(xRatio > 0.3 && xRatio < 0.7, `توزیع X/O مشکوک است: ${xRatio}`);
      assert(sRatio > 0.3 && sRatio < 0.7, `توزیع شروع‌کننده مشکوک است: ${sRatio}`);
      return `در ${samples} بازی: نماد X برای بازیکن ۱ = ${Math.round(xRatio * 100)}٪، شروع‌کننده = ${Math.round(sRatio * 100)}٪.`;
    })
  );

  results.push(
    runOne('ai-3x3-minimax', 'ai', 'هوش مصنوعی سخت ۳×۳ (Minimax): برد فوری و دفاع اجباری', () => {
      // Must take immediate win
      let st = createMatch({ size: 3, mode: 'vs-ai', difficulty: 'hard', forceStartingSlot: 1, forcePlayer0Mark: 'X' });
      // AI is O at slot 1
      st.board = ['X', 'X', null, 'O', 'O', null, null, null, null];
      const winMove = computeAiMove(st, 'hard');
      assert(winMove === 5, `هوش مصنوعی باید با خانه 5 فوراً ببرد، انتخاب: ${winMove}`);

      // Must block immediate opponent win
      st.board = ['X', 'X', null, 'O', null, null, null, null, null];
      const blockMove = computeAiMove(st, 'hard');
      assert(blockMove === 2, `هوش مصنوعی باید خانه 2 را مسدود کند، انتخاب: ${blockMove}`);
      return 'برد فوری (خانه ۵) و دفاع فوری (خانه ۲) هر دو توسط مینیمکس دقیق انتخاب شدند.';
    })
  );

  results.push(
    runOne('ai-12x12-speed', 'ai', 'هوش مصنوعی ۱۲×۱۲: دفاع فوری و سرعت پردازش زیر ۱۰۰ms', () => {
      const st = createMatch({ size: 12, mode: 'vs-ai', difficulty: 'hard', forceStartingSlot: 1, forcePlayer0Mark: 'X' });
      for (let c = 0; c < 11; c++) st.board[c] = 'X';
      const t0 = now();
      const block = computeAiMove(st, 'hard');
      const dt = now() - t0;
      assert(block === 11, `در ۱۲×۱۲ باید خانه 11 برای مسدودسازی انتخاب شود، دریافت: ${block}`);
      assert(dt < 100, `زمان تصمیم‌گیری زیاد است: ${dt.toFixed(1)}ms`);

      const emptySt = createMatch({ size: 12, mode: 'vs-ai', difficulty: 'hard', forceStartingSlot: 1 });
      const t1 = now();
      const move = computeAiMove(emptySt, 'hard');
      const dt2 = now() - t1;
      assert(move >= 0 && move < 144, 'حرکت نامعتبر در ۱۲×۱۲.');
      assert(dt2 < 100, `زمان تصمیم‌گیری صفحه خالی ۱۲×۱۲ زیاد است: ${dt2.toFixed(1)}ms`);
      return `دفاع در ${dt.toFixed(1)}ms و حرکت هیوریستیک ۲ لایه در ${dt2.toFixed(1)}ms انجام شد.`;
    })
  );

  results.push(
    runOne('reconnect-single', 'reconnect', 'قطع اتصال تکی: بازگشت در ۱۴s (ادامه) و پایان ۱۵s (باخت فنی)', () => {
      let s = createReconnectSnapshot('t-single', 0);
      s = disconnectPlayer(s, 0);
      s = advanceClock(s, GRACE_PERIOD_MS - 1000);
      assert(s.state === 'P1_DISCONNECTED', 'در ۱۴ ثانیه نباید بازی تمام شود.');
      s = reconnectPlayer(s, 0);
      assert(s.state === 'ACTIVE', 'با بازگشت در ۱۴ ثانیه بازی باید ادامه یابد.');

      s = disconnectPlayer(s, 1);
      s = advanceClock(s, GRACE_PERIOD_MS);
      assert(s.state === 'COMPLETED_FORFEIT' && s.winnerSlot === 0, 'پس از ۱۵ ثانیه بازیکن ۱ باید برنده شود.');
      const beforeDup = s.duplicateWriteBlockedCount;
      s = attemptDuplicateResultWrite(s);
      assert(s.duplicateWriteBlockedCount === beforeDup + 1, 'ثبت تکراری نتیجه مسدود نشد.');
      return 'بازگشت به‌موقع، باخت فنی دقیقاً در ۱۵ ثانیه و گارد یکتایی (Idempotency) تأیید شد.';
    })
  );

  results.push(
    runOne('reconnect-simultaneous', 'reconnect', 'قطع هم‌زمان: بازگشت دو نفر / هیچ‌کدام (باطل) / یک نفر (برد)', () => {
      // Case A: Both return
      let a = createReconnectSnapshot('t-both-ok', 0);
      a = disconnectPlayer(a, 0);
      a = advanceClock(a, 3000);
      a = disconnectPlayer(a, 1);
      a = advanceClock(a, 5000);
      a = reconnectPlayer(a, 0);
      a = reconnectPlayer(a, 1);
      assert(a.state === 'ACTIVE', 'بازگشت هر دو باید بازی را فعال کند.');

      // Case B: Neither returns -> VOIDED_NO_RATING
      let b = createReconnectSnapshot('t-both-fail', 0);
      b = disconnectPlayer(b, 0);
      b = advanceClock(b, 2000);
      b = disconnectPlayer(b, 1);
      b = advanceClock(b, GRACE_PERIOD_MS);
      assert(b.state === 'VOIDED_NO_RATING' && !b.ratingChanged && b.winnerSlot === null, 'قطع دوطرفه باید باطل و بدون تغییر امتیاز باشد.');

      // Case C: One returns, other expires
      let c = createReconnectSnapshot('t-one-returns', 0);
      c = disconnectPlayer(c, 0);
      c = advanceClock(c, 2000);
      c = disconnectPlayer(c, 1);
      c = advanceClock(c, 5000);
      c = reconnectPlayer(c, 1);
      assert(c.state === 'P1_DISCONNECTED', 'پس از بازگشت بازیکن ۲، فقط بازیکن ۱ قطع است.');
      c = advanceClock(c, 8000);
      assert(c.state === 'COMPLETED_FORFEIT' && c.winnerSlot === 1, 'بازیکن ۲ پس از اتمام مهلت ۱۵s بازیکن ۱ باید برنده شود.');

      return 'هر ۳ سناریوی قطع هم‌زمان (ادامه، ابطال بدون امتیاز، برد نفر برگشته) پاس شدند.';
    })
  );

  // Sanity check crypto bit usage
  void secureRandomBit;

  return results;
}
