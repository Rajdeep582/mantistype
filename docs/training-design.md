# Practice expansion

## Research and decisions

| Reference | Observation | Design decision for mantistype |
| --- | --- | --- |
| [Monkeytype settings](https://dev.monkeytype.com/settings) | Expert checks submitted words, Master checks individual keys, and correction options operate at different granularities. The command line exposes settings. | Preserve Space skipping by default. Offer opt-in challenges and separate correction practice. Give the palette and Settings a common catalog. |
| [Keybr](https://github.com/aradzie/keybr.com) | Key-level timing guides lessons and a speed target gives practice a direction. | Keep the existing recency-weighted Adaptive engine. Add a target marker and exact missed-token practice in the current tab. |
| [TypingClub](https://www.typingclub.com/) and its [typing handbook](https://static.typingclub.com/m/edclubdocs/media/pdf/Grade6_Typing_Handbook.pdf) | Beginners learn finger placement and keyboard rows, then practice Shift. | Reuse the physical key map, let a beginner practice one row at a time and let experienced typists hide the legends. |
| [Typing.com tests](https://www.typing.com/student/tests) and [problem keys](https://support.typing.com/en/articles/13785089) | Longer tests and targeted practice both matter. | Offer custom lengths and keep timing and error analysis next to the practice actions. |
| [10FastFingers](https://10fastfingers.com/) | Custom sessions support different texts and durations. | Keep four common lengths visible. Accept exact values through Settings and commands. Provide optional repetition and shuffling for a custom passage. |

Settings, appearance and commands use the same values. Goals are optional and private to this browser. The home screen keeps the familiar practice toolbar. There are no preset collections, forced sign-ins for lessons or extra dashboards.

## Implementation sequence

1. **Compatibility.** Extend the validated settings schema with defaults for older local preferences and version 1 backups. Use the same mode list for test generation, reports, account filters and API validation. Keep ordinary test labels unchanged.
2. **Practice.** Add boundary rules to Session, generation to the corpus, and opt-in pacing to the existing stream. Keep physical keys, composition events, mobile input and corrections on one scoring path. Avoid React state updates on individual strokes.
3. **Navigation.** Use the existing focus boundary for a full-page Settings view. The lesson remains mounted and paused behind it. Both quick appearance and full Settings share controls. Shortcut descriptions, key handling and palette actions share one shortcut map.
4. **Feedback.** Keep original passages and missed tokens in memory for retry and focused practice. Send completed, eligible results through the existing account flow. Compare like formats in history. Exclude failed challenges from saves.
5. **Verification.** Check schema migration, rejection of invalid ranges, input ordering, difficulty boundaries, saved history, browser Back, mobile layouts and shortcut discovery. Run the existing performance and bundle gates alongside Chromium, Firefox and WebKit tests.

## Code map

- [Validated preferences](../src/settings.ts) and [control catalog](../src/components/preferences.ts)
- [Typing engine](../src/engine/session.ts), [passages](../src/engine/corpus.ts), [practice controller](../src/practice.ts) and [text rendering](../src/view/stream.ts)
- [Settings page](../src/components/SettingsPage.tsx), [shortcut map](../src/shortcuts.ts) and [palette](../src/components/Panels.tsx)
- [Training logic tests](../tests/unit/training.test.ts) and [browser scenarios](../tests/e2e/training.spec.ts)
- [User guide](practice-guide.md)
