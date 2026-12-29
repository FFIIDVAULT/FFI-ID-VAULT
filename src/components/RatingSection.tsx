import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import type { RatingSummary } from '../lib/marketplaceService';

interface RatingSectionProps {
  summary: RatingSummary;
  loading: boolean;
  canRate: boolean;
  onRate: (stars: number) => Promise<void>;
  onRequireAuth?: () => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

export function RatingSection({
  summary,
  loading,
  canRate,
  onRate,
  onRequireAuth,
}: RatingSectionProps) {
  const [selected, setSelected] = useState<number>(summary.myStars ?? 0);
  const [hovered, setHovered] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setSelected(summary.myStars ?? 0);
  }, [summary.myStars]);

  const activeStar = hovered || selected;

  const handleSubmit = async () => {
    if (!canRate) {
      onRequireAuth?.();
      return;
    }
    if (selected < 1 || selected > 5) {
      setError('कृपया पहले 1 से 5 के बीच स्टार चुनें।');
      return;
    }
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      await onRate(selected);
      setFeedback(`आपकी ${selected} स्टार रेटिंग सेव हो गई। धन्यवाद!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'रेटिंग सेव नहीं हो सकी।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="ratings"
      className="rounded-2xl bg-[#111419] border border-white/10 p-6 sm:p-8 scroll-mt-24"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-10 items-center">
        {/* Left: Average score & clean distribution bars */}
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium text-amber-400">
              समुदाय रेटिंग
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1 tracking-wide">
              यूज़र्स की रेटिंग
            </h2>
          </div>

          <div className="flex items-center gap-6">
            <div className="shrink-0">
              <p className="font-mono text-5xl font-bold text-white tabular-nums leading-none">
                {loading && summary.count === 0 ? '—' : summary.count > 0 ? summary.average.toFixed(1) : '0.0'}
              </p>
              <div className="flex items-center gap-1 mt-2.5" aria-hidden="true">
                {STAR_VALUES.map((val) => {
                  const filled = summary.average >= val - 0.25;
                  return (
                    <Star
                      key={val}
                      className={`w-4 h-4 ${
                        filled ? 'text-amber-400 fill-amber-400' : 'text-zinc-600'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-zinc-400 mt-1.5 tabular-nums">
                {summary.count} रेटिंग
              </p>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = summary.counts[star] || 0;
                const pct = summary.count > 0 ? Math.round((count / summary.count) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-7 inline-flex items-center justify-end gap-0.5 text-zinc-300 font-mono tabular-nums shrink-0">
                      {star}
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-[#0B0D10] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-zinc-500 font-mono tabular-nums shrink-0">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Star-only interactive picker (ZERO description/text input) */}
        <div className="border-t lg:border-t-0 lg:border-l border-white/10 pt-6 lg:pt-0 lg:pl-10 space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              अपनी रेटिंग दें
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              केवल स्टार चुनकर रेट करें — कोई विवरण नहीं लिखना है।
            </p>
          </div>

          <div
            className="flex items-center gap-2 sm:gap-3"
            role="radiogroup"
            aria-label="1 से 5 स्टार रेटिंग"
            onMouseLeave={() => setHovered(0)}
          >
            {STAR_VALUES.map((val) => {
              const isActive = activeStar >= val;
              return (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={selected === val}
                  aria-label={`${val} स्टार`}
                  onMouseEnter={() => setHovered(val)}
                  onFocus={() => setHovered(val)}
                  onBlur={() => setHovered(0)}
                  onClick={() => {
                    setSelected(val);
                    setError('');
                    setFeedback('');
                  }}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center bg-[#0B0D10] border border-white/10 hover:border-amber-500/50 transition-colors cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
                      isActive
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-zinc-600 hover:text-zinc-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {summary.myStars !== null && (
            <p className="text-xs text-zinc-400">
              आपकी मौजूदा रेटिंग:{' '}
              <strong className="text-amber-300 font-mono">{summary.myStars} / 5</strong>
              <span aria-hidden="true" className="mx-1.5 text-zinc-600">·</span>
              चाहें तो बदल सकते हैं।
            </p>
          )}

          {error && (
            <p className="text-xs text-rose-300">{error}</p>
          )}
          {feedback && (
            <p className="text-xs text-emerald-300 font-medium">{feedback}</p>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting
              ? 'सेव हो रहा है…'
              : summary.myStars !== null
              ? 'रेटिंग अपडेट करें'
              : 'रेटिंग सेव करें'}
          </button>
        </div>
      </div>

      {/* Public list of usernames + their star ratings (no description) */}
      {summary.entries.length > 0 && (
        <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              जिन्होंने रेटिंग दी है
            </h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              कुल {summary.entries.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 max-h-72 overflow-y-auto pr-1">
            {summary.entries.map((entry) => {
              const isAdminEntry = entry.username.toLowerCase() === 'ffvault_admin';
              const displayName = isAdminEntry
                ? 'एडमिन'
                : entry.username
                ? `@${entry.username}`
                : 'यूज़र';
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-2 border-b border-white/5"
                >
                  <span
                    className={`text-sm truncate ${
                      isAdminEntry ? 'text-emerald-300 font-semibold' : 'text-zinc-200 font-medium'
                    }`}
                  >
                    {displayName}
                  </span>
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    aria-label={`${displayName} ने ${entry.stars} स्टार दिए`}
                  >
                    {STAR_VALUES.map((val) => (
                      <Star
                        key={val}
                        className={`w-3.5 h-3.5 ${
                          entry.stars >= val
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
