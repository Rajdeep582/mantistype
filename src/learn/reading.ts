// Translate old paragraph bookmarks before subdividing long pages.
export function paginate(text: string) {
  const pages: string[] = [],
    offsets: number[] = [];
  let current = "";
  const flush = () => {
    offsets.push(pages.length);
    let t = current.replace(/\[Illustration[^\]]*\]/gi, "").trim();
    while (t.length > 1200) {
      const space = t.lastIndexOf(" ", 1200);
      const at = space >= 700 ? space : 1200;
      pages.push(t.slice(0, at).trimEnd());
      t = t.slice(at).trimStart();
    }
    if (t) pages.push(t);
    current = "";
  };
  for (const p of text.split(/\n\n/)) {
    if (/^\*\*\* END OF (THE|THIS) PROJECT GUTENBERG/im.test(p)) break;
    if (current && (current.length + p.length > 1200 || /^chapter\s/i.test(p))) flush();
    current += (current ? "\n\n" : "") + p;
  }
  if (current) flush();
  return { pages, offsets };
}
