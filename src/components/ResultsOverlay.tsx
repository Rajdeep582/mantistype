import { useEffect, useMemo, useState } from 'react';
import {
  BUILTIN_LAYOUTS,
  buildCharLookup,
  CHASSIS_VIEW_HEIGHT,
  CHASSIS_VIEW_WIDTH,
  formatKeyLegend,
  getPhysicalKeys,
} from '../engine/layout.ts';
import type {
  KeyboardGeometry,
  LayoutId,
  RollingKeyMatrix,
  SessionResult,
  TimelineSample,
} from '../types.ts';
import { RotateIcon, TargetIcon } from './Icons.tsx';

interface ResultsOverlayProps {
  result: SessionResult;
  matrix: RollingKeyMatrix;
  geometry: KeyboardGeometry;
  layout: LayoutId;
  onRestart: () => void;
  onPracticeWeakKeys: (weakKeys: string[], weakBigrams: string[]) => void;
}

type HeatmapMetric = 'errors' | 'latency' | 'dwell';

function TimelineChart({ samples }: { samples: readonly TimelineSample[] }) {
  const w = 640;
  const h = 148;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;

  if (samples.length < 2) {
    return (
      <div
        className="flex items-center justify-center h-[148px] text-[12px] rounded-xl border"
        style={{
          color: 'var(--text-dim)',
          borderColor: 'var(--border)',
          background: 'var(--bg)',
          fontFamily: 'var(--font-mono)',
        }}
      >
        Complete a longer run (2s+) to chart WPM timeline
      </div>
    );
  }

  const maxWpm = Math.max(40, ...samples.map((s) => Math.max(s.wpm, s.rawWpm)));
  const yMax = Math.ceil(maxWpm / 20) * 20;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const xOf = (i: number) => padL + (i / (samples.length - 1)) * innerW;
  const yOf = (val: number) => padT + innerH - (val / yMax) * innerH;

  const wpmPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(s.wpm).toFixed(1)}`)
    .join(' ');
  const rawPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(s.rawWpm).toFixed(1)}`)
    .join(' ');
  const areaPath = `${wpmPath} L ${xOf(samples.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto block rounded-xl border"
      style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
      role="img"
      aria-label="WPM, Raw WPM, and error timeline chart"
    >
      {/* Grid lines */}
      {[0, 0.5, 1].map((t) => {
        const y = padT + innerH * (1 - t);
        const label = Math.round(yMax * t);
        return (
          <g key={t}>
            <line
              x1={padL}
              y1={y}
              x2={w - padR}
              y2={y}
              stroke="var(--border)"
              strokeWidth="1"
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 8}
              y={y + 3}
              textAnchor="end"
              fill="var(--text-dim)"
              fontSize="9.5"
              fontFamily="var(--font-mono)"
            >
              {label}
            </text>
          </g>
        );
      })}

      {/* Raw WPM dashed curve */}
      <path
        d={rawPath}
        fill="none"
        stroke="var(--text-dim)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        opacity="0.7"
      />

      {/* Net WPM soft fill + crisp stroke */}
      <path d={areaPath} fill="var(--accent-soft)" opacity="0.5" />
      <path
        d={wpmPath}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Error dots */}
      {samples.map((s, i) =>
        s.errors > 0 ? (
          <circle
            key={`err-${s.second}`}
            cx={xOf(i)}
            cy={yOf(s.wpm)}
            r={Math.min(6, 3 + s.errors * 0.7)}
            fill="var(--error)"
            stroke="var(--bg)"
            strokeWidth="1.5"
          />
        ) : null,
      )}

      {/* X-axis start/mid/end labels */}
      {[0, Math.floor((samples.length - 1) / 2), samples.length - 1]
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .map((i) => (
          <text
            key={i}
            x={xOf(i)}
            y={h - 7}
            textAnchor="middle"
            fill="var(--text-dim)"
            fontSize="9.5"
            fontFamily="var(--font-mono)"
          >
            {Math.round(samples[i]!.second)}s
          </text>
        ))}

      {/* Subtle legend */}
      <g
        transform={`translate(${w - 150}, ${padT - 3})`}
        fontSize="9.5"
        fontFamily="var(--font-mono)"
      >
        <line x1="0" y1="0" x2="12" y2="0" stroke="var(--accent)" strokeWidth="2" />
        <text x="16" y="3" fill="var(--text-muted)">
          net
        </text>
        <line
          x1="48"
          y1="0"
          x2="60"
          y2="0"
          stroke="var(--text-dim)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <text x="64" y="3" fill="var(--text-dim)">
          raw
        </text>
        <circle cx="100" cy="0" r="3" fill="var(--error)" />
        <text x="108" y="3" fill="var(--text-dim)">
          err
        </text>
      </g>
    </svg>
  );
}

function HeatmapKeyboard({
  metric,
  result,
  matrix,
  geometry,
  layout,
}: {
  metric: HeatmapMetric;
  result: SessionResult;
  matrix: RollingKeyMatrix;
  geometry: KeyboardGeometry;
  layout: LayoutId;
}) {
  const UNIT = 38;
  const PAD = 10;
  const VIEW_W = CHASSIS_VIEW_WIDTH * UNIT + PAD * 2;
  const VIEW_H = CHASSIS_VIEW_HEIGHT * UNIT + PAD * 2;
  const layoutMap = BUILTIN_LAYOUTS[layout];
  const defs = getPhysicalKeys(geometry);
  const lookup = useMemo(() => buildCharLookup(layoutMap), [layoutMap]);

  const keyScores = useMemo(() => {
    const map = new Map<string, { value: number; hits: number; label: string }>();
    // Combine current session keystrokes first, fall back cleanly to rolling matrix
    const sessionCounts = new Map<
      string,
      {
        hits: number;
        errors: number;
        latSum: number;
        latN: number;
        dwellSum: number;
        dwellN: number;
      }
    >();
    for (const ks of result.keystrokes) {
      if (ks.isBackspace || !ks.expected) continue;
      const ch = ks.expected === ' ' ? 'Space' : ks.expected.toLowerCase();
      const rec = sessionCounts.get(ch) ?? {
        hits: 0,
        errors: 0,
        latSum: 0,
        latN: 0,
        dwellSum: 0,
        dwellN: 0,
      };
      rec.hits += 1;
      if (!ks.correct) rec.errors += 1;
      if (ks.interKeyMs !== null && ks.interKeyMs < 2500) {
        rec.latSum += ks.interKeyMs;
        rec.latN += 1;
      }
      if (ks.dwellMs !== null && ks.dwellMs < 1500) {
        rec.dwellSum += ks.dwellMs;
        rec.dwellN += 1;
      }
      sessionCounts.set(ch, rec);
    }

    const addEntry = (
      charKey: string,
      hits: number,
      errors: number,
      avgLat: number,
      avgDwell: number,
    ) => {
      const code = charKey === 'Space' ? 'Space' : lookup.get(charKey)?.code;
      if (!code) return;
      if (metric === 'errors') {
        const rate = hits > 0 ? errors / hits : 0;
        map.set(code, { value: rate, hits, label: `${errors}/${hits}` });
      } else if (metric === 'latency') {
        map.set(code, { value: avgLat, hits, label: `${Math.round(avgLat)}ms` });
      } else {
        map.set(code, { value: avgDwell, hits, label: `${Math.round(avgDwell)}ms` });
      }
    };

    for (const [ch, v] of sessionCounts.entries()) {
      addEntry(
        ch,
        v.hits,
        v.errors,
        v.latN > 0 ? v.latSum / v.latN : 0,
        v.dwellN > 0 ? v.dwellSum / v.dwellN : 0,
      );
    }

    // Backfill unhit keys lightly from historical matrix if empty
    if (map.size === 0) {
      for (const [ch, v] of Object.entries(matrix.keys)) {
        addEntry(
          ch,
          v.hits,
          v.errors,
          v.latencyCount > 0 ? v.totalLatencyMs / v.latencyCount : 0,
          v.dwellCount > 0 ? v.totalDwellMs / v.dwellCount : 0,
        );
      }
    }

    return map;
  }, [lookup, matrix, metric, result.keystrokes]);

  const maxVal = useMemo(() => {
    let m = metric === 'errors' ? 0.35 : metric === 'latency' ? 260 : 120;
    for (const v of keyScores.values()) {
      if (v.value > m) m = v.value;
    }
    return m;
  }, [keyScores, metric]);

  return (
    <svg
      viewBox={`0 0 ${VIEW_W.toFixed(1)} ${VIEW_H.toFixed(1)}`}
      className="w-full h-auto block"
      role="img"
      aria-label={`Keyboard ${metric} heatmap`}
    >
      <rect
        x="2"
        y="2"
        width={(VIEW_W - 4).toFixed(1)}
        height={(VIEW_H - 4).toFixed(1)}
        rx="12"
        fill="var(--kb-chassis)"
        stroke="var(--kb-chassis-border)"
        strokeWidth="1"
      />
      {defs.map((def) => {
        const px = PAD + def.x * UNIT;
        const py = PAD + def.y * UNIT;
        const pw = def.w * UNIT;
        const ph = def.h * UNIT;
        const score = keyScores.get(def.code);
        const norm = score && maxVal > 0 ? Math.min(1, score.value / maxVal) : 0;
        const fill =
          score && score.value > 0
            ? metric === 'errors'
              ? `color-mix(in srgb, var(--error) ${Math.round(18 + norm * 62)}%, var(--key-bg))`
              : `color-mix(in srgb, var(--accent) ${Math.round(14 + norm * 56)}%, var(--key-bg))`
            : 'var(--key-bg)';
        const stroke =
          score && score.value > 0 && norm > 0.35
            ? metric === 'errors'
              ? 'var(--error)'
              : 'var(--accent)'
            : 'var(--key-border)';
        const legend = formatKeyLegend(def, layoutMap);

        return (
          <g key={def.code}>
            <rect
              x={px}
              y={py}
              width={pw}
              height={def.isoEnter ? UNIT * 2.14 : ph}
              rx={5.5}
              fill={fill}
              stroke={stroke}
              strokeWidth={1}
            >
              {score && (
                <title>
                  {legend.base || def.code}: {score.label}
                </title>
              )}
            </rect>
            <text
              x={px + pw / 2}
              y={py + ph / 2 + 3.5}
              textAnchor="middle"
              fill={score && norm > 0.5 ? 'var(--text)' : 'var(--key-legend)'}
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {legend.base}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function ResultsOverlay({
  result,
  matrix,
  geometry,
  layout,
  onRestart,
  onPracticeWeakKeys,
}: ResultsOverlayProps) {
  const [metric, setMetric] = useState<HeatmapMetric>('errors');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onRestart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRestart]);

  const topWeak = result.weakKeys.slice(0, 3);
  const topBigrams = result.slowBigrams.slice(0, 3);

  return (
    <section
      className="w-full max-w-4xl mx-auto flex flex-col gap-5 py-2 animate-[fadeIn_220ms_ease-out]"
      aria-label="Session results"
    >
      {/* Hero Metrics Strip */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3">
          <div>
            <div
              className="flex items-center gap-2 text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              <span>net wpm</span>
              {result.isPersonalBest && (
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  PB
                </span>
              )}
            </div>
            <div
              className="text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums leading-none mt-1"
              style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}
            >
              {Math.round(result.metrics.netWpm)}
            </div>
          </div>

          <div>
            <div
              className="text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              accuracy
            </div>
            <div
              className="text-4xl sm:text-5xl font-medium tracking-tight tabular-nums leading-none mt-1"
              style={{ color: 'var(--text)', fontFamily: 'var(--font-mono)' }}
            >
              {result.metrics.accuracy.toFixed(1)}%
            </div>
          </div>

          {[
            { label: 'raw', value: `${Math.round(result.metrics.rawWpm)}` },
            { label: 'consistency', value: `${Math.round(result.metrics.consistency)}%` },
            { label: 'time', value: `${result.metrics.elapsedSeconds.toFixed(1)}s` },
            { label: 'errors', value: `${result.metrics.errorCount}` },
          ].map((stat) => (
            <div key={stat.label}>
              <div
                className="text-[11px] uppercase tracking-wider"
                style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
              >
                {stat.label}
              </div>
              <div
                className="text-xl font-medium tabular-nums mt-1"
                style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onPracticeWeakKeys(
                topWeak.map((k) => k.key),
                topBigrams.map((b) => b.bigram),
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[13px] font-medium cursor-pointer transition-colors"
            style={{
              borderColor: 'var(--border-strong)',
              background: 'var(--surface)',
              color: 'var(--text)',
            }}
          >
            <TargetIcon />
            Practice Weak Keys
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <RotateIcon />
            Next
          </button>
        </div>
      </div>

      {/* WPM + Error Timeline */}
      <TimelineChart samples={result.timeline} />

      {/* Interactive Heatmap + Top Weak Keys/Bigrams */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-4 items-stretch">
        <div
          className="rounded-xl border p-3 flex flex-col gap-2.5 h-full"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              keystroke heatmap
            </span>
            <div className="flex items-center gap-1">
              {(['errors', 'latency', 'dwell'] as HeatmapMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition-colors"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    background: metric === m ? 'var(--accent-soft)' : 'transparent',
                    color: metric === m ? 'var(--accent)' : 'var(--text-dim)',
                  }}
                  aria-pressed={metric === m}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <HeatmapKeyboard
            metric={metric}
            result={result}
            matrix={matrix}
            geometry={geometry}
            layout={layout}
          />
        </div>

        <div
          className="rounded-xl border p-3.5 flex flex-col gap-4 h-full"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <div
              className="text-[11px] uppercase tracking-wider mb-2"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              top weak keys
            </div>
            {topWeak.length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
                No data yet
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {topWeak.map((k) => (
                  <div
                    key={k.key}
                    className="flex items-center justify-between text-[12.5px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    <span className="kf-kbd">{k.key}</span>
                    <span style={{ color: k.errors > 0 ? 'var(--error)' : 'var(--text-muted)' }}>
                      {k.errors > 0 ? `${k.errors} err` : `${k.avgLatencyMs}ms`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <div
              className="text-[11px] uppercase tracking-wider mb-2"
              style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
            >
              slowest bigrams
            </div>
            {topBigrams.length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
                Clean transitions
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {topBigrams.map((b) => (
                  <div
                    key={b.bigram}
                    className="flex items-center justify-between text-[12.5px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    <span className="kf-kbd">{b.bigram}</span>
                    <span style={{ color: b.errors > 0 ? 'var(--error)' : 'var(--text-muted)' }}>
                      {b.avgLatencyMs}ms
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className="text-center text-[11.5px]"
        style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
      >
        press <span className="kf-kbd">enter</span> or <span className="kf-kbd">tab</span> +{' '}
        <span className="kf-kbd">enter</span> for next session
      </div>
    </section>
  );
}
