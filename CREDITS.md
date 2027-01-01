# Crediti

open-oca usa opere di altri autori, che ringraziamo. Le stesse informazioni sono
in gioco, in "Crediti & Readme", e per ogni file in
[`assets/provenance.yaml`](assets/provenance.yaml).

## Colonna sonora

Quasi tutte le tracce sono in pubblico dominio (CC0 1.0): si possono usare senza
obblighi, e le accreditiamo lo stesso, perché è giusto. Tre chiedono di citare
l'autore, come facciamo qui e in gioco, anche a chi ridistribuisce il pack:
Deck the Halls di Dizzy Crow e Mountain Peak di tcarisland sono sotto
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Market on the Sea di
Jonathan Shaw sotto [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) e
la licenza della sua raccolta (vedi le note sotto).

I file sono nel pack `openoca` tutti in MP3 (per compatibilità anche con
Safari/iOS), partendo dalle sorgenti originali ad alta qualità e livellati
attorno a -16 LUFS:

- Town Theme RPG: abbassata di 2,5 dB (da -13 a -15,5 LUFS) perché suonava più
  forte delle altre.
- Orient Peace Valley: alzata di 9,8 dB (da -25,8 a -16,0 LUFS) e convertita in
  MP3 (`libmp3lame -q:a 6`).
- Deck the Halls, Weltherrscher Theme 1, Market on the Sea, Urban Theme,
  Mountain Peak e OMW to beat the big bad: convertite in MP3
  (`libmp3lame -q:a 7`, ~85–100 kbit/s VBR); Urban Theme abbassata di 4 dB,
  Mountain Peak di 5,2 dB e OMW to beat the big bad ricampionata a 48 kHz,
  alzata di 1,9 dB (con limiter a -1 dBTP) e tagliata sull'attacco ripetuto
  (`0:02,06–3:54,05`, con 50 ms di crossfade al punto di giunzione) per togliere
  il conteggio iniziale e il fade-out finale e renderla loopabile senza stacchi.
  Note, tempi e arrangiamento sono quelli originali.

| Tema | Traccia | Artista | Album | Licenza | Pagina | Download originale |
|---|---|---|---|---|---|---|
| Diorama pastello | Town Theme RPG | cynicmusic (The Cynic Project) | Pixelsphere OST | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/town-theme-rpg](https://opengameart.org/content/town-theme-rpg) | [TownTheme.mp3](https://opengameart.org/sites/default/files/TownTheme.mp3) |
| Neon cyberpunk | The Rush | Thomas Bruno (tebruno99) | NaveOSS: Untitled | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/the-rush](https://opengameart.org/content/the-rush) | [The Rush_2.mp3](https://opengameart.org/sites/default/files/The%20Rush_2.mp3) |
| Fantasy oscuro | Dark Forest Theme | cynicmusic (The Cynic Project) | Pixelsphere OST | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/dark-forest-theme](https://opengameart.org/content/dark-forest-theme) | [GameMusic_ForestTheme_24_0.mp3](https://opengameart.org/sites/default/files/GameMusic_ForestTheme_24_0.mp3) |
| Carta di riso | Orient Peace Valley | Tozan | — | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/orient-peace-valley](https://opengameart.org/content/orient-peace-valley) | [orien1_0.ogg](https://opengameart.org/sites/default/files/orien1_0.ogg) |
| Natale sulla neve | Deck the Halls (Christmas Song) | Dizzy Crow | — | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [opengameart.org/content/deck-the-halls-christmas-song-203](https://opengameart.org/content/deck-the-halls-christmas-song-203) | [Deck the Halls_0.ogg](https://opengameart.org/sites/default/files/Deck%20the%20Halls_0.ogg) |
| Spazio profondo | Weltherrscher Theme 1 | YD | — | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/weltherrscher](https://opengameart.org/content/weltherrscher) | [WeltHerrschererTheme1.zip](https://opengameart.org/sites/default/files/WeltHerrschererTheme1.zip) |
| Marina | Market on the Sea | Jonathan Shaw (InspectorJ) | RPG Orchestral Essentials | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | [opengameart.org/content/market-on-the-sea-rpg-orchestral-essentials-village-music](https://opengameart.org/content/market-on-the-sea-rpg-orchestral-essentials-village-music) | [market_on_the_sea_mp3.zip](https://opengameart.org/sites/default/files/market_on_the_sea_mp3.zip) |
| Downtown | Urban Theme | MintoDog | — | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/urban-theme](https://opengameart.org/content/urban-theme) | [urban_theme_bpm115.ogg](https://opengameart.org/sites/default/files/urban_theme_bpm115_0.ogg) |
| Città di montagna | Mountain Peak | tcarisland | The Nine Lives of Er The Cat | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [opengameart.org/content/mountain-peak](https://opengameart.org/content/mountain-peak) | [mountain_peak.mp3](https://opengameart.org/sites/default/files/mountain_peak_0.mp3) |
| Sol y Socarrat | OMW to beat the big bad | glitchart (Fupi, outer123, Santiago Sánchez) | — | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [opengameart.org/content/omw-to-beat-the-big-bad-fupi-vs-outer123-vs-santiago-sánchez](https://opengameart.org/content/omw-to-beat-the-big-bad-fupi-vs-outer123-vs-santiago-s%C3%A1nchez) | [omw-to-beat-the-big-badmix_0.ogg](https://opengameart.org/sites/default/files/omw-to-beat-the-big-badmix_0.ogg) |

Note degli autori:

- **cynicmusic** chiede, se possibile, di citare
  "The Cynic Project / cynicmusic.com / pixelsphere.org".
  Lo facciamo volentieri: [cynicmusic.com](https://cynicmusic.com) ·
  [pixelsphere.org](https://pixelsphere.org).
- **Thomas Bruno** chiede di lasciare intatti i tag ID3: il file è quello originale.
- **Tozan**: "Credit optional". Lo diamo comunque.
- **YD**: dallo zip originale è usato solo `WeltHerrschererTheme1.ogg` (il progetto LMMS `.mmpz` resta fuori).
- **Jonathan Shaw** chiede, nella pagina e nella licenza della raccolta
  (EULA del 2 maggio 2019, nello zip originale), questa attribuzione:
  "Market on the Sea" Composed by Jonathan Shaw ([www.jshaw.co.uk](https://www.jshaw.co.uk)).
  In gioco la traccia è accreditata a "Jonathan Shaw (www.jshaw.co.uk)".
  Raccolta: [jshaw.co.uk/rpg-orchestral-essentials](https://www.jshaw.co.uk/rpg-orchestral-essentials).
- **MintoDog**: CC0, "This music is loopable".
- **tcarisland**: "Use it for whatever you like"; licenza CC BY 4.0, quindi lo citiamo.
- **glitchart**: CC0; mashup di *OMW to beat the big bad* (Fupi, CC0), *Journey to eternity* (outer123, CC0) e *Flamenco samples* (Santiago Sánchez Cifuentes, CC0).

## Effetti sonori

Grazie a **Kenney** ([kenney.nl](https://kenney.nl)): dadi, gettoni, carte, monete, pulsanti e suoni
del quiz vengono da due delle sue raccolte, che regala in pubblico dominio
([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Non chiede di essere citato: lo
facciamo volentieri. Chi vuole sostenerlo trova le raccolte complete su
[itch.io](https://kenney.itch.io/kenney-game-assets) e
[Steam](https://store.steampowered.com/app/4059160/Kenney_Game_Assets_Allin1/).

| Raccolta | Suoni usati nel gioco | Pagina | Download originale |
|---|---|---|---|
| Casino Audio 1.1 | dado (3), passo della pedina (3), imprevisto, guadagno, carta giocata (2) | [opengameart.org/content/54-casino-sound-effects-cards-dice-chips](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips) | [kenney_casino-audio.zip](https://opengameart.org/sites/default/files/kenney_casino-audio.zip) |
| Interface Sounds 1.0 | casella speciale, perdita, domanda, risposta giusta e sbagliata, pulsanti, chi entra | [opengameart.org/content/interface-sounds](https://opengameart.org/content/interface-sounds) | [kenney_interfaceSounds.zip](https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip) |

I file sono convertiti in mono e portati allo stesso volume (`tools/sounds.mjs`). Lo squillo
d'inizio, i colpi al boss, l'arrivo al traguardo, la fanfara e la musichetta della sconfitta sono
nostri, creati via codice dallo stesso script (CC0 1.0).

## Carattere

Il menu principale è scritto in **Nunito**, di The Nunito Project Authors
([github.com/googlefonts/nunito](https://github.com/googlefonts/nunito)), licenza
[SIL OFL 1.1](https://openfontlicense.org): il testo è in `assets/openoca/fonts/OFL-nunito.txt`.

## Software

Fatto con [three.js](https://threejs.org) (MIT) e [Vite](https://vite.dev) (MIT).
