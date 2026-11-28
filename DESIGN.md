# Design

World: **Khadi & indigo**. Undyed handloom cotton, neel (indigo) dye, haldi (turmeric) and manjistha (madder). A calm, warm, distinctly Indian working surface for a hospital bedside: never a blue-and-white clinic template, never playful, never a dashboard costume.

Seed: seed:cd877ae27616aefd (direction, operate). Build path: code.

## What the world lends (and nothing more)
- **Palette:** cotton ground, indigo shell, turmeric for focus, madder only for urgent, leaf green for success.
- **Type:** Mukta (Ek Type, Indian foundry; Latin + Devanagari) and Mukta Malar (Latin + Tamil), self-hosted via @fontsource so it works offline.
- **Density:** patient-facing areas are sparse and huge; the nurse panel is compact and scannable.
- **Signature move:** threads. Conversation is woven: nurse turns are indigo threads, patient turns turmeric, urgent madder. On the patient screen a turmeric shuttle thread runs along the highlighted card to show the blink-selection timer. On the nurse panel each exchange is a woven row.

Layout, navigation and controls stay standard web: top tab bar, cards for answers, native selects, inputs, switches and buttons.

## Tokens (src/styles.css)
| Token | Day | Night | Use |
|---|---|---|---|
| `--ground` | #F4EFE4 | #12162E | page |
| `--raised` | #FBF8F1 | #1B2142 | cards, panels |
| `--sunken` | #EAE3D3 | #0D1124 | wells, inputs |
| `--line` | #DCD3BF | #2E3765 | hairlines |
| `--ink` | #1E1B16 | #F1ECE0 | primary text |
| `--ink-2` | #4A4439 | #C9C3B4 | secondary text |
| `--ink-3` | #6B6352 | #9C97B8 | muted (AA on ground) |
| `--indigo` | #1F2A5C | #8E9BE0 | shell, primary actions, nurse thread |
| `--turmeric` | #D99A1B | #E9B24A | focus, patient thread, scan shuttle |
| `--madder` | #B13A2D | #F07A68 | urgent only |
| `--leaf` | #3E7A4C | #7CC28A | spoken / success |

## States
Never colour alone: confirmed = solid thread, unconfirmed = dashed thread, urgent = doubled madder thread plus the word "Urgent". Focus rings are 3px turmeric with a 2px offset.

## Motion
One authored moment: the scan shuttle (linear fill across the lit card over the 2 s scan step). Everything else is a short exponential ease-out (160-220 ms). `prefers-reduced-motion` removes the shuttle animation and keeps a static progress mark.

## Rules
- English headline first on every answer card; the patient's own language below, smaller, in its native script.
- Patient-facing text is at least 22 px; answer headlines 34-40 px.
- No kicker labels above headings, no gradient text, no emoji icons (lucide-react only), no side-stripe borders.
