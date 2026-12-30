import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 rounded-xl border border-[#E5A00D]/50 bg-[#14171F]/95 px-4 py-2.5 text-xs font-semibold text-[#F2C35A] shadow-2xl backdrop-blur-md"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[#E5A00D]" />
      <span>لا يوجد اتصال بالإنترنت — يتم عرض البيانات المحفوظة</span>
    </div>
  );
}
