import { code } from "../engine/corpus";
export const collections: Record<string, string> = {
  Technology:
    "latency protocol network software schema indexing register algorithm deployment pipeline syntax queue memory cache kernel firmware encryption storage compiler packet socket architecture interface recursion byte asynchronous variable server client browser database router backup checksum authentication testing validation thread process endpoint object array function version dependency boolean module container machine virtual upload download traffic throughput bandwidth buffer debugging runtime",
  Business:
    "forecast budget planning revenue expense schedule quarterly evaluation operations finance audit investment supply invoice margin contract portfolio customer marketing distribution accounting turnover purchase order payment ledger growth partnership dividend campaign meeting strategy agenda capital asset inventory payroll taxes pricing discount product summary proposal enterprise supplier retailer wholesale delivery balance receipt return policy service demand profit",
  Medical:
    "diagnosis prescription patient consultation infection treatment symptoms surgery immune clinical laboratory therapy emergency temperature chronic antibiotic physician recovery medicine assessment anatomy respiratory cardiovascular hospital clinic specialist examination appointment vaccine prevention nutrition circulation breathing pulse muscle joint nurse rehabilitation screening allergy pharmacy dosage blood pressure oxygen tissue bone fracture injury wound care records",
  Legal:
    "agreement defendant judgment plaintiff tribunal evidence appeal jurisdiction liability affidavit provision contract counsel court statute authority petition civil criminal hearing witness testimony legal consent settlement trial verdict damages defense complaint dispute regulation notice public order district record document oath clause legislation review mediation license property rights procedure attorney remedy",
  Academic:
    "hypothesis methodology literature citation bibliography analysis observation experiment correlation variable significance evidence conclusion publication research argument interpretation discussion comparison theory framework synthesis abstract results reference table sample methods laboratory survey statistics seminar thesis graduate library review chapter edition journal question dataset ethics measurement figure appendix field revision discipline education lecture transcript",
  "Common misspellings":
    "accommodate necessary occurrence receive separate definitely embarrass privilege rhythm pronunciation maintenance calendar business successful conscience tomorrow environment government beginning believe independent recommend stationery weird knowledge foreign restaurant achievement apparent argument awkward category colleague committee communicate competition convenient curiosity desperate different discipline experience familiar February forty guarantee immediately judgment leisure library lightning occasion parallel perseverance possession preferred questionnaire relevant",
  Spanish:
    "hola mundo estoy siempre cuando tiempo muchas gracias casa familia escuela trabajo comida libro amigos mañana ciudad nuevo noche porque pequeño aprender escribir rápido también corazón calle ventana puerta jardín perro gato agua cielo sol lluvia tarde gente plaza estación mesa silla música café viaje país historia pregunta respuesta entender estudiar caminar escuchar jugar amigo canción trabajar vivir hablar verdad",
  French:
    "bonjour monde toujours quand beaucoup merci maison travail école français apprendre écrire famille aujourd'hui temps livre ville enfant plaisir être avoir avec lumière même après année matin soir ciel soleil pluie eau jardin fenêtre porte rue amis histoire musique table chaise café voyage pays montagne mer rivière chemin lire aimer marcher chercher parler écouter comprendre connaître sourire demain facile garçon fille",
  German:
    "hallo welt immer wenn vielen dank arbeit schule familie lernen schreiben bücher stadt heute zeit leben menschen freund können straße größer schön über morgen auf wiedersehen fenster tür himmel sonne wasser regen garten abend freude haus musik lesen fragen antwort sprache reise bahnhof zug zeitung berg fluss freundschaft suchen gehen sehen hören wissen sprechen frühstück leicht schnell langsam glücklich zurück",
  Portuguese:
    "olá mundo sempre quando obrigado trabalho escola casa família aprender escrever hoje tempo cidade livro pessoas coração manhã você são também vida água música razão janela porta mesa cadeira rua céu sol chuva tarde noite dia criança amigo ler falar andar ouvir pensar estudar conhecer história viagem lugar caminho mar café pão estação praça pergunta resposta sonho gente bonito fácil feliz",
  Italian:
    "ciao mondo sempre quando grazie lavoro scuola casa famiglia imparare scrivere oggi tempo città libro persone cuore mattina perché così molto bene anche notte giornata amore finestra porta tavolo sedia strada cielo sole pioggia sera giorno bambino amico leggere parlare camminare ascoltare pensare studiare conoscere storia viaggio paese percorso mare acqua musica caffè pane stazione domanda risposta sogno gente felice",
  Hindi:
    "नमस्ते भारत समय सुबह परिवार पुस्तक लेखन घर विद्यालय शहर आज अच्छा जीवन मित्र भाषा संगीत अभ्यास दुनिया पानी काम शब्द विचार सीखना पढ़ना लिखना आसान कहानी दिन रात शाम नदी पेड़ धरती आकाश हवा धूप बारिश रास्ता गाँव सवाल जवाब खाना खेल बच्चा फूल पत्ता स्कूल सड़क दुकान बाज़ार चाय कमरा यात्रा सुंदर खुशी पत्र किताब अनुभव रंग नई आशा ध्यान वाक्य",
  "Japanese · Romaji":
    "konnichiwa arigatou gozaimasu sekai gakusei nihongo benkyou shimasu watashi anata ashita kyou tomodachi hon gakkou ame yama mizu sora umi kokoro tanoshii yoru yasashii asa hiru ban ie densha eki michi kuruma kawa ki hana mori tabemono yasai kudamono neko inu tori taberu nomu miru yomu kaku kiku asobu iku kuru hanasu namae kazoku shigoto otoko onna koen kurai hayai",
};
// Curated exercises are intentionally different in structure, not just identifier names.
export const snippets: Record<string, string[]> = {
  ...code,
  ...{
    Go: [
      'if err != nil {\n    return fmt.Errorf("open: %w", err)\n}',
      'for i, name := range users {\n    fmt.Printf("%d: %s\\n", i, name)\n}',
      "counts := make(map[string]int)\nfor _, word := range words {\n    counts[word]++\n}",
      "func square(n int) int { return n * n }",
      "defer file.Close()",
      "type Point struct {\n    X, Y float64\n}",
    ],
    SQL: [
      "SELECT region, SUM(amount) AS total\nFROM sales GROUP BY region;",
      "SELECT DISTINCT city FROM shops ORDER BY city;",
      "WITH recent AS (SELECT * FROM orders WHERE paid = 1)\nSELECT COUNT(*) FROM recent;",
      "INSERT INTO tags (id, label) VALUES (1, 'new');",
      "SELECT a.name, b.title FROM authors a\nJOIN books b ON b.author_id = a.id;",
      "SELECT price FROM items WHERE price BETWEEN 5 AND 10;",
    ],
    HTML: [
      "<header><h1>Reading room</h1></header>",
      '<label for="email">Email</label>\n<input id="email" type="email" required>',
      "<main>\n  <p>Ready to type?</p>\n</main>",
      "<details><summary>Help</summary>Press Enter.</details>",
      '<audio controls src="birds.ogg"></audio>',
      '<a href="#top">Back to top</a>',
    ],
    CSS: [
      ".grid {\n  display: grid;\n  gap: 1rem;\n}",
      "@media (width < 40rem) {\n  nav { flex-wrap: wrap; }\n}",
      "button:focus-visible { outline: 2px solid currentColor; }",
      "#reader { max-width: 64ch; margin-inline: auto; }",
      "input:invalid { border-color: #d55; }",
      ":root { --size: clamp(16px, 3vw, 28px); }",
    ],
    JSON: [
      '{"active": true, "roles": ["author", "reader"]}',
      '{"lat": 51.5, "lng": -0.12}',
      '{\n  "error": null,\n  "data": []\n}',
      '[{"id": 1}, {"id": 2}]',
      '{"settings":{"mode":"Time","seconds":30}}',
      '{"message":"Line one\\nLine two"}',
    ],
    YAML: [
      "name: local\nport: 8080",
      "jobs:\n  build:\n    steps:\n      - run: npm test",
      "colors: [blue, purple, gold]",
      "notes: |\n  Saturday\n  Meet at noon",
      "version: 2\nactive: true",
      "books:\n  - title: Wind\n    pages: 83",
    ],
    Markdown: [
      "## First steps\n\nStart on the **home row**.",
      "[Index](#index) · [FAQ](#faq)",
      "- [x] Read\n- [ ] Practice",
      "> Keep a steady pace.",
      "Use `Array.from()` to copy an iterable.",
      "| Name | Count |\n| --- | ---: |\n| Keys | 12 |",
    ],
    "C#": [
      'var names = new List<string> { "Ava", "Sam" };',
      "public record Point(int X, int Y);",
      "foreach (var item in cart)\n{\n    total += item.Price;\n}",
      "var ids = users.Select(u => u.Id).ToArray();",
      'Console.WriteLine($"Total: {total:C}");',
      "static bool IsEven(int n) => n % 2 == 0;",
    ],
    PHP: [
      "$name = trim($input);",
      'foreach ($items as $key => $value) {\n    echo $key, ": ", $value;\n}',
      "function square(int $n): int {\n    return $n * $n;\n}",
      "$user = ['id' => 4, 'active' => true];",
      "$title = $page['title'] ?? 'Home';",
      "echo json_encode($items, JSON_PRETTY_PRINT);",
    ],
    Swift: [
      "let odds = (1...9).filter { $0 % 2 == 1 }",
      "guard let id = user.id else { return }",
      "enum State { case idle, running, finished }",
      'for name in names {\n    print("Hello, \\(name)")\n}',
      "let point = (x: 3, y: 5)",
      "func double(_ n: Int) -> Int { n * 2 }",
    ],
    Kotlin: [
      "val squares = (1..8).map { it * it }",
      "data class Item(val id: Int, val name: String)",
      'val display = label ?: "Unknown"',
      "fun area(w: Int, h: Int) = w * h",
      'for (i in 1..5) println("Round $i")',
      "when (state) {\n    0 -> start()\n    else -> stop()\n}",
    ],
    Regex: [
      "^[a-z][a-z0-9_-]{2,23}$",
      "\\b(?:blue|green)\\b",
      "^(\\d{4})-(\\d{2})-(\\d{2})$",
      "\\s*[,;]\\s*",
      "(?<name>\\w+)=(?<value>[^&]+)",
      "\\d+(?:\\.\\d+)?",
    ],
    Git: [
      "git status --short",
      "git log --oneline --graph -10",
      "git diff --stat HEAD",
      "git branch --show-current",
      "git show HEAD:README.md",
      'git ls-files -- "*.ts"',
    ],
    Vim: [
      ":set number relativenumber",
      ":%s/\\s\\+$//e",
      ":vimgrep /TODO/g **/*.ts",
      ":set expandtab shiftwidth=4",
      ":help motion.txt",
      ":vertical split README.md",
    ],
    "Symbol pairs": [
      "() [] {} <>",
      "!== === => ?? ?.",
      "&& || ! ~ ^",
      "/* */ // # @ $",
      "-= += *= /= %=",
      '{ "key": [1, 2] }',
    ],
  },
};
export const sourceFiles: Record<string, string> = {
  "C · counts": `#include <stdio.h>

int main(void) {
    int ch;
    int lines = 0;
    while ((ch = getchar()) != EOF) {
        if (ch == '\\n') {
            ++lines;
        }
    }
    printf("%d\\n", lines);
    return 0;
}`,
  "C++ · median": `#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> times{41, 28, 32, 44, 29};
    std::sort(times.begin(), times.end());
    std::cout << times[times.size() / 2] << '\\n';
}`,
  "Java · totals": `public class Totals {
    public static void main(String[] args) {
        int[] values = {3, 5, 8, 13};
        int total = 0;
        for (int value : values) {
            total += value;
        }
        System.out.println("Total: " + total);
    }
}`,
  "Rust · letters": `use std::collections::BTreeMap;

fn main() {
    let mut counts = BTreeMap::new();
    for ch in "mantistype".chars() {
        *counts.entry(ch).or_insert(0) += 1;
    }
    for (ch, count) in counts {
        println!("{ch}: {count}");
    }
}`,
  "TypeScript · pace": `type Trial = {
  correct: number;
  elapsedMs: number;
};

function pace(trial: Trial): number {
  if (trial.elapsedMs <= 0) return 0;
  return (trial.correct * 12000) / trial.elapsedMs;
}

const score = pace({ correct: 125, elapsedMs: 30000 });
console.log(score.toFixed(1));`,
  "Bash · filenames": `#!/usr/bin/env bash
set -eu

for file in ./*.txt; do
  [ -f "$file" ] || continue
  words=$(wc -w < "$file")
  printf '%s: %s words\\n' "$file" "$words"
done`,
  "Python · ledger": `from collections import defaultdict


def parse_entry(line):
    name, amount = line.strip().split(",")
    return name.strip(), int(amount)


def entries(lines):
    for line in lines:
        if line.strip():
            yield parse_entry(line)


def balances(lines):
    totals = defaultdict(int)
    for name, amount in entries(lines):
        totals[name] += amount
    return dict(totals)


def by_value(item):
    name, amount = item
    return (-amount, name)


def display(totals):
    for name, amount in sorted(totals.items(), key=by_value):
        print(f"{name}: {amount}")


def main():
    lines = [
        "North,14",
        "East,9",
        "North,-4",
        "West,7",
    ]
    totals = balances(lines)
    display(totals)
    print("Total:", sum(totals.values()))


if __name__ == "__main__":
    main()`,
  "JavaScript · itinerary": `const stops = [
  { name: "Lake", distance: 2 },
  { name: "Pines", distance: 5 },
  { name: "Peak", distance: 7 },
];

function duration(distance, speed) {
  if (speed <= 0) {
    throw new Error("Choose a positive speed");
  }
  return Math.ceil(distance / speed * 60);
}

function schedule(route, speed) {
  let minutes = 0;
  const result = [];

  for (const stop of route) {
    minutes += duration(stop.distance, speed);
    result.push({
      name: stop.name,
      arrival: minutes,
    });
  }

  return result;
}

function format(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = String(minutes % 60).padStart(2, "0");
  return hours + ":" + rest;
}

function printRoute(route) {
  for (const stop of route) {
    console.log(format(stop.arrival), stop.name);
  }
}

printRoute(schedule(stops, 4));`,
};
