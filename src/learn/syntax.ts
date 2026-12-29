const groups: Record<string, RegExp> = {
  slash: /\/\/[^\n]*|\/\*[\s\S]*?\*\//y,
  block: /\/\*[\s\S]*?\*\//y,
  hash: /#[^\n]*/y,
  sql: /--[^\n]*|\/\*[\s\S]*?\*\//y,
  markup: /<!--[\s\S]*?-->/y,
};
const words =
  /\b(?:const|let|function|func|fn|def|return|if|else|for|from|import|class|public|private|static|int|float|double|var|val|void|true|false|null|struct|select|where|group|by|as|async|await|new|in|use|match|while|case|break|continue|package|type|interface)\b/iy;
const literal = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/y;
const digits = /\b\d+(?:\.\d+)?\b/y;
export function tokens(name: string, text: string) {
  const lang = name.split(" · ")[0]!;
  const comments =
    groups[
      ["Bash", "Python", "YAML"].includes(lang)
        ? "hash"
        : lang === "SQL"
          ? "sql"
          : lang === "CSS"
            ? "block"
            : ["HTML", "Markdown"].includes(lang)
              ? "markup"
              : ["JSON", "Regex", "Vim", "Git", "Symbol pairs"].includes(lang)
                ? "none"
                : "slash"
    ];
  const result = Array<string>(text.length).fill("");
  for (let i = 0; i < text.length; ) {
    let end = i;
    for (const [kind, re] of [
      ["comment", comments],
      ["string", literal],
      ["keyword", words],
      ["number", digits],
    ] as const) {
      if (!re) continue;
      re.lastIndex = i;
      if (re.test(text)) {
        end = re.lastIndex;
        result.fill(kind, i, end);
        break;
      }
    }
    i = Math.max(end, i + 1);
  }
  return result;
}
export function withoutComments(name: string, text: string) {
  const kind = tokens(name, text);
  const cleaned = text
    .split("")
    .map((c, i) => (kind[i] === "comment" && c !== "\n" ? " " : c))
    .join("")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+|\n+$/g, "");
  return cleaned.trim() ? cleaned : text;
}
