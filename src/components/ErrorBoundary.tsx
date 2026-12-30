import {Component, type ErrorInfo, type ReactNode} from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false};
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Unhandled application error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-screen flex-col items-center justify-center bg-[#0A0B0E] px-6 text-center text-[#F2F0EB]"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111318] p-8 shadow-2xl">
            <AlertTriangle className="mx-auto h-10 w-10 text-[#E5A00D]" strokeWidth={1.7} />
            <h1 className="mt-4 font-display text-xl font-bold text-white">
              حدث خطأ غير متوقع
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A6B3]">
              تعذر عرض الصفحة الحالية بشكل صحيح. يمكنك إعادة تحميل التطبيق للمتابعة دون فقدان
              قوائمك المحفوظة.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#E5A00D] px-6 py-2.5 text-sm font-bold text-[#0A0B0E] transition-colors hover:bg-[#F2B226] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة تحميل التطبيق</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
