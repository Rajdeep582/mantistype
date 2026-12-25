import type { CodeLanguage } from '../types.ts';

export interface CodeSnippet {
  id: string;
  language: CodeLanguage;
  title: string;
  code: string;
}

export const CODE_SNIPPETS: readonly CodeSnippet[] = [
  // TypeScript
  {
    id: 'ts-clamp',
    language: 'typescript',
    title: 'Clamp & Lerp',
    code: 'export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));',
  },
  {
    id: 'ts-debounce',
    language: 'typescript',
    title: 'Typed Map Lookup',
    code: 'function pick<T, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> { return keys.reduce((acc, k) => ({ ...acc, [k]: obj[k] }), {} as Pick<T, K>); }',
  },
  {
    id: 'ts-spring',
    language: 'typescript',
    title: 'Spring Step',
    code: 'const acc = (-k * (pos - target) - c * vel) / mass; vel += acc * dt; pos += vel * dt;',
  },
  {
    id: 'ts-async',
    language: 'typescript',
    title: 'Result Tuple',
    code: 'type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };',
  },

  // Python
  {
    id: 'py-dict',
    language: 'python',
    title: 'Bigram Counter',
    code: 'pairs = [text[i:i+2] for i in range(len(text) - 1) if text[i].isalpha()]',
  },
  {
    id: 'py-mean',
    language: 'python',
    title: 'Rolling Average',
    code: 'def avg(vals: list[float]) -> float: return sum(vals) / len(vals) if vals else 0.0',
  },
  {
    id: 'py-filter',
    language: 'python',
    title: 'Top Keys',
    code: 'weak = sorted(stats.items(), key=lambda kv: kv[1]["err"], reverse=True)[:3]',
  },

  // Rust
  {
    id: 'rs-match',
    language: 'rust',
    title: 'Option Map',
    code: 'let wpm = elapsed.filter(|&t| t > 0.0).map(|t| (chars as f64 / 5.0) / (t / 60.0)).unwrap_or(0.0);',
  },
  {
    id: 'rs-iter',
    language: 'rust',
    title: 'Fold Errors',
    code: 'let errs: usize = events.iter().filter(|e| !e.correct).count();',
  },
  {
    id: 'rs-vec',
    language: 'rust',
    title: 'Window Slice',
    code: 'let bigrams: Vec<&[char]> = chars.windows(2).collect();',
  },

  // Bash
  {
    id: 'sh-find',
    language: 'bash',
    title: 'Filter TS Files',
    code: 'find src -name "*.ts" -not -path "*/dist/*" | sort | xargs wc -l',
  },
  {
    id: 'sh-git',
    language: 'bash',
    title: 'Compact Git Log',
    code: 'git log --oneline -n 12 --graph --decorate --color=auto',
  },
  {
    id: 'sh-gzip',
    language: 'bash',
    title: 'Check Bundle Size',
    code: 'gzip -c dist/assets/*.js | wc -c | awk \'{ printf "%.1f KB\\n", $1 / 1024 }\'',
  },
];
