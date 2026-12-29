import { extraWords } from "./words.ts";
import { layout } from "./layout.ts";
import type { Settings } from "../settings";
const common =
  `the and that it was for you with on this but from they are have one all would there their what when can more will out about into time just like know take people see day good could make some go think back how up over even after first work new most only little long other still way own look want open through life write last hand high word place run each world find where change stand light under home near those move every next night line before form help right old set might sound well become follow small story read walk try water turn kind keep down picture start city come great much learn show few give point play here name call land need air around end put between different house three because same say something off ask together also both another always large along again must important until children made above get while bring begin group face school leave number feel often side went year clear tree never far away talk thought head hear live better door part once white early road young below tell room sun morning easy carry eye family book river letter state hard found`.split(
    " ",
  );
export const vocabulary = [
  ...new Set([
    ...common,
    ...`friend grow big stop love watch wait rain past warm ground best true voice sleep fire wind green field mind song ocean summer deep paper quiet space quick free slow blue hold build step smile cloud sky across strong without stone fall dream close flower round smooth wide north rest bright foot path focus reach return spring fine black glass soft window street train answer clean speed surface touch keys simple flow able aboard absent accept accident account act action active add address advance advice afternoon against age agent ago agree ahead allow almost alone already although among amount animal anything appear apple area arm arrival art artist asleep attention autumn baby bad bag ball bank base basic bat bear beat beautiful bed been behind believe bell beside beyond bird bit blood boat body bone born box boy break bridge brother building burn business buy came camp captain car care case cat cause center certain chair chance chapter charge check child choose church circle class climb clock coast cold color common company complete condition continue control cook cool corner correct country course cover create cross cry cut dance dark daughter dead deal decide degree describe design desk detail develop die direction discover distance dog done doubt draw dress drive during east eat edge effect effort eight either enjoy enough enter especially event ever example expect explain fact fair farmer fast father feet fell felt fight figure fill final fish five floor fly food force forest four front full game garden gave girl gone got government grew hair half happen happy having heart held her history horse hour human idea inside interest job join jump king knew lake language late lay lead left less library lie list listen lost low machine main man many map matter mean measure men middle mile million minute miss money month mother mountain mouth music necessary nice nothing notice now object office order outside paint pair pass pattern perhaps person piece plant possible power present problem produce public question quite race radio ran rather real reason remember report result rise rock rule said saw sea second seem send sentence several shape short should since sister sit six size snow sometimes soon south speak special student study such sure table teacher ten test thing thousand today told took top toward town travel trouble two understand use usually wall week west whole why win wish woman wonder wood zero quiz zebra jazz xylophone extra exit exact exercise expert fixed fox mix text lazy crazy buzz freeze prize zone yellow yesterday yard youth yes equal queen square require liquid joke major project joy judge puzzle dozen amazing breeze angle army attack avoid awake balance basket battle beach beauty belief bike block board bottom bowl branch bread breakfast breath brick broken brown brush busy button camera card catch cheap cheese clothes coffee collect copy count cup dear dinner direct disappear doctor drink dry earth energy engine evening famous farm feed finger finish gold grass hot hundred inch laugh milk note page plan press pull push ready red very achieve actual adjust adult afraid alarm album alert alive annual apart apply april argue arrange arrive aside assume atlas award aware balloon band bar battery benefit blanket bottle brain brave cake calm capital century challenge character claim club college compare computer connect consider contain cost crowd current daily data depend device difficult discuss dollar drop education else entire everyone everything experience fear forward future general guess hope however include information issue later least let level lose lot may meet moment nature our parent process program receive she social than then these though too which who absorb abstract access accurate acid acre adapt admit adventure advertise affair aid aim airport ancient anyone arch arise aspect attend author average background belong birthday blow border career central climate coach community couple culture damage danger debate determine difference duty economy election environment exist feature film financial firm foreign forget goal health heat heavy hospital image imagine improve increase indeed industry instead involve key kitchen knowledge leader local market member memory nation natural news offer party pay phone police position practice president price raise record region research safe science season sense series serve seven share sing skill spend sport stay subject support system teach team third visit winter wrong ability activity agreement agriculture apartment application approach appropriate article audience available bedroom budget campaign candidate citizen commercial concern congress court crime cultural despite economic employee factor federal fund guy hotel huge husband identify impact individual international interview item likely management marriage material media medical method military model movie national network oil operation opportunity organization owner painting participant particular partner patient peace perform performance period personal photograph physical pick player policy political population positive prepare pretty private probably product professional property protect provide purpose quality reality realize recent recently`.split(
      /\s+/,
    ),
  ]),
].slice(0, 1000);
const everyday = vocabulary.slice(0, 500);
export const expanded = [...vocabulary, ...extraWords];
export const prose = {
  Short: [
    "The dog brought us a glove from somewhere upriver.",
    "By the third lap, we could hear the crowd again.",
    "Who left a yellow umbrella on the last train?",
    "A warm breeze carried the scent of sliced lemons.",
    "Five bright jars of jam cooled on the kitchen shelf.",
    "My bike knows every bump on the way to school.",
    "The letter arrived a week before its author did.",
    "On clear nights we watch the planes line up to land.",
    "Every seat was taken, so we danced in the aisle.",
    "A ribbon of steam curled above the coffee cup.",
    "We drew a chalk maze across the empty courtyard.",
    "The old cat was asleep in the box again.",
    "Some mornings begin with a race for the bus.",
    "She caught the ball without breaking her stride.",
    "Beyond the dunes, a tiny sail cut across the bay.",
    "He packed two shirts, a notebook and a spare pen.",
    "A quiet room gives every small sound a place to land.",
    "A thin line of morning light ran across the floor.",
    "We learn the shape of things by drawing them slowly.",
    "Go gently at first. Speed will find you on the way.",
    "Fresh snow held the tracks of a single small bird.",
    "An old radio hummed on the corner of the desk.",
    "By noon, the tide had covered the last of the steps.",
    "A red kite dipped and rose above the orchard.",
  ],
  Medium: [
    "A green light came on above the stage. Someone in the front row sneezed just as the orchestra began to play.",
    "Do you remember our first camping trip? We took three flashlights and a box of matches, but nobody brought a tent.",
    "The last bus turns around beside the stadium. Its driver always waves to the woman who sells flowers on the corner.",
    "Every Friday he baked two loaves of bread. One went home with the neighbor who had taught him how to knead the dough.",
    "We found a narrow beach below the road. A pair of bright red shoes sat side by side on a rock at the edge of the water.",
    "I still have the little blue camera. The battery door is held in place with tape, and it takes wonderful pictures in the rain.",
    "Our first attempt at a vegetable garden produced a single carrot. We sliced it very thin and invited three friends over for dinner.",
    "There was a soft knock at the door. When I opened it, a boy in a baseball cap asked if I had seen his runaway kite.",
    "A dozen paper boats floated down the gutter after the storm. The smallest one was still upright when it rounded the corner.",
    "The school bell rang across the valley. Far below the footpath, a row of blue uniforms began to move toward the gate.",
    "A coffee stain covered most of the recipe. We guessed how much sugar to add and wrote the answer in the margin.",
    "The museum closes at five on Sundays. For the last ten minutes, you can usually have the whole room of fossils to yourself.",
    "At the table by the window, a cup of tea grew cold. The last lines of a letter were taking much longer than the first.",
    "The little ferry was still tied to the pier. From the end of the jetty we could see a sailor painting its name in gold.",
    "A hummingbird hovered over the last red flower. Its wings blurred into the leaves, and then it was gone.",
    "The train followed the river for most of the morning. At each bend we pressed closer to the glass, waiting for a glimpse of the sea.",
    "A good rhythm leaves a little space between each sound. Listen to the soft click of the keys and let your hands find their own pace.",
    "Before the town woke up, the baker opened a window. The smell of warm bread drifted over the roofs and into the square.",
  ],
  Long: [
    "At dawn the street market was a row of empty tables. By seven there were peaches in wooden boxes and a man winding flowers into little rings. I bought a bunch of mint for the walk home. The smell stayed on my fingers all the way through breakfast.",
    "Our team had never scored a point against the school across town. With a minute left in the game, the ball bounced off my knee and rolled into their goal. My little brother still insists that it was the finest shot he has ever seen.",
    "The librarian kept a drawer full of odd things that readers left between the pages of books. There were pressed flowers, old tickets and a drawing of a whale. Once, tucked inside a book about the moon, she found a postcard addressed to herself.",
    "The morning train was late again. A girl on the platform took a violin from its case and played a few notes to check the tuning. By the time the train pulled in, a small crowd had gathered and the station guard was tapping his foot.",
    "We built the table in the yard one Saturday in May. The legs were uneven, so my father tucked a coin under one corner and called it finished. Years later, when we moved to a house with level floors, we found the coin still stuck to the wood.",
    "On the hottest day of the summer, the power went out just before lunch. People carried chairs into the shade of the trees along our street. By sunset we knew the names of all our neighbors and had eaten enough ice cream to last a week.",
    "A pair of swallows built a nest under the roof of the bicycle shed. We had to leave the door open a little so they could fly in and out. When the young birds finally took flight, all four of them landed in a neat row on the fence.",
    "The radio in our workshop had a loose wire inside. Sometimes a passing truck would shake the shelves and bring a distant station to life. We learned to keep a pencil handy so we could mark our place whenever a good story came on.",
    "We arrived in the rain and found the bookshop open. The owner handed us a towel for our coats and pointed to a narrow staircase. Upstairs there was a whole room of atlases. We spent an hour looking for the smallest island we could find, then drew it from memory on the train home.",
    "When our neighbors went away, they left us a key and a short list of things to water. On the third morning a green shoot appeared in a cracked pot on the sill. By the time they returned, it had grown tall enough to lean against the glass and follow the sun across the room.",
    "The map had no names on it, only a thin line of blue that curved through the hills. We traced it with our fingers and set out before sunrise. By midday the path had narrowed to a ribbon of dust. Just beyond the last bend, where the water ran clear over round white stones, we found the bridge.",
    "There was a small workshop at the end of the lane where a clockmaker spent his afternoons. He worked in the light of a single window, picking out the smallest wheels with a steady hand. Every hour the clocks would ring in a loose procession, like bells on boats passing out of the harbor.",
  ],
};
export const code: Record<Settings["language"], string[]> = {
  C: [
    "int max(int a, int b) {\n    return a > b ? a : b;\n}",
    '#include <stdio.h>\n\nint main(void) {\n    puts("Hello, world!");\n    return 0;\n}',
    "int sum(const int *a, int n) {\n    int total = 0;\n    for (int i = 0; i < n; ++i) total += a[i];\n    return total;\n}",
    "void swap(int *a, int *b) {\n    int tmp = *a;\n    *a = *b;\n    *b = tmp;\n}",
    "typedef struct {\n    double x;\n    double y;\n} Point;",
    "#include <stdbool.h>\n\nbool even(int n) {\n    return n % 2 == 0;\n}",
    "unsigned mask(unsigned value) {\n    return (value >> 4) & 0xffu;\n}",
    "int count(const char *s, char ch) {\n    int n = 0;\n    while (*s) n += *s++ == ch;\n    return n;\n}",
  ],
  "C++": [
    '#include <iostream>\n\nint main() {\n    std::cout << "Hello!" << std::endl;\n}',
    "template <typename T>\nT smaller(T a, T b) {\n    return a < b ? a : b;\n}",
    "#include <vector>\n\nvoid doubleAll(std::vector<int>& xs) {\n    for (auto& x : xs) x *= 2;\n}",
    "class Counter {\n    int value = 0;\npublic:\n    int next() { return ++value; }\n};",
    "constexpr auto square = [](int x) {\n    return x * x;\n};\nstatic_assert(square(5) == 25);",
    "#include <array>\n#include <algorithm>\n\nint main() {\n    std::array<int, 3> a{3, 1, 2};\n    std::sort(a.begin(), a.end());\n}",
    "struct Point {\n    double x, y;\n    double norm2() const { return x * x + y * y; }\n};",
    "#include <memory>\n\nint main() {\n    auto p = std::make_unique<int>(42);\n    return *p - 42;\n}",
  ],
  Java: [
    'class Hello {\n    public static void main(String[] args) {\n        System.out.println("Hello, world!");\n    }\n}',
    "class MathUtils {\n    static int square(int n) {\n        return n * n;\n    }\n}",
    "class Counter {\n    private int count;\n    public int next() { return ++count; }\n}",
    "import java.util.List;\n\nclass Scores {\n    List<Integer> values = List.of(4, 8, 15);\n}",
    "class Totals {\n    static int sum(int[] values) {\n        int n = 0;\n        for (int v : values) n += v;\n        return n;\n    }\n}",
    'record User(String name, int id) {\n    String label() { return name + " #" + id; }\n}',
    "interface Shape {\n    double area();\n    double perimeter();\n}",
    "import java.util.HashMap;\n\nclass Index {\n    final HashMap<String, Integer> ids = new HashMap<>();\n}",
  ],
  JavaScript: [
    "const values = [3, 7, 12];\nconst total = values.reduce((a, b) => a + b, 0);",
    'const words = ["lake", "river", "sea"];\nconst long = words.filter(word => word.length > 3);',
    "function unique(items) {\n  return [...new Set(items)];\n}",
    "const point = { x: 2, y: 3 };\nconst { x, y } = point;\nconsole.log(x + y);",
    "async function load(url) {\n  const response = await fetch(url);\n  if (!response.ok) throw new Error(response.statusText);\n  return response.json();\n}",
    "const names = new Map();\nnames.set(1, 'Sam');\nconsole.log(names.get(1));",
    "function* range(n) {\n  for (let i = 0; i < n; i++) yield i;\n}",
    "const getName = user => user?.name ?? 'Guest';\nconsole.log(getName(null));",
  ],
  TypeScript: [
    "interface Task {\n  id: number;\n  done: boolean;\n}",
    'type Status = "open" | "closed";\nconst state: Status = "open";',
    "function last<T>(items: T[]): T | undefined {\n  return items[items.length - 1];\n}",
    "const prices: Record<string, number> = {\n  tea: 4,\n  coffee: 5,\n};",
    "type Point = { x: number; y: number };\nconst origin: Point = { x: 0, y: 0 };",
    "const head = <T,>(items: T[]): T | undefined => {\n  return items[0];\n};",
    "const double = (n: number): number => n * 2;\nconst values = [1, 2, 3].map(double);",
    'function greet(name: string) {\n  return "Hello, " + name;\n}',
  ],
  Python: [
    'from collections import Counter\n\ncounts = Counter("banana")\nprint(counts.most_common(2))',
    "def pairs(items):\n    return list(zip(items, items[1:]))",
    "def fibonacci(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a",
    'names = ["Mia", "Lee", "Jo"]\nfor name in sorted(names):\n    print(name.upper())',
    "def count_words(text: str) -> int:\n    return len(text.strip().split())",
    'colors = ["red", "blue", "green"]\nlengths = {c: len(c) for c in colors}',
    "def squares(values):\n  return [n ** 2 for n in values if n > 0]",
    'words = ["red", "blue"]\nfor index, word in enumerate(words):\n    print(f"{index}: {word}")',
  ],
  Rust: [
    "struct Point {\n    x: f64,\n    y: f64,\n}",
    "fn twice(n: i32) -> i32 {\n    n * 2\n}",
    "fn count(s: &str) -> usize {\n    s.split_whitespace().count()\n}",
    'fn main() {\n    for i in 1..=3 {\n        println!("{i}");\n    }\n}',
    "fn first(values: &[i32]) -> Option<i32> {\n    values.first().copied()\n}",
    "fn main() {\n  let total: i32 = (1..=10).sum();\n  assert_eq!(total, 55);\n}",
    'fn main() {\n  let values = vec![1, 2, 3];\n  println!("{:?}", values);\n}',
    "fn add(a: i32, b: i32) -> i32 {\n  a + b\n}",
  ],
  Bash: [
    "pwd\nls -lah\nprintf '%s\\n' \"$HOME\"",
    "find . -maxdepth 1 -type f -name '*.txt' | sort\nls -1 | head -n 5",
    "uname -s\nwhoami\ndate '+%Y-%m-%d'",
    "df -h .\ndu -sh .\nls -lt | head -n 5",
    "printf '%s\\n' red blue red | sort | uniq -c\nprintf 'one two three\\n' | wc -w",
    'for dir in "$HOME" /tmp; do\n  test -d "$dir" && ls -ld "$dir"\ndone',
    `names=(one two three)\nfor name in "\${names[@]}"; do\n  echo "$name"\ndone`,
    'count=0\nwhile (( count < 3 )); do\n  echo "$count"\n  ((count++))\ndone',
    'for file in *.txt; do\n  echo "$file"\ndone',
    'if [ -d "$HOME" ]; then\n  printf "%s" "$HOME"\nfi',
  ],
};
export function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
// Keep the familiar first-visit exercise. Restarts use the selected word bank.
export const openingSeed = 2333;
export function corpus(
  s: Settings,
  seed: number,
  custom = "",
  targets: string[] = [],
  previous = "",
  recall: string[] = [],
) {
  const rng = random(seed);
  const pick = <T>(a: T[]) => a[Math.floor(rng() * a.length)]!;
  if (s.mode === "Custom") return custom;
  const symbols = "!@#$%&*+-=?/()[]{}";
  if (s.mode === "Drills") {
    const row = s.drill === "Home row" ? 2 : s.drill === "Top row" ? 1 : 3;
    const pool =
      s.drill === "Digits"
        ? "0123456789"
        : s.drill === "Symbols"
          ? symbols
          : s.drill === "Shift"
            ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
            : layout(s.layout, s.iso)
                .keys.filter((k) => k.y === row && /^\p{Ll}$/u.test(k.label))
                .map((k) => k.label)
                .join("");
    // Deal shuffled rounds so that a short lesson still exercises every key.
    let bag: string[] = [];
    const draw = () => {
      if (!bag.length) bag = [...(pool || "asdfjkl;")];
      return bag.splice(Math.floor(rng() * bag.length), 1)[0]!;
    };
    return Array.from({ length: s.count }, () =>
      Array.from({ length: s.drill === "Symbols" ? 3 : 4 }, draw).join(""),
    ).join(" ");
  }
  if (s.mode === "Code" || s.mode === "Quotes") {
    const choices = s.mode === "Code" ? code[s.language] : prose[s.length];
    return pick(choices.filter((text) => text !== previous));
  }
  const focus = targets.length ? targets : ["th", "er", "ing", "an", "re"];
  const pools =
    s.mode === "Adaptive"
      ? focus
          .map((t) => {
            const matches = expanded.filter((w) => w.includes(t));
            if (matches.length) return matches;
            if (/^[^\s\p{Cc}]{1,4}$/u.test(t))
              return [
                t,
                t + t,
                ...expanded
                  .filter((w) => w.includes(t.toLowerCase()))
                  .slice(0, 10)
                  .map((w) => w.replace(t.toLowerCase(), () => t)),
              ];
            return [];
          })
          .filter((p) => p.length)
      : [];
  const source =
    s.dictionary === "English"
      ? seed === openingSeed && s.mode === "Time"
        ? common
        : everyday
      : s.dictionary === "English 1k"
        ? vocabulary
        : expanded;
  const available = s.mix !== "Off" && targets.length ? new Set<string>(source) : undefined;
  const mixPool = available ? targets.filter((w) => available.has(w)) : [];
  const output: string[] = [];
  const continuous = s.mode === "Time" || s.mode === "Zen";
  const count = continuous ? 105 : s.count;
  const review = new Map<number, string>();
  if (s.mode === "Adaptive" && recall.length) {
    // Leave space for transfer to unfamiliar words and normal typing rhythm.
    const stride = Math.max(4, Math.floor(count / Math.max(4, recall.length * 3)));
    for (let i = 1, slot = 0; i < count; i += stride, slot++) {
      const index = slot % 3 === 2 ? 0 : slot - Math.floor(slot / 3);
      const parts = recall[index % recall.length]!.split(" ");
      if (i + parts.length <= count)
        parts.forEach((word, j) => {
          review.set(i + j, word);
        });
    }
  }
  let sinceNumber = 0,
    sincePunctuation = 0;
  for (let i = 0; i < count; i++) {
    const pool =
      s.mode === "Adaptive" && pools.length && i % 4 !== 3
        ? pools[(i - Math.floor(i / 4)) % pools.length]!
        : source;
    let word = pick(pool);
    for (let n = 0; n < 8 && (output.slice(-8).includes(word) || review.get(i + 1) === word); n++)
      word = pick(pool);
    if (word === output.at(-1) || review.get(i + 1) === word) word = pick(source);
    if (continuous && s.mix !== "Off" && mixPool.length && rng() < Number.parseFloat(s.mix) / 100)
      word = pick(mixPool);
    if (review.has(i)) {
      word = review.get(i)!;
      if (s.numbers) sinceNumber++;
    } else if (s.numbers && (++sinceNumber >= 10 || (sinceNumber > 1 && rng() < 0.16))) {
      word = String(Math.floor(rng() * 1000));
      sinceNumber = 0;
    }
    if (s.capitals === "Title case") word = word[0]!.toUpperCase() + word.slice(1);
    if (s.capitals === "Mixed case") {
      const at = Math.floor(rng() * word.length);
      word = word.slice(0, at) + word[at]!.toUpperCase() + word.slice(at + 1);
    }
    if (s.symbols && i % 4 === 0 && !review.has(i)) word += symbols[Math.floor(rng() * symbols.length)];
    if (s.punctuation) {
      if (!i || /[.!?]$/.test(output[i - 1]!)) word = word[0]!.toUpperCase() + word.slice(1);
      if (s.symbols && i % 4 === 0 && !review.has(i)) {
        output.push(word);
        continue;
      }
      if (i === count - 1 && !continuous) word += ".";
      else if (
        !(review.has(i) && review.has(i + 1)) &&
        (++sincePunctuation >= 9 || (sincePunctuation > 1 && rng() < 0.24))
      ) {
        word += pick([",", ",", ".", "?", "!"]);
        sincePunctuation = 0;
      }
    }
    output.push(word);
  }
  if (s.numbers && !output.some((word) => /\d/.test(word))) {
    const i = Math.max(
      0,
      output.findIndex((_, index) => !review.has(index)),
    );
    output[i] = output[i]!.replace(/[a-z]+/i, String(Math.floor(rng() * 1000)));
  }
  return output.join(" ");
}
