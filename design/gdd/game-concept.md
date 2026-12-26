# Game Concept: open-oca

*Created: 2026-12-05*
*Status: Draft*

---

## Elevator Pitch

> Un gioco dell'oca in 3D da browser dove tiri il dado, attraversi un tabellone
> pieno di imprevisti e scelte, e arrivi per primo alla fine — da solo, contro
> l'AI o con gli amici da un semplice link. Ed è anche un motore: chiunque può
> caricare un proprio pack di mappe, regole, testi e modelli per farne la
> propria versione.

---

## Core Identity

| Aspect | Detail |
| ---- | ---- |
| **Genre** | Gioco da tavolo digitale (gioco dell'oca + elementi Monopoli) con elementi GDR leggeri; party game |
| **Platform** | Web: browser desktop, tablet, mobile (UI ridotta su mobile) |
| **Target Audience** | Gruppi di amici; vedi Target Player Profile |
| **Player Count** | Single-player, vs AI, co-op e versus online (P2P); spettatori |
| **Session Length** | Modalità classica: **5–10 minuti** a partita secondo i giocatori (decisione dell'utente 2026-12-07, dopo le prime partite: 2 giocatori 5 min; 6 giocatori in turbo 10 min). Un gioco dell'oca classico a 63 caselle non regge i 30 minuti, e va bene così. Le serate si allungano con più partite di fila; partite lunghe con una futura modalità GDR (storico: ~45 min, poi ~30 il 2026-12-06) |
| **Monetization** | Nessuna; asset `openoca` con licenza libera |
| **Estimated Scope** | Large (9–15 mesi per la visione completa, solo + assistenza AI) *(ipotesi)*; prototipo in giorni |
| **Comparable Titles** | For the King (stile visivo); gioco dell'oca e Monopoli (regole); party game da browser — vendite e numeri: not researched |

---

## Core Fantasy

Sei al tavolo con i tuoi amici, ma il tavolo è un piccolo mondo 3D vivo: ogni
lancio di dado può portarti in un imprevisto che diventa una storia da
raccontare, piena dei vostri riferimenti e delle vostre battute interne —
perché il tabellone, le regole e gli eventi li ha scelti uno di voi, l'oca
master.

---

## Unique Hook

È come un gioco dell'oca con gli amici, **e in più** ogni partita è un pack:
l'oca master carica da un link mappe, regole, imprevisti, modelli e musiche
fatti dal suo gruppo, e un regista globale orchestra il tutto come una
timeline di eventi visibile a tutti.

---

## Player Experience Analysis (MDA Framework)

### Target Aesthetics (What the player FEELS)

| Aesthetic | Priority | How We Deliver It |
| ---- | ---- | ---- |
| **Expression** | 1 | Pack personalizzati, regole dell'oca master, scelta del personaggio |
| **Fellowship** | 2 | Partite con amici da un link, imprevisti che coinvolgono tutti, spettatori |
| **Narrative** | 3 | Imprevisti con scelte e conseguenze; storie emergenti tra giocatori |
| **Submission** | 4 | Partite leggere, turni semplici, nessuna punizione che duri oltre la partita (la bancarotta può riportarti alla partenza: è una scena voluta) |
| **Sensation** | 5 | Diorama 3D pastello, luci, giorno/notte, musica scelta dall'oca master |
| **Discovery** | 6 | Caselle ed eventi sconosciuti, pack nuovi |
| **Fantasy** | 7 | Personaggio 3D scelto che si muove sul tabellone |
| **Challenge** | 8 | Scelte negli imprevisti, gestione attributi — volutamente secondaria |

### Key Dynamics (Emergent player behaviors)

- I giocatori commentano e ridono degli imprevisti degli altri.
- I gruppi creano pack con i propri riferimenti e se li passano tramite link.
- I giocatori soppesano rischio e premio nelle scelte degli imprevisti (nell'MVP i soldi; vita e fortuna dopo).
- Gli spettatori seguono la timeline e "tifano".

### Core Mechanics (Systems we build)

1. **Regista globale e loop a eventi**: global loop ordinato che esegue un local loop alla volta (player loop, eventi casuali, eventi del master), visualizzato in una timeline.
2. **Tabellone e caselle**: percorso numerato, dado configurabile, caselle avanza/retrocedi/ritira/attributo/imprevisto.
3. **Imprevisti e attributi**: eventi testuali o a scelta che modificano attributi delle entità (soldi, vita, fortuna, sfacciataggine…).
4. **Pack**: mappe, regole e contenuti caricati come dati (mai script), con override di un pack base.
5. **Multiplayer P2P**: eventi numerati coordinati da un regista (peer a interim o server dedicato headless), con riconnessione.

---

## Player Motivation Profile

### Primary Psychological Needs Served

| Need | How This Game Satisfies It | Strength |
| ---- | ---- | ---- |
| **Autonomy** | Scelte negli imprevisti; l'oca master decide regole e contenuti | Core |
| **Competence** | Gestire i rischi negli imprevisti; creare pack che funzionano | Supporting |
| **Relatedness** | Gioco con amici, riferimenti condivisi, spettatori | Core |

### Player Type Appeal (Bartle Taxonomy)

- [x] **Socializers** — How: partite tra amici da link, imprevisti condivisi (primario)
- [x] **Explorers** — How: scoprire caselle, eventi e pack nuovi
- [x] **Achievers** — How: arrivare primo (secondario; gli attributi non contano per la classifica)
- [ ] **Killers/Competitors** — How: versus esiste, ma senza ranked o competizione dura

Appeal aggiuntivo: **Creators** (Quantic Foundry) — chi costruisce pack e fa l'oca master.

### Flow State Design

- **Onboarding curve**: un'azione sola ("gira il dado") quando non c'è altro da fare; gli imprevisti si spiegano da soli nella loro card.
- **Difficulty scaling**: non c'è difficoltà crescente; la varietà viene dagli imprevisti e dalle regole dell'oca master.
- **Feedback clarity**: timeline che mostra cosa succede e cosa sta per succedere; card evidenziabili per ogni loop.
- **Recovery from failure**: perdere una partita costa circa mezz'ora, la map rotation riparte dopo 1 minuto.

---

## Core Loop

### Moment-to-Moment (30 seconds)
Tocca a te: tiri il dado (o fai l'azione disponibile), il tuo personaggio si
muove sul tabellone mentre la camera lo segue, atterri, e la casella scatena il
suo effetto — avanzare, retrocedere, ritirare, cambiare attributi o un
imprevisto con una scelta. Il piacere sta nell'attesa del risultato e nella
reazione del tavolo.

### Short-Term (5-15 minutes)
Un giro di player loop di tutti i giocatori, intervallato da eventi del regista
(casuali o dell'oca master). La timeline mostra cosa sta per succedere —
compresi eventi futuri come il countdown di fine partita — e crea il "vediamo
chi tocca dopo".

### Session-Level (30-120 minutes)
Una partita da 5–10 minuti (modalità classica) finisce quando si raggiunge l'obiettivo impostato
dall'oca master (arrivare alla fine, una percentuale di giocatori arrivati, un
countdown). Poi 1 minuto di pausa e il regista globale carica la mappa
successiva della map rotation. Punto di stop naturale: la fine di ogni partita.

### Long-Term Progression
Nessuna progressione persistente del giocatore nell'MVP. La crescita è nei
contenuti: nuovi pack, nuove mappe, nuove regole create dalla community e dal
proprio gruppo. Modalità endless (visione completa): il percorso ricomincia e
aggiunge qualcosa al giocatore o al gameloop.

### Retention Hooks
- **Curiosity**: nuovi pack e imprevisti da scoprire.
- **Investment**: i pack che il gruppo ha creato.
- **Social**: gli amici che mandano il link della partita.
- **Mastery**: secondario — scelte migliori negli imprevisti.

---

## Game Pillars

### Pillar 1: Un link, una partita
Si entra in partita da un link, senza account né installazioni.

*Design test*: tra una funzione in più e un passaggio in meno per arrivare al
tavolo, vince il passaggio in meno.

### Pillar 2: L'imprevisto fa la storia
Eventi e scelte creano momenti da raccontare tra amici.

*Design test*: tra una regola equilibrata e una che genera una scena divertente,
vince la scena.

### Pillar 3: Le regole vivono nei pack
Le regole di ogni partita in map rotation vengono dal map pack, o da un pack
derivato che ne sovrascrive un altro.

*Design test*: se una regola è nel codice invece che nei dati di un pack, va
spostata nei dati.

### Pillar 4: Leggero e bello ovunque
60 fps anche su mobile, stile pastello alla For the King.

*Design test*: se un effetto costa i 60 fps su mobile, si semplifica o si spegne
su mobile.

### Pillar 5: Il motore serve ogni versione
Se una versione derivata (compresa la nostra) ha bisogno di qualcosa, il motore
lo supporta in modo generico.

*Design test*: mai un caso speciale scritto per una versione; sempre una
capacità del motore attivata dai dati.

### Anti-Pillars (What This Game Is NOT)

- **NOT script nei pack**: i pack contengono solo dati (testi, modelli, audio, configurazioni); un link malevolo non deve poter eseguire codice nel browser altrui.
- **NOT un backend obbligatorio**: si gioca in P2P con un giocatore come regista a interim (coordina, non è fidato); un server dedicato headless (fidato) è opzionale.
- **NOT simulazione complessa**: elementi GDR leggeri sì (attributi, scelte, imprevisti), regole pesanti no — una partita resta sulla mezz'ora con pochi giocatori.
- **NOT pay-to-win**: nessuna monetizzazione che tolga contenuti; gli asset `openoca` restano liberi.

---

## Visual Identity Anchor

**Direzione: "Diorama pastello"** *(ipotesi dal testo dell'autore)* — un
tabellone da tavolo in miniatura in un piccolo mondo 3D, stile For the King.

**Regola visiva**: forme semplici e leggibili, colori pastello, luce calda che
racconta l'ora del giorno.

**Principi**:
1. *Poligoni pochi, silhouette chiara* — test: se un modello non si riconosce da lontano su mobile, si semplifica la forma, non si aggiunge dettaglio.
2. *La luce è il dettaglio* — test: tra una texture più ricca e una luce migliore (sole, lampioni, aura del giocatore), vince la luce.
3. *Il tabellone si legge sempre* — test: nessun asset decorativo copre le caselle o il percorso.

**Colore**: palette pastello saturata in modo moderato; ogni giocatore ha un
colore base che si ripete su pedina, timeline e card; la notte desatura e
raffredda la palette, le luci locali la riscaldano.

---

## Inspiration and References

| Reference | What We Take From It | What We Do Differently | Why It Matters |
| ---- | ---- | ---- | ---- |
| For the King | Stile visivo pastello, tabellone 3D, eventi a scelta | Niente combattimento tattico; gioco dell'oca | Lo stile funziona per un gioco da tavolo digitale |
| Gioco dell'oca | Percorso, dado, caselle speciali | Caselle configurabili, imprevisti GDR | Regole note a tutti, zero onboarding |
| Monopoli | Soldi, imprevisti, bancarotta | Più leggero, partite da 45 min | Tensione economica semplice |
| Dungeons & Dragons | Il master che decide le regole | L'oca master configura tramite pack, non improvvisa | Il gruppo si appropria del gioco |
| Map rotation degli FPS | Partite in sequenza automatica | Applicata a un gioco da tavolo | Si resta nel gruppo senza ricominciare |

**Non-game inspirations**: diorami e plastici; serate di giochi da tavolo tra amici.

---

## Target Player Profile

| Attribute | Detail |
| ---- | ---- |
| **Age range** | 16-40 *(ipotesi)* |
| **Gaming experience** | Casual / Mid-core |
| **Time availability** | Serate tra amici, sessioni da 45 minuti a 2 ore |
| **Platform preference** | Browser su PC, tablet, telefono |
| **Current games they play** | Party game online, giochi da tavolo digitali, For the King *(ipotesi)* |
| **What they're looking for** | Un gioco da fare insieme subito, personalizzabile con i propri riferimenti |
| **What would turn them away** | Account obbligatori, download, partite troppo lunghe, regole complesse |

---

## Technical Considerations

| Consideration | Assessment |
| ---- | ---- |
| **Recommended Engine** | Web: Vite 8.3.4 + TypeScript 7.0.2 + three.js 0.186.1 (già configurato) — gira da link su ogni dispositivo |
| **Key Technical Challenges** | P2P WebRTC attraverso NAT; 60 fps su mobile con luci; logica di gioco headless (senza three.js né DOM) per il server dedicato; formato dei pack con override e sicurezza solo-dati |
| **Art Style** | 3D stylized (low-poly pastello) |
| **Art Pipeline Complexity** | Medium-High (modelli generati con Meshy Pro + ottimizzazione per mobile) |
| **Audio Needs** | Moderate — musica di sottofondo scelta dall'oca master, pochi effetti |
| **Networking** | P2P (WebRTC, STUN/TURN) con regista a interim; server dedicato headless opzionale |
| **Content Volume** | Pack base: 1-3 mappe, ~30-60 caselle ciascuna, 20-40 imprevisti *(ipotesi)* |
| **Procedural Systems** | Nessuna generazione procedurale; casualità nel dado e negli eventi |

Struttura asset: solo `assets/openoca/` è ridistribuito con licenza libera; ogni
altro contenuto sotto `assets/` resta locale e appartiene a versioni derivate.

---

## Risks and Open Questions

### Design Risks
- Il tiro di dado può essere noioso se gli imprevisti non sono abbastanza frequenti e vari.
- La classica resta corta (5–10 minuti, decisione 2026-12-07); le partite lunghe arriveranno con una modalità GDR (più caselle ed elementi, attributi diversi per personaggio), dopo l'MVP.
- Troppa configurabilità può rendere difficile creare un pack bello.

### Technical Risks
- P2P WebRTC: con solo STUN alcune reti potrebbero non connettersi e servire un relay TURN — not researched.
- 60 fps su mobile con luci dinamiche e ciclo giorno/notte non è dimostrato.
- La logica di gioco deve restare separata dal rendering per girare headless.
- Un regista P2P non fidato può barare: accettabile tra amici, da dichiarare.
- Formato e versioni dei pack: compatibilità tra pack base e derivati.

### Market Risks
- Il mercato dei party game da browser e dei giochi da tavolo digitali è affollato — not researched.

### Scope Risks
- Due prodotti in uno (motore e gioco).
- Licenza degli asset generati con Meshy per la ridistribuzione libera — not researched; da verificare prima di pubblicare asset.
- Primo gioco dello sviluppatore, scope ampio.

### Open Questions
- Come un oca master "disegna" una mappa (editor fuori scope in questa fase) — da affrontare dopo l'MVP.
- Come si carica un pack: parametro nell'URL, file locale, altro — si decide in un ADR.
- Come funziona l'AI avversaria — semplice nell'MVP.
- Telecamere fisse e stacchi di intermezzo — da provare nel prototipo.

---

## MVP Definition

**Core hypothesis**: Gli imprevisti con scelte e gli attributi rendono una
partita al gioco dell'oca divertente (5–10 minuti nella classica, decisione 2026-12-07) e da rigiocare subito.

**Required for MVP**:
1. Regista globale e loop a eventi con timeline visibile.
2. Tabellone 3D con dado configurabile e caselle avanza/retrocedi/ritira/attributo/imprevisto.
3. Imprevisti con scelte e attributi (nell'MVP soldi e posizione).
4. Regole e contenuti caricati da un map pack locale (solo dati).
5. Condizioni di vittoria configurabili (fine percorso, percentuale arrivati, countdown).
6. Giocatori sullo stesso dispositivo + AI semplice; UI mobile ridotta.

**Explicitly NOT in MVP** (defer to later):
- Multiplayer P2P, riconnessione, spettatore.
- Resource pack da URL, map rotation.
- Server dedicato headless.
- Ciclo giorno/notte e modificatori.
- Modalità endless, stacchi di camera, editor di mappe.

### Scope Tiers (if budget/time shrinks)

| Tier | Content | Features | Timeline |
| ---- | ---- | ---- | ---- |
| **Prototype** | 1 mappa ~30 caselle, placeholder 3D | Dado, 4 tipi di casella, 1 imprevisto a scelta, timeline semplice, hotseat | giorni |
| **MVP** | 1 mappa + pack locale | Loop eventi completo, imprevisti, attributi, AI, UI mobile, vittoria configurabile | 1-2 mesi *(ipotesi)* |
| **v1** | 2-3 mappe, asset Meshy | P2P, riconnessione, spettatore, map rotation, pack da URL | 3-6 mesi *(ipotesi)* |
| **Full Vision** | Pack base completo + community | Giorno/notte, endless, camere di intermezzo, editor (il server headless è visione a lungo termine: utente, 2026-12-26) | 9-15 mesi *(ipotesi)* |

---

## Next Steps

- [ ] `/prototype` — il prototipo: gli imprevisti rendono il dado divertente?
- [ ] `/art-bible` — identità visiva dal Visual Identity Anchor
- [ ] `/design-review design/gdd/game-concept.md`
- [ ] `/map-systems` — sistemi, dipendenze, priorità
- [ ] `/design-system [sistema]` — una GDD per sistema
- [ ] `/create-architecture`, poi `/architecture-decision` (pack, rete, headless)
