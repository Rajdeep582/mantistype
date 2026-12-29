// Accent tolerance is deliberately one-way. Never strip vowel signs in Brahmic scripts.
export function acceptsBase(actual: string, expected: string) {
  return (
    /^\p{Script=Latin}$/u.test(actual) &&
    /^\p{Script=Latin}\p{M}*$/u.test(expected) &&
    actual === expected.normalize("NFD").replace(/\p{M}/gu, "")
  );
}

// Minimum-cost word alignment in half-mark units, using two rows of memory.
export function alignWords(target: string, typed: string) {
  const words = target.match(/\S+/gu) ?? [],
    input = typed.match(/\S+/gu) ?? [];
  const fold = (word: string) => word.toLowerCase().replace(/\p{P}/gu, "");
  const folded = input.map(fold);
  let prev = Array.from({ length: input.length + 1 }, (_, i) => i * 2);
  let halves = prev.map(() => 0);
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!,
      base = fold(word);
    const next = [(i + 1) * 2],
      counts = [0];
    for (let j = 0; j < input.length; j++) {
      const cost = word === input[j] ? 0 : base === folded[j] ? 1 : 2;
      const sub = prev[j]! + cost,
        ins = next[j]! + 2,
        del = prev[j + 1]! + 2;
      const min = Math.min(sub, ins, del);
      next.push(min);
      counts.push(min === sub ? halves[j]! + Number(cost === 1) : min === ins ? counts[j]! : halves[j + 1]!);
    }
    prev = next;
    halves = counts;
  }
  const half = halves.at(-1)!;
  return { full: (prev.at(-1)! - half) / 2, half, words: words.length };
}
