# Gunshi logo

The symbol is a _gunbai_ (軍配団扇), the war fan a commander raises to give a signal, carrying a terminal prompt. Gunshi (軍師) is the strategist who holds it.

A gunbai is a board on a shaft. The shaft passes through the board, shows a little above it, and becomes the handle below. The slots beside the shaft are how the symbol says that in one color.

## Files

The SVG files are the source of truth. The PNG and ICO files are exports of them.

| File                                                                | What it is                                       | Use it for                                                                                       |
| ------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `gunshi-symbol.svg`, `gunshi-symbol.png`                            | The symbol                                       | The default. Wherever the name is already written nearby                                         |
| `gunshi-symbol-mono.svg`, `gunshi-symbol-white.svg`                 | The symbol in one color, with the prompt cut out | Print in one color, or a colored background                                                      |
| `gunshi-icon.svg`, `gunshi-icon.png`, `-512.png`, `-192.png`        | The symbol on a dark tile                        | Avatars, app icons, social profiles, a photograph or a busy background                           |
| `gunshi-wordmark.svg`, `gunshi-wordmark-dark.svg`                   | The name                                         | Where the symbol is already shown                                                                |
| `gunshi-lockup-horizontal.svg`, `gunshi-lockup-horizontal-dark.svg` | The symbol and the name, side by side            | Headers, slides, sponsor lists                                                                   |
| `gunshi-lockup-vertical.svg`, `gunshi-lockup-vertical-dark.svg`     | The symbol above the name                        | Square spaces, stickers                                                                          |
| `favicon.svg`, `favicon.ico`, `favicon.png`, `apple-touch-icon.png` | The symbol redrawn for small sizes               | 16 to 32 px. No slots, a thicker shaft and prompt, shorter ends                                  |
| `og-image.png`                                                      | The social card, 2400 × 1260 (1200 × 630 at 2x)  | `og:image`, the social preview of the repository                                                 |
| `logo.png`                                                          | The symbol at 512 px                             | The root `README.md` points here, and the packages are published with that README. Keep the path |

A file whose name ends with `-dark` is for a dark background. The lockups are also exported as PNG.

The files of `legacy/` are the logo before v1.0. They are kept for reference, and nothing should use them.

The pictures in `design/` are the boards that the logo of v1.0 was reviewed on, kept as a record of the design.

## Colors

| Name         | Hex       | Where                                     |
| ------------ | --------- | ----------------------------------------- |
| Gunshi Green | `#1F9A55` | The gunbai                                |
| Ink          | `#111A15` | The name on a light background, the tile  |
| Paper        | `#FFFFFF` | The prompt, the name on a dark background |

Gunshi Green has a contrast of 3.6:1 against white and 5.2:1 against `#0D1117`, so the same green works on light and dark backgrounds. It is too light for body text on white.

## Construction

The symbol is drawn on a 512 × 512 canvas with a module of 4, symmetric about x = 256. Every curve is an arc or a cubic Bézier, and nothing is stroked.

| Part   | Measure                                                                                                                     |
| ------ | --------------------------------------------------------------------------------------------------------------------------- |
| Board  | 352 wide, 260 high, widest 112 below its top edge, narrower at the foot                                                     |
| Shaft  | 40 wide. It shows 28 above the board, and the handle is 104 long                                                            |
| Slots  | 36 wide on each side of the shaft, 52 deep at the top and 32 at the bottom                                                  |
| Prompt | A stroke of 36 with round ends, as wide as the slots. It is 200 wide and 124 high, at the middle of the height of the board |

## Name

The name is set in lower case in [Figtree](https://fonts.google.com/specimen/Figtree) ExtraBold (SIL Open Font License 1.1) and converted to outlines, so the files need no font.

## Usage

- Keep a clear space of at least twice the width of the shaft on every side.
- Use the files of `favicon` under 32 px, and the symbol from 32 px.
- Do not recolor the symbol, stretch it, rotate it, add an outline or a shadow, or redraw the prompt.
