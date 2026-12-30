import {useState} from 'react';
import {CheckCircle2, Download, Share2, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({variant = 'compact'}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="flex items-center gap-3 rounded-xl border border-[#86EFAC]/25 bg-[#0A0B0E] p-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#86EFAC]" />
          <div>
            <p className="text-sm font-semibold text-[#F2F0EB]">التطبيق مثبّت ويعمل كبرنامج مستقل</p>
            <p className="mt-0.5 text-xs text-[#6E7482]">
              أنت تستخدم نسخة موجة المثبّتة حالياً بملء الشاشة.
            </p>
          </div>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  const modal = showGuide && (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تثبيت تطبيق موجة"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#111318] p-6 text-right shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="موجة"
              className="h-10 w-10 rounded-xl border border-white/[0.1]"
            />
            <div>
              <h3 className="font-display text-base font-bold text-[#F2F0EB]">
                تثبيت تطبيق موجة
              </h3>
              <p className="text-[11px] text-[#A1A6B3]">
                تشغيل سريع بملء الشاشة بدون شريط المتصفح
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="إغلاق"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A6B3] hover:bg-white/[0.08] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-white/[0.08] bg-[#0A0B0E] p-4 text-xs leading-relaxed text-[#D7DBE3]">
          {isIOS ? (
            <>
              <div className="flex items-start gap-2.5">
                <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A00D]" />
                <p>
                  1. اضغط على زر <strong className="text-white">مشاركة (Share)</strong> أسفل
                  متصفح Safari.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A00D]" />
                <p>
                  2. مرّر لأسفل واختر{' '}
                  <strong className="text-white">إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </p>
              </div>
            </>
          ) : (
            <>
              <p>
                <strong className="text-[#E5A00D]">على أندرويد / التلفاز الذكي (Chrome):</strong>{' '}
                اضغط على قائمة المتصفح (⋮) ثم اختر{' '}
                <strong className="text-white">تثبيت التطبيق (Install app)</strong> أو{' '}
                <strong className="text-white">إضافة إلى الشاشة الرئيسية</strong>.
              </p>
              <p>
                <strong className="text-[#E5A00D]">على الكمبيوتر (Chrome / Edge):</strong> اضغط
                على أيقونة التثبيت الموجودة داخل شريط العنوان أعلى المتصفح.
              </p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="mt-4 w-full rounded-xl bg-[#E5A00D] py-2.5 text-xs font-bold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
        >
          حسناً
        </button>
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5A00D]/25 bg-[#0A0B0E] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="موجة"
              className="h-11 w-11 shrink-0 rounded-xl border border-white/[0.1]"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F2F0EB]">تثبيت التطبيق على جهازك</p>
              <p className="mt-0.5 text-xs text-[#6E7482]">
                {isInstallable
                  ? 'جاهز للتثبيت المباشر كبرنامج مستقل للهاتف والكمبيوتر والتلفاز.'
                  : isIOS
                    ? 'ثبّت موجة على الشاشة الرئيسية لجهاز iPhone أو iPad.'
                    : 'يعمل كتطبيق مستقل بملء الشاشة مع دعم التصفح دون انقطاع.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClick}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#E5A00D] px-4 py-2.5 text-xs font-bold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{isInstallable ? 'تثبيت الآن' : 'طريقة التثبيت'}</span>
          </button>
        </div>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 rounded-xl border border-[#E5A00D]/40 bg-[#E5A00D]/12 px-4 py-2.5 text-xs font-semibold text-[#F2C35A] transition-colors hover:border-[#E5A00D]/70 hover:bg-[#E5A00D]/20 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 text-[#E5A00D]" />
        <span>{isInstallable ? 'تثبيت التطبيق' : 'تثبيت على iOS'}</span>
      </button>
      {modal}
    </>
  );
}
