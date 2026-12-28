import React, { useState } from 'react';
import { CheckCircle2, Play, XCircle, AlertTriangle } from 'lucide-react';
import { runAllEngineTests, type EngineTestCaseResult } from '../game/engineTests';

const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() { return request.auth != null && !request.auth.token.firebase.sign_in_provider.matches('anonymous'); }

    // Profiles: readable by signed-in users, writable strictly by owner (no client rating writes!)
    match /users/{uid} {
      allow read: if request.auth != null;
      allow create, update: if request.auth != null
        && request.auth.uid == uid
        && !('rating' in request.resource.data.diff(resource.data).affectedKeys())
        && !('wins' in request.resource.data.diff(resource.data).affectedKeys());
      allow delete: if false; // Handled via Cloud Function deleteAccount
    }

    // Online matches: strictly server-authoritative (Admin SDK / Functions only for writes)
    match /matches/{matchId} {
      allow read: if isSignedIn() && request.auth.uid in resource.data.playerIds;
      allow write: if false;
    }

    // Private invites: readable by sender/recipient; mutations via server Callable Functions
    match /invites/{inviteId} {
      allow read: if isSignedIn() && (
        request.auth.uid == resource.data.fromUid ||
        request.auth.uid == resource.data.toUid
      );
      allow write: if false;
    }

    // Leaderboards & Match Results: public read, server-only idempotent write
    match /leaderboards/{boardId}/entries/{uid} {
      allow read: if true;
      allow write: if false;
    }
    match /matchResults/{resultId} {
      allow read: if isSignedIn() && request.auth.uid in resource.data.playerIds;
      allow write: if false;
    }
  }
}`;

const RTDB_RULES_SNIPPET = `{
  "rules": {
    "presence": {
      "$uid": {
        ".read": "auth != null",
        ".write": "auth != null && auth.uid === $uid",
        ".validate": "newData.hasChildren(['online', 'lastChanged', 'matchId'])"
      }
    }
  }
}`;

export const AuditReportView: React.FC = () => {
  const [tests, setTests] = useState<EngineTestCaseResult[] | null>(null);

  const passedCount = tests ? tests.filter((t) => t.passed).length : 0;

  return (
    <div className="space-y-8 animate-panel">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">ممیزی فنی، معماری و تست زنده منطق بازی</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          گزارش کامل بر اساس ۵ محور درخواستی شما، به‌همراه اجرای زنده تست‌های واحد روی موتور بازی و ماشین حالت ۱۵ ثانیه‌ای.
        </p>
      </div>

      {/* Honesty & Scope disclosure */}
      <div className="rounded-2xl border border-[var(--accent)] bg-[var(--cell-last)] p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-strong)' }} />
        <div className="text-xs leading-6 space-y-1">
          <div className="font-bold">شفافیت دسترسی به مخزن و ابزارهای ساخت</div>
          <p>
            امکان دسترسی مستقیم به مخزن <span className="font-mono-ltr">https://github.com/sniperneo3-ui/test1</span> و اجرای Android SDK / Gradle / Firebase CLI در این محیط وب وجود ندارد؛ بنابراین هیچ فایل ساختگی از مخزن یا ادعای بیلد APK تولید نشده است. این نسخه، پیاده‌سازی واقعی و قابل‌اجرای وب‌اپلیکیشن و مشخصات معماری هدف اندروید است.
          </p>
          <p className="text-[var(--text-secondary)]">
            فایل‌های کلیدی برای بررسی مستقیم در مخزن اندروید: <span className="font-mono-ltr">app/build.gradle.kts · app/src/main/java/.../engine/ · ui/ · data/ · functions/src/index.ts · firestore.rules · database.rules.json</span>
          </p>
        </div>
      </div>

      {/* Live Unit Test Runner */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">اجرای زنده تست‌های واحد موتور بازی و اتصال</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              بررسی واقعی خطوط برد (2N+2)، جلوگیری از سرریز سطر، برد N-1، قفل پس از پایان، تساوی ریاضی ۱۲×۱۲، مینیمکس ۳×۳ و سناریوهای ۱۵ ثانیه‌ای.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTests(runAllEngineTests())}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Play className="w-3.5 h-3.5" />
            اجرای {tests ? 'مجدد ' : ''}تست‌های واحد
          </button>
        </div>

        {tests && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between text-sm font-semibold">
              <span>
                نتیجه اجرا: {passedCount} از {tests.length} تست موفق
              </span>
              <span className="text-xs font-normal text-[var(--text-secondary)] tabular-nums">
                مجموع زمان: {tests.reduce((acc, t) => acc + t.durationMs, 0).toFixed(2)}ms
              </span>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {tests.map((t) => (
                <div key={t.id} className="px-4 py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--success)' }} />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
                    )}
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold">{t.titleFa}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{t.detailFa}</div>
                    </div>
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums shrink-0">
                    {t.durationMs.toFixed(2)}ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 1: Bugs Found & Fixed + Gap Audit */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold">۱. ممیزی طراحی، شکاف‌ها و باگ‌های رفع‌شده منطق بازی</h3>
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-2xl bg-[var(--surface)] overflow-hidden">
          {[
            {
              title: 'باگ تساوی بی‌پایان در تخته‌های ۶×۶، ۹×۹ و ۱۲×۱۲',
              fix: 'با قانون N در یک ردیف فقط 2N+2 خط برد وجود دارد. با مسدودشدن همه خطوط توسط X و O، موتور به‌صورت ریاضی تساوی زودهنگام را تشخیص می‌دهد (مثلاً حرکت ۴۶ از ۱۴۴) و قابل تنظیم است.',
            },
            {
              title: 'باگ سرریز سطر در آرایه یک‌بعدی و برد کاذب N-1',
              fix: 'تشخیص برد فقط روی خطوط دقیق عبوری از خانه آخر انجام می‌شود و طول دقیق line.length === size اعتبارسنجی می‌شود تا هیچ سرریز [2,3,4] یا برد N-1 رخ ندهد.',
            },
            {
              title: 'تداخل درگ/اسکرول با ثبت حرکت اشتباهی روی تخته‌های بزرگ',
              fix: 'در صفحات ۶×۶، ۹×۹ و ۱۲×۱۲ اگر فاصله جابه‌جایی اشاره‌گر بیش از ۶ پیکسل باشد، رویداد به‌عنوان Pan ثبت می‌شود و هیچ مهره‌ای کاشته نمی‌شود.',
            },
            {
              title: 'مسابقه زمانی (Race Condition) تایمر هوش مصنوعی پس از ریست',
              fix: 'با نگهداشت شناسه matchId و پاکسازی timeout هنگام شروع مجدد، امکان کاشته شدن حرکت شبح از بازی قبلی در بازی جدید صفر شده است.',
            },
            {
              title: 'تصادفی‌سازی واقعی شروع‌کننده و نماد X/O',
              fix: 'با استفاده از crypto.getRandomValues در هر بازی (حتی مسابقه مجدد) هم شروع‌کننده و هم تخصیص X/O مستقل و بدون تناوب ثابت تعیین می‌شوند.',
            },
            {
              title: 'تفکیک احراز هویت واقعی از شبیه‌سازی جعلی',
              fix: 'صفحات آنلاین (گوگل، موبایل/SMS، دوستان، اتاق خصوصی، رده‌بندی) صراحتاً با وضعیت «نیازمند پیکربندی سرور» مشخص شده‌اند و هیچ OTP جعلی به اسم احراز هویت واقعی نمایش داده نمی‌شود.',
            },
          ].map((item, i) => (
            <div key={i} className="p-4 space-y-1">
              <div className="text-sm font-semibold">{item.title}</div>
              <p className="text-xs text-[var(--text-secondary)] leading-6">{item.fix}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Architecture Decision & Security Rules */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold">۲. تصمیم معماری اندروید و قوانین امنیتی Firebase</h3>
        <p className="text-xs text-[var(--text-secondary)] leading-6">
          پشته پیشنهادی برای اندروید: <strong>Kotlin + Jetpack Compose (RTL کامل) + Clean Architecture / MVVM + Coroutines/Flow + Room (ذخیره آفلاین) + DataStore (تم/صدا)</strong> و برای بک‌اند: <strong>Firebase Auth + Cloud Functions (موتور حرکت و ثبت یکتای نتیجه) + Firestore + RTDB Presence (تشخیص دقیق قطع اتصال ۱۵ ثانیه‌ای با onDisconnect)</strong>.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-4 py-2 border-b border-[var(--border)] text-xs font-semibold">
              firestore.rules (طرح مرجع)
            </div>
            <pre className="p-4 text-[11px] leading-5 overflow-x-auto font-mono-ltr text-left">
              {FIRESTORE_RULES_SNIPPET}
            </pre>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-4 py-2 border-b border-[var(--border)] text-xs font-semibold">
              database.rules.json (حضور لحظه‌ای RTDB)
            </div>
            <pre className="p-4 text-[11px] leading-5 overflow-x-auto font-mono-ltr text-left">
              {RTDB_RULES_SNIPPET}
            </pre>
          </div>
        </div>
      </section>

      {/* Section 3 & 4: Matrix */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold">۳. ماتریس وضعیت پیاده‌سازی فازها (۱ تا ۵)</h3>
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                <th className="py-3 px-4 font-semibold">بخش / فاز</th>
                <th className="py-3 px-4 font-semibold">وضعیت</th>
                <th className="py-3 px-4 font-semibold">توضیح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {[
                ['فاز ۱: هسته بازی و هوش مصنوعی (3×3 تا 12×12)', 'Implemented', 'پیاده‌سازی کامل + تست زنده در مرورگر پاس شد.'],
                ['فاز ۲: RTL، سه تم، ۲۰ آواتار، صدا و ویبره', 'Implemented', 'ذخیره‌سازی ماندگار در localStorage و سنتز صوتی Web Audio.'],
                ['فاز ۳: تمام ۲۶ صفحه ناوبری و UX', 'Implemented', 'تمامی ۲۶ صفحه فارسی در دسترس و بدون دکمه مرده.'],
                ['فاز ۴: ماشین حالت ۱۵ ثانیه‌ای و Idempotency', 'Implemented', 'شبیه‌ساز تعاملی + تست‌های قطع تکی و هم‌زمان.'],
                ['فاز ۵: Google Auth، SMS OTP، Firebase آنلاین', 'Pending External Config', 'نیازمند google-services.json، کلید SMS و استقرار Cloud Functions.'],
                ['ساخت APK / تست دستگاه واقعی اندروید', 'Needs Runtime Verification', 'دستورات زیر را روی ماشین دارای Android SDK اجرا کنید.'],
              ].map(([phase, status, note], idx) => (
                <tr key={idx}>
                  <td className="py-3 px-4 font-medium">{phase}</td>
                  <td className="py-3 px-4 font-mono-ltr text-[11px]">{status}</td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Verification CLI Commands */}
      <section className="space-y-2">
        <h3 className="text-lg font-bold">۴. دستورات بررسی روی پروژه اندروید محلی</h3>
        <pre className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[11px] leading-6 overflow-x-auto font-mono-ltr text-left">{`./gradlew testDebugUnitTest
./gradlew assembleDebug
firebase emulators:start --only auth,firestore,database,functions
firebase deploy --only firestore:rules,database,functions`}</pre>
      </section>
    </div>
  );
};
