import React from 'react';
import { Server, ShieldAlert } from 'lucide-react';

interface OnlineScreenCardProps {
  titleFa: string;
  subtitleFa: string;
  contractItems: string[];
  primaryLabel?: string;
  onPrimary?: () => void;
  children?: React.ReactNode;
}

/**
 * Honest server-boundary container for auth/multiplayer screens.
 * Never disguises simulated login, fake SMS OTP, or mock matchmaking as real backend calls.
 */
export const OnlineScreenCard: React.FC<OnlineScreenCardProps> = ({
  titleFa,
  subtitleFa,
  contractItems,
  primaryLabel,
  onPrimary,
  children,
}) => {
  return (
    <div className="space-y-6 max-w-2xl animate-panel">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold">{titleFa}</h2>
        <p className="text-sm text-[var(--text-secondary)] leading-6">{subtitleFa}</p>
      </div>

      <div className="rounded-2xl border border-[var(--accent)] bg-[var(--cell-last)] p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-strong)' }} />
        <div className="text-xs leading-6 space-y-1">
          <div className="font-bold">نیازمند پیکربندی سرور واقعی (Pending External Config)</div>
          <p>
            برای جلوگیری از شبیه‌سازی جعلی احراز هویت یا امتیاز آنلاین، این بخش پس از اتصال به Firebase Auth، Firestore، RTDB و Cloud Functions فعال می‌شود. تا آن زمان می‌توانید تمام حالت‌های آفلاین و هوش مصنوعی را بدون محدودیت تجربه کنید.
          </p>
        </div>
      </div>

      {children}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
          <Server className="w-4 h-4" />
          قرارداد فنی سرور برای این صفحه
        </div>
        <ul className="space-y-2 text-xs text-[var(--text-secondary)] leading-6 list-disc pr-5">
          {contractItems.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </div>

      {primaryLabel && onPrimary && (
        <div>
          <button
            type="button"
            onClick={onPrimary}
            className="px-5 py-2.5 text-sm font-semibold rounded-xl cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {primaryLabel}
          </button>
        </div>
      )}
    </div>
  );
};
