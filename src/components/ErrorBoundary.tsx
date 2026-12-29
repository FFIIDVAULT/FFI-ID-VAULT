import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'कोई तकनीकी समस्या आई है।',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0D10] text-[#F1F3F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#13161B] border border-white/10 rounded-xl p-8 text-center">
            <h2 className="font-display text-2xl font-bold tracking-wide text-white mb-2">
              कुछ गड़बड़ हो गई
            </h2>
            <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
              वेबसाइट में अस्थायी समस्या आई है। कृपया पेज दोबारा लोड करें।
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              दोबारा लोड करें
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
