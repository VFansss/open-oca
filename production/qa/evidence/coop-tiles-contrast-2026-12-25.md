# GDD 35 AC-11: the contrast of the tile states

Measured by `tests/integration/coop.spec.ts` on its screenshots (reduced motion: stripes steady). The lowest
ratio over the clear tiles of each screen: the mark's light against its dark, and the better of the two
against the ground just outside the tile. Minimum: 3:1 (WCAG 2.2, 1.4.11).

| Theme | UI | Screen | State | Light/dark | Against the ground | Tiles |
|---|---|---|---|---|---|---|
| openoca | light | desktop | at_risk | 12.25 | 10.70 | 8 |
| openoca | light | desktop | gone | 13.04 | 10.88 | 4 |
| openoca | light | phone | at_risk | 12.01 | 10.48 | 6 |
| openoca | light | phone | gone | 12.98 | 10.40 | 2 |
| openoca | dark | desktop | at_risk | 12.25 | 4.29 | 8 |
| openoca | dark | desktop | gone | 11.65 | 3.98 | 4 |
| openoca | dark | phone | at_risk | 12.03 | 4.25 | 6 |
| openoca | dark | phone | gone | 12.54 | 4.40 | 2 |
| japan | light | desktop | at_risk | 12.25 | 5.88 | 8 |
| japan | light | desktop | gone | 13.04 | 6.16 | 4 |
| japan | light | phone | at_risk | 12.01 | 5.83 | 6 |
| japan | light | phone | gone | 12.99 | 6.42 | 2 |
| japan | dark | desktop | at_risk | 12.25 | 8.78 | 8 |
| japan | dark | desktop | gone | 11.67 | 10.21 | 4 |
| japan | dark | phone | at_risk | 12.03 | 8.99 | 6 |
| japan | dark | phone | gone | 12.54 | 11.30 | 2 |
| fantasy | light | desktop | at_risk | 12.25 | 7.91 | 8 |
| fantasy | light | desktop | gone | 11.14 | 6.96 | 4 |
| fantasy | light | phone | at_risk | 12.17 | 7.83 | 6 |
| fantasy | light | phone | gone | 12.96 | 8.10 | 2 |
| fantasy | dark | desktop | at_risk | 12.25 | 10.04 | 8 |
| fantasy | dark | desktop | gone | 11.30 | 10.04 | 4 |
| fantasy | dark | phone | at_risk | 12.17 | 10.92 | 6 |
| fantasy | dark | phone | gone | 13.55 | 11.78 | 2 |
| space | light | desktop | at_risk | 12.25 | 7.18 | 8 |
| space | light | desktop | gone | 11.13 | 6.39 | 4 |
| space | light | phone | at_risk | 12.14 | 7.17 | 6 |
| space | light | phone | gone | 12.96 | 7.43 | 2 |
| space | dark | desktop | at_risk | 12.27 | 10.67 | 8 |
| space | dark | desktop | gone | 11.31 | 10.49 | 4 |
| space | dark | phone | at_risk | 12.17 | 11.31 | 6 |
| space | dark | phone | gone | 13.45 | 12.17 | 2 |
| cyberpunk | light | desktop | at_risk | 12.25 | 10.42 | 8 |
| cyberpunk | light | desktop | gone | 11.14 | 9.23 | 4 |
| cyberpunk | light | phone | at_risk | 12.17 | 10.35 | 6 |
| cyberpunk | light | phone | gone | 13.03 | 10.74 | 2 |
| cyberpunk | dark | desktop | at_risk | 12.28 | 13.05 | 8 |
| cyberpunk | dark | desktop | gone | 11.58 | 11.80 | 4 |
| cyberpunk | dark | phone | at_risk | 12.28 | 13.13 | 6 |
| cyberpunk | dark | phone | gone | 13.86 | 13.64 | 2 |
| christmas | light | desktop | at_risk | 12.25 | 4.72 | 8 |
| christmas | light | desktop | gone | 13.02 | 4.93 | 4 |
| christmas | light | phone | at_risk | 12.01 | 4.66 | 6 |
| christmas | light | phone | gone | 13.06 | 5.17 | 2 |
| christmas | dark | desktop | at_risk | 12.25 | 7.72 | 8 |
| christmas | dark | desktop | gone | 11.63 | 9.07 | 4 |
| christmas | dark | phone | at_risk | 12.03 | 7.91 | 6 |
| christmas | dark | phone | gone | 12.54 | 10.13 | 2 |
| marina | light | desktop | at_risk | 12.25 | 4.64 | 8 |
| marina | light | desktop | gone | 13.16 | 4.71 | 4 |
| marina | light | phone | at_risk | 12.05 | 4.54 | 6 |
| marina | light | phone | gone | 13.19 | 4.47 | 2 |
| marina | dark | desktop | at_risk | 12.25 | 4.78 | 8 |
| marina | dark | desktop | gone | 11.74 | 6.94 | 4 |
| marina | dark | phone | at_risk | 12.03 | 5.05 | 6 |
| marina | dark | phone | gone | 12.46 | 7.98 | 2 |
| downtown | light | desktop | at_risk | 12.25 | 7.27 | 8 |
| downtown | light | desktop | gone | 13.14 | 7.66 | 4 |
| downtown | light | phone | at_risk | 12.05 | 7.22 | 6 |
| downtown | light | phone | gone | 12.97 | 7.97 | 2 |
| downtown | dark | desktop | at_risk | 12.25 | 9.94 | 8 |
| downtown | dark | desktop | gone | 11.63 | 11.14 | 4 |
| downtown | dark | phone | at_risk | 12.03 | 10.13 | 6 |
| downtown | dark | phone | gone | 12.56 | 12.33 | 2 |
| mountain | light | desktop | at_risk | 12.25 | 5.81 | 8 |
| mountain | light | desktop | gone | 13.02 | 6.07 | 4 |
| mountain | light | phone | at_risk | 12.01 | 5.74 | 6 |
| mountain | light | phone | gone | 12.94 | 6.31 | 2 |
| mountain | dark | desktop | at_risk | 12.25 | 8.39 | 8 |
| mountain | dark | desktop | gone | 11.56 | 9.99 | 4 |
| mountain | dark | phone | at_risk | 12.03 | 8.58 | 6 |
| mountain | dark | phone | gone | 12.54 | 11.20 | 2 |
