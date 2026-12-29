import { paginate } from "./reading";
import { withoutComments } from "./syntax";
import { available } from "./availability";
import { Loading } from "../components/Loading";
import { useState, useEffect } from "react";
import { openDB } from "idb";
import { account, privateRequest } from "../account";
import { collections, snippets, sourceFiles } from "./content";
import { journal, store, write, read } from "./progress";
import { series, type Start } from "./course";
import type { Options } from "./options";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
type Book = { id: number; title: string; author: string };
type Passage = { name: string; folder: string; text: string; tags: string };
async function load(file: string) {
  const response = await fetch("/library/" + file);
  if (!response.ok || response.headers.get("Content-Type")?.includes("text/html"))
    throw Error("Open this item online once to cache it.");
  return response.text();
}
// Start at the story in each bundled edition without renumbering saved pages.
const openings: Record<number, string> = {
  11: "Alice was beginning",
  120: "Squire Trelawney",
  1260: "There was no possibility",
  1342: "It is a truth universally",
  1400: "My father's family",
  161: "The family of Dashwood",
  1661: "To Sherlock Holmes",
  174: "The studio was filled",
  2097: "Sherlock Holmes took",
  215: "Buck did not read",
  2701: "Call me Ishmael",
  345: "Left Munich",
  35: "The Time Traveller (",
  36: "No one would have believed",
  514: "Christmas won",
  55: "Dorothy lived",
  74: '"Tom!"',
  768: "I have just returned",
  84: "You will rejoice",
  98: "It was the best of times",
};
let reader: { book: Book; pages: string[]; page: number; first: number; owner?: string } | undefined;
function Books({ start }: { start: Start }) {
  const cached = reader?.owner === account()?.id ? reader : undefined;
  const [query, search] = useState("");
  const [opening, setOpening] = useState(false);
  const [books, list] = useState<Book[]>([]),
    [selected, select] = useState<Book | undefined>(cached?.book),
    [pages, open] = useState<string[]>(cached?.pages ?? []),
    [page, move] = useState(cached?.page ?? 0),
    [openingPage, setOpeningPage] = useState(cached?.first ?? 0),
    [error, warn] = useState("");
  useEffect(() => {
    load("catalog.json")
      .then((v) => list(JSON.parse(v)))
      .catch((e) => warn(e.message));
  }, []);
  async function choose(book: Book) {
    setOpening(true);
    warn("");
    try {
      const text = (await load(book.id + ".txt")).replaceAll("\r\n", "\n");
      const { pages: parts, offsets } = paginate(text);
      if (!parts.length) throw Error("This book could not be opened.");
      const marker = openings[book.id];
      const first = marker
        ? Math.max(
            0,
            parts.findIndex((p) => p.includes(marker)),
          )
        : 0;
      // Keep the story page free of leftover captions from a preceding illustration.
      if (marker && parts[first]?.includes(marker)) {
        const pageText = parts[first]!;
        const start = pageText.lastIndexOf("\n\n", pageText.indexOf(marker));
        if (start >= 0) parts[first] = pageText.slice(start + 2);
      }
      setOpeningPage(first);
      select(book);
      open(parts);
      const marks = journal().bookmarks;
      const legacy = marks["book" + book.id];
      const page = marks["reader:" + book.id] ?? (legacy === undefined ? first : (offsets[legacy] ?? first));
      move(Number.isInteger(page) ? Math.max(0, Math.min(parts.length - 1, page)) : first);
    } catch (e) {
      warn(String(e));
    } finally {
      setOpening(false);
    }
  }
  useEffect(() => {
    reader = selected ? { book: selected, pages, page, first: openingPage, owner: account()?.id } : undefined;
  }, [selected, pages, page, openingPage]);
  const text = pages[page];
  return (
    <>
      <h2>Reading room</h2>
      <p>
        Practice a page at a time. Complete a page to bookmark the next one. These texts retain their original
        language.
      </p>
      {error && <p role="alert">{error}</p>}
      {!error && (!books.length || opening) && <Loading>Opening book…</Loading>}
      {selected && text ? (
        <>
          <div className="line book-heading">
            <button
              onClick={() => {
                reader = undefined;
                select(undefined);
              }}
            >
              ← All books
            </button>
            <h3>{selected.title}</h3>
          </div>
          <p>
            {text.slice(0, 220)}
            {text.length > 220 ? "…" : ""}
          </p>
          <progress aria-label="Reading progress" max={pages.length} value={page + 1} />
          <div className="line">
            <button disabled={!page} onClick={() => move(page - 1)}>
              ← Previous
            </button>
            <label>
              Page{" "}
              <input
                type="number"
                min={1}
                max={pages.length}
                key={page}
                defaultValue={page + 1}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const n = e.currentTarget.valueAsNumber;
                  const value = Number.isFinite(n)
                    ? Math.max(1, Math.min(pages.length, Math.trunc(n)))
                    : page + 1;
                  e.currentTarget.value = String(value);
                  move(value - 1);
                }}
              />{" "}
              / {pages.length}
            </label>
            <button disabled={page + 1 >= pages.length} onClick={() => move(page + 1)}>
              Next →
            </button>
            <button
              className="primary"
              onClick={() =>
                start({
                  id: "book" + selected.id + ":" + page,
                  title: selected.title + " · " + (page + 1),
                  text,
                  finish: () => {
                    const j = journal();
                    j.bookmarks["reader:" + selected.id] = Math.min(page + 1, pages.length - 1);
                    if (reader?.book.id === selected.id) reader.page = j.bookmarks["reader:" + selected.id]!;
                    store(j);
                  },
                })
              }
            >
              Type page
            </button>
            {page !== openingPage && <button onClick={() => move(openingPage)}>Story opening</button>}
            <button
              onClick={() => {
                const j = journal();
                delete j.bookmarks["reader:" + selected.id];
                delete j.bookmarks["book" + selected.id];
                store(j);
                move(openingPage);
              }}
            >
              Reset bookmark
            </button>
            <a target="_blank" rel="noreferrer" href={"https://www.gutenberg.org/ebooks/" + selected.id}>
              Source
            </a>
          </div>
        </>
      ) : (
        <>
          <input
            type="search"
            aria-label="Search books"
            placeholder="Title or author"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="tiles">
            {books
              .filter((b) => (b.title + " " + b.author).toLowerCase().includes(query.trim().toLowerCase()))
              .map((b) => (
                <button className="launch" key={b.id} disabled={opening} onClick={() => choose(b)}>
                  <span>
                    {b.title}
                    <small>{b.author}</small>
                  </span>
                </button>
              ))}
          </div>
        </>
      )}
    </>
  );
}
const open = () =>
  openDB("mantis-library", 1, {
    upgrade(db) {
      db.createObjectStore("shelves");
    },
  });
function Shelf({ start, code }: { start: Start; code: boolean }) {
  const owner = account()?.id ?? "guest";
  const [list, save] = useState<Passage[]>([]),
    [text, edit] = useState(""),
    [name, title] = useState(""),
    [folder, file] = useState(""),
    [tags, label] = useState(""),
    [filter, search] = useState(""),
    [url, link] = useState(""),
    [message, warn] = useState(""),
    [deck, cards] = useState<string[][]>([]);
  useEffect(() => {
    void open()
      .then(async (db) => {
        save((await db.get("shelves", owner)) ?? []);
        db.close();
      })
      .catch(() => warn("Device storage unavailable"));
  }, [owner]);
  async function persist(rows: Passage[]) {
    try {
      const db = await open();
      await db.put("shelves", rows, owner);
      db.close();
      save(rows);
      warn("Library saved on this device.");
    } catch {
      warn("Unable to save on this device.");
    }
  }
  async function importFile(f?: File) {
    if (!f) return;
    if (f.size > 500000) return warn("Choose a file smaller than 500 KB.");
    const data = await f.text();
    title(f.name);
    edit(data);
    warn("");
  }
  async function fromUrl() {
    try {
      const address = new URL(url);
      if (address.protocol !== "https:") throw Error();
      const res = await fetch(address, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok || Number(res.headers.get("content-length")) > 500000) throw Error();
      const data = await res.text();
      if (data.length > 500000) throw Error();
      if (res.headers.get("content-type")?.includes("text/html")) {
        const { Readability } = await import("@mozilla/readability");
        const article = new Readability(new DOMParser().parseFromString(data, "text/html")).parse();
        if (!article?.textContent) throw Error();
        title(article.title ?? address.hostname);
        edit(article.textContent.trim());
      } else {
        title(address.pathname.split("/").at(-1) ?? address.hostname);
        edit(data);
      }
      warn("");
    } catch {
      warn("Use a public raw GitHub or CORS-enabled HTTPS link, or drop the file here.");
    }
  }
  const selected = list.filter((p) =>
    (p.name + " " + p.folder + " " + p.tags).toLowerCase().includes(filter.toLowerCase()),
  );
  const begin = (dictate = false) =>
    start({ id: "custom", title: name || "Custom", text: text.trim(), code, dictate, private: true });
  return (
    <details
      onDrop={(e) => {
        e.preventDefault();
        void importFile(e.dataTransfer.files[0]);
      }}
      onDragOver={(e) => e.preventDefault()}
    >
      <summary>My passages · import, dictation & study cards</summary>
      <p>
        Drop a text or code file here, paste a passage or load a public article. Only use material you have
        permission to practice.
      </p>
      <input type="file" aria-label="Load file" onChange={(e) => void importFile(e.target.files?.[0])} />
      <div className="line">
        <input
          type="url"
          value={url}
          placeholder="https://…"
          aria-label="Public URL"
          onChange={(e) => link(e.target.value)}
        />
        <button onClick={fromUrl}>Read link</button>
      </div>
      <textarea
        rows={6}
        value={text}
        maxLength={500000}
        aria-label="Personal passage"
        onChange={(e) => edit(e.target.value)}
      />
      <div className="line">
        {[
          [name, title, "Title"],
          [folder, file, "Folder"],
          [tags, label, "Tags"],
        ].map(([v, f, k]) => (
          <input
            key={String(k)}
            value={String(v)}
            maxLength={80}
            aria-label={String(k)}
            placeholder={String(k)}
            onChange={(e) => (f as typeof title)(e.target.value)}
          />
        ))}
      </div>
      <div className="line">
        <button className="primary" disabled={!text.trim()} onClick={() => begin()}>
          Practice
        </button>
        <button disabled={!text.trim() || !window.speechSynthesis} onClick={() => begin(true)}>
          Dictation
        </button>
        <button
          disabled={!text.trim() || !name.trim()}
          onClick={() =>
            persist([
              { name, folder, text, tags },
              ...list.filter((v) => v.name !== name || v.folder !== folder),
            ])
          }
        >
          Save / replace
        </button>
        <button
          disabled={!text.trim()}
          onClick={async () => {
            const csv = await import("papaparse");
            const rows = csv.default.parse<string[]>(text).data.filter((r) => r[0] && r[1]);
            cards(rows);
            warn(rows.length ? "" : "CSV needs two columns, prompt and answer.");
          }}
        >
          Read CSV cards
        </button>
      </div>
      {!!deck.length && (
        <div className="line">
          {deck.map(([prompt, answer], i) => (
            <button
              key={i}
              onClick={() =>
                start({ id: "cards", text: answer!, title: "Recall", flash: prompt, private: true })
              }
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
      <p role="status">{message}</p>
      <input
        placeholder="Search title, folder or tags"
        aria-label="Search saved passages"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {selected.map((p, i) => (
        <div className="line" key={i}>
          <button
            onClick={() => {
              edit(p.text);
              title(p.name);
              file(p.folder);
              label(p.tags);
            }}
          >
            {p.folder} / {p.name} · {p.tags}
          </button>
          <button
            onClick={() => {
              if (confirm("Remove this passage?")) void persist(list.filter((v) => v !== p));
            }}
          >
            Delete
          </button>
        </div>
      ))}
      {owner !== "guest" && (
        <div className="line">
          <button
            onClick={() => {
              if (confirm("Replace your cloud library with these passages?"))
                void privateRequest("vault/library", { value: list })
                  .then(() => warn("Uploaded"))
                  .catch(() => warn("Unable to upload. Limit 1 MB."));
            }}
          >
            Upload library
          </button>
          <button
            onClick={() => {
              if (confirm("Replace this device’s library with your cloud copy?"))
                void privateRequest<Passage[] | null>("vault/library")
                  .then((rows) => {
                    if (rows) void persist(rows);
                  })
                  .catch(() => warn("Could not download."));
            }}
          >
            Restore cloud copy
          </button>
        </div>
      )}
    </details>
  );
}
export default function Library({ page, start, options }: { page: string; start: Start; options: Options }) {
  const [category, setCategory] = useState("All");
  const [note, editNote] = useState("");
  const [language, choose] = useState("C"),
    [size, set] = useState(50),
    [quotes, loadQuotes] = useState<(Book & { text: string })[]>([]),
    [query, search] = useState(""),
    [error, warn] = useState(""),
    [offset, more] = useState(0);
  const reading = page === "Books";
  const [packs, showPacks] = useState<boolean>(() => reading && read("readingPacks", false));
  const switchReading = reading && (
    <fieldset className="line" aria-label="Reading practice">
      {["Books", "Word packs & excerpts"].map((label, i) => (
        <button
          key={label}
          aria-pressed={packs === !!i}
          className={packs === !!i ? "primary" : ""}
          onClick={() => {
            showPacks(!!i);
            write("readingPacks", !!i);
          }}
        >
          {label}
        </button>
      ))}
    </fieldset>
  );
  if (reading && !packs)
    return (
      <>
        {switchReading}
        <Books start={start} />
      </>
    );
  async function openCode(f: File) {
    warn("");
    if (f.size > 64000) return warn("Choose a text file up to 64 KB.");
    try {
      const raw = new TextDecoder("utf-8", { fatal: true })
        .decode(await f.arrayBuffer())
        .replace(/\r\n?/g, "\n")
        .replace(/\t/g, "  ")
        .trimEnd();
      if (!raw.trim() || /[\p{Cc}]/u.test(raw.replaceAll("\n", "")))
        return warn("Choose a nonempty UTF-8 source file without control characters.");
      const text = options.comments ? raw : withoutComments(language, raw);
      if (text.length > 12000) return warn("Choose a shorter exercise of up to 12,000 characters.");
      start({ id: "local-code", title: language + " · private file", code: true, private: true, text });
    } catch {
      warn("Could not open this file. Use UTF-8 text.");
    }
  }
  const code = page === "Code";
  const launch = (name: string, text: string) =>
    start({
      id: "code" + name,
      title: name,
      code: true,
      text: options.comments ? text : withoutComments(name, text),
    });
  const genre = (id: number) =>
    [1661, 2097].includes(id)
      ? "Mystery"
      : [84, 35, 36, 345, 174].includes(id)
        ? "Speculative"
        : [11, 120, 2701, 74, 55, 215].includes(id)
          ? "Adventure"
          : "Classic fiction";
  const matches = quotes.filter(
    (v) =>
      (category === "All" || category === genre(v.id)) &&
      (v.title + " " + v.author + " " + v.text).toLowerCase().includes(query.toLowerCase()),
  );
  const done = read<string[]>("excerpts", []);
  return (
    <>
      {switchReading}
      <h2>{code ? "Code & symbols" : reading ? "Word packs & excerpts" : "Library"}</h2>
      {available("Library") && <Shelf start={start} code={code} />}
      {code ? (
        <>
          <div className="line">
            <select aria-label="Code pack" value={language} onChange={(e) => choose(e.target.value)}>
              {Object.keys(snippets).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button
              className="primary"
              onClick={() =>
                launch(
                  language,
                  series(snippets[language]!, Math.min(6, snippets[language]!.length), undefined, "\n\n"),
                )
              }
            >
              Mixed snippets
            </button>
          </div>
          <details>
            <summary>Practice a local file</summary>
            <p>
              Uses the selected code pack and indentation settings. UTF-8 text up to 12,000 characters. Your
              file stays in this tab and is excluded from history.
            </p>
            <input
              aria-label="Local source file"
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void openCode(f);
              }}
            />
          </details>
          <h3>Full files</h3>
          <div className="line">
            {Object.entries(sourceFiles).map(([name, text]) => (
              <button key={name} onClick={() => launch(name, text)}>
                {name}
              </button>
            ))}
          </div>
          <div className="tiles">
            {snippets[language]!.map((v, i) => (
              <button key={i} className="launch" onClick={() => launch(language, v)}>
                <code>{v.slice(0, 85)}</code>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="line">
            <label>
              Words{" "}
              <input
                type="number"
                defaultValue={size}
                min={5}
                max={1000}
                onBlur={(e) => {
                  const n = Number.isFinite(e.target.valueAsNumber)
                    ? Math.max(5, Math.min(1000, Math.round(e.target.valueAsNumber)))
                    : size;
                  set(n);
                  e.target.value = String(n);
                }}
              />
            </label>
          </div>
          <div className="tiles">
            {["English 5k", "English 10k", ...Object.keys(collections)].map((name) => (
              <button
                key={name}
                className="launch"
                onClick={async () => {
                  try {
                    const words =
                      collections[name]?.split(" ") ??
                      (await load("english.txt")).split(" ").slice(0, name === "English 5k" ? 5000 : 10000);
                    start({ id: "language " + name, title: name, text: series(words, size) });
                  } catch (e) {
                    warn(String(e));
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <details
            onToggle={(e) => {
              if (e.currentTarget.open && !quotes.length)
                void load("excerpts.json")
                  .then((v) => loadQuotes(JSON.parse(v)))
                  .catch((e) => warn(String(e)));
            }}
          >
            <summary>Literary excerpts · {done.length} complete</summary>
            <div className="line">
              <input
                value={query}
                placeholder="Title, author or phrase"
                aria-label="Find excerpt"
                onChange={(e) => {
                  search(e.target.value);
                  more(0);
                }}
              />
              <select
                aria-label="Excerpt category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  more(0);
                }}
              >
                {["All", "Mystery", "Adventure", "Speculative", "Classic fiction"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <span>{matches.length} excerpts</span>
            </div>
            {account() && (
              <details>
                <summary>Report or suggest an excerpt</summary>
                <textarea
                  maxLength={1200}
                  value={note}
                  onChange={(e) => editNote(e.target.value)}
                  placeholder="ID and issue, or a public-domain passage with author and source"
                />
                <button
                  disabled={note.trim().length < 8}
                  onClick={() =>
                    privateRequest("contribute", { note })
                      .then(() => {
                        editNote("");
                        warn("Sent for editorial review.");
                      })
                      .catch(() => warn("Could not submit."))
                  }
                >
                  Submit for review
                </button>
              </details>
            )}
            {matches.slice(offset, offset + 10).map((v) => {
              const id = v.id + "-" + quotes.indexOf(v);
              return (
                <button
                  key={id}
                  className="launch"
                  onClick={() =>
                    start({
                      id: "excerpt" + id,
                      title: v.title,
                      text: v.text,
                      finish: () => write("excerpts", [...new Set([...done, id])]),
                    })
                  }
                >
                  <span>
                    {v.text}
                    <small>
                      {v.author} · {v.title} · {id} {done.includes(id) ? "✓" : ""}
                    </small>
                  </span>
                </button>
              );
            })}
            <div className="line">
              <button disabled={!offset} onClick={() => more(offset - 10)}>
                Previous
              </button>
              <button disabled={offset + 10 >= matches.length} onClick={() => more(offset + 10)}>
                Next
              </button>
            </div>
          </details>
        </>
      )}
      <p role="alert">{error}</p>
    </>
  );
}
