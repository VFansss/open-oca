# GDD 35 AC-11: the contrast of the tile states

Measured by `tests/integration/coop.spec.ts` on its screenshots (reduced motion: stripes steady). The lowest
ratio over the clear tiles of each screen: the mark's light against its dark, and the better of the two
against the ground just outside the tile. Minimum: 3:1 (WCAG 2.2, 1.4.11).

| Theme | UI | Screen | State | Light/dark | Against the ground | Tiles |
|---|---|---|---|---|---|---|
| openoca | light | desktop | at_risk | 11.53 | 10.50 | 11 |
| openoca | light | desktop | gone | 16.40 | 11.05 | 1 |
| openoca | light | phone | at_risk | 9.91 | 9.85 | 7 |
| openoca | light | phone | gone | 15.04 | 10.51 | 1 |
| openoca | dark | desktop | at_risk | 11.53 | 4.04 | 11 |
| openoca | dark | desktop | gone | 16.40 | 5.56 | 1 |
| openoca | dark | phone | at_risk | 9.67 | 3.56 | 7 |
| openoca | dark | phone | gone | 15.19 | 5.27 | 1 |
| japan | light | desktop | at_risk | 11.53 | 5.54 | 11 |
| japan | light | desktop | gone | 16.40 | 7.63 | 1 |
| japan | light | phone | at_risk | 9.42 | 4.88 | 7 |
| japan | light | phone | gone | 15.04 | 7.35 | 1 |
| japan | dark | desktop | at_risk | 11.53 | 7.87 | 11 |
| japan | dark | desktop | gone | 16.40 | 14.29 | 1 |
| japan | dark | phone | at_risk | 9.67 | 7.70 | 7 |
| japan | dark | phone | gone | 15.19 | 13.53 | 1 |
| fantasy | light | desktop | at_risk | 11.53 | 7.44 | 11 |
| fantasy | light | desktop | gone | 16.25 | 10.16 | 1 |
| fantasy | light | phone | at_risk | 10.14 | 6.84 | 7 |
| fantasy | light | phone | gone | 15.26 | 9.53 | 1 |
| fantasy | dark | desktop | at_risk | 11.53 | 10.03 | 11 |
| fantasy | dark | desktop | gone | 16.94 | 14.76 | 1 |
| fantasy | dark | phone | at_risk | 10.49 | 9.41 | 7 |
| fantasy | dark | phone | gone | 15.87 | 13.86 | 1 |
| space | light | desktop | at_risk | 12.25 | 7.17 | 11 |
| space | light | desktop | gone | 16.25 | 9.32 | 1 |
| space | light | phone | at_risk | 10.32 | 6.22 | 7 |
| space | light | phone | gone | 15.35 | 8.81 | 1 |
| space | dark | desktop | at_risk | 12.25 | 9.80 | 11 |
| space | dark | desktop | gone | 16.95 | 15.34 | 1 |
| space | dark | phone | at_risk | 10.62 | 9.64 | 7 |
| space | dark | phone | gone | 15.89 | 14.43 | 1 |
| cyberpunk | light | desktop | at_risk | 11.53 | 9.80 | 11 |
| cyberpunk | light | desktop | gone | 16.33 | 13.41 | 1 |
| cyberpunk | light | phone | at_risk | 10.36 | 9.03 | 7 |
| cyberpunk | light | phone | gone | 15.35 | 12.59 | 1 |
| cyberpunk | dark | desktop | at_risk | 12.08 | 12.23 | 11 |
| cyberpunk | dark | desktop | gone | 16.93 | 15.92 | 1 |
| cyberpunk | dark | phone | at_risk | 10.71 | 11.31 | 7 |
| cyberpunk | dark | phone | gone | 15.99 | 15.08 | 1 |
| christmas | light | desktop | at_risk | 11.53 | 4.44 | 11 |
| christmas | light | desktop | gone | 16.40 | 6.11 | 1 |
| christmas | light | phone | at_risk | 9.44 | 3.91 | 7 |
| christmas | light | phone | gone | 15.04 | 5.89 | 1 |
| christmas | dark | desktop | at_risk | 11.53 | 6.88 | 11 |
| christmas | dark | desktop | gone | 16.40 | 12.82 | 1 |
| christmas | dark | phone | at_risk | 9.67 | 6.71 | 7 |
| christmas | dark | phone | gone | 15.19 | 12.14 | 1 |
| marina | light | desktop | at_risk | 11.53 | 4.61 | 11 |
| marina | light | desktop | gone | 16.40 | 4.79 | 1 |
| marina | light | phone | at_risk | 9.33 | 4.27 | 7 |
| marina | light | phone | gone | 15.04 | 4.55 | 1 |
| marina | dark | desktop | at_risk | 11.53 | 4.15 | 11 |
| marina | dark | desktop | gone | 16.40 | 10.05 | 1 |
| marina | dark | phone | at_risk | 9.67 | 3.88 | 7 |
| marina | dark | phone | gone | 15.19 | 9.52 | 1 |
| downtown | light | desktop | at_risk | 11.53 | 6.84 | 11 |
| downtown | light | desktop | gone | 16.40 | 9.41 | 1 |
| downtown | light | phone | at_risk | 9.33 | 6.03 | 7 |
| downtown | light | phone | gone | 15.04 | 9.08 | 1 |
| downtown | dark | desktop | at_risk | 11.53 | 9.04 | 11 |
| downtown | dark | desktop | gone | 16.40 | 15.59 | 1 |
| downtown | dark | phone | at_risk | 9.82 | 8.91 | 7 |
| downtown | dark | phone | gone | 15.19 | 14.76 | 1 |
| mountain | light | desktop | at_risk | 11.53 | 5.47 | 11 |
| mountain | light | desktop | gone | 16.40 | 7.53 | 1 |
| mountain | light | phone | at_risk | 9.44 | 4.82 | 7 |
| mountain | light | phone | gone | 15.07 | 7.26 | 1 |
| mountain | dark | desktop | at_risk | 11.53 | 7.36 | 11 |
| mountain | dark | desktop | gone | 16.40 | 14.06 | 1 |
| mountain | dark | phone | at_risk | 9.67 | 7.24 | 7 |
| mountain | dark | phone | gone | 15.28 | 13.32 | 1 |
