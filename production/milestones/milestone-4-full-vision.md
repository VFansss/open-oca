# Milestone: 4 — Full Vision

> **Stato**: IN CORSO dal 2026-12-27, ramo `feature/full-vision`. Ripianificata con l'utente lo stesso giorno; le voci **da decidere** sono in fondo alla checklist.

## Quando è finita

Quando l'utente decide che qui non c'è più niente da fare (decisione dell'utente 2026-12-27).
Quello che resta va in "Nice to have": si segna e non si realizza. Nessuna data.
Si lavora per caselle, senza sprint né storie.

## Obiettivo

Il gioco nella sua versione definitiva: interfaccia rivista, modelli 3D ad alta qualità per chi li
vuole, pack della community da caricare con un link.

## Checklist

`[x]` fatto · `[~]` in parte · `[ ]` da fare · `[-]` tolto con una decisione scritta.

### Grafica
- [x] **(Claude)** Diagnosi dell'interfaccia con Impeccable: elenco dei problemi in ordine d'importanza, senza toccare il codice
- [x] **(tu)** Scelta della direzione: menu classico con gli stessi pulsanti, vestito da scatola di gioco da tavolo (2026-12-27)
- [x] **(Claude)** Menu principale come scatola, con la foto del tavolo fatta dal gioco (GDD 22 regola 5)
- [x] **(tu)** Il menu convince: resta la scatola, scelta tra quattro versioni provate sul telefono (2026-12-27)
- [x] **(Claude)** "Indietro" in alto a sinistra e "Avanti"/"Gioca" in basso a destra, sempre in vista, in scelta modalità e lobby (GDD 31 AC-33)
- [x] **(Claude)** Lo stesso "Indietro" in alto a sinistra nella stanza online dell'ospite e in quella sopra la partita (2026-12-28)
- [x] **(tu)** Aspetto della scelta modalità: l'elenco che si apre, tra quattro prove (2026-12-27)
- [x] **(Claude)** Scelta modalità come elenco che si apre, con le foto dei tavoli scattate dal gioco, e lobby rinnovata nello stesso stile (GDD 31 regola 1b, AC-20–22, AC-34)
- [x] **(tu)** Scelta modalità e lobby nuove provate sul Nord 2: fluide, le foto arrivano in un paio di secondi (2026-12-28)
- [x] **(Claude)** Opzioni, Crediti, Carica un pack, Gioca online, Stanze pubbliche e sfide con la stessa cornice: Indietro in alto a sinistra, il passo avanti in basso a destra (GDD 22 regola 5h; richiesta dell'utente 2026-12-28)
- [ ] **(tu)** Gli altri menu nel nuovo stile convincono sul telefono
- [x] **(Claude)** Dalla stessa prova: Corsa notturna dalle 17:00 alle 23:30 in 4 minuti (comincia di giorno); sul telefono il messaggio di una casella dice sotto cosa fa (GDD 21 regola 7)
- [ ] **(Claude)** Direzione applicata alle parti comuni (caratteri, spazi, pulsanti, pannelli, carte), sui nove temi, di giorno e di notte
- [ ] **(Claude)** Rifinitura finale, quando il resto è dentro
- [x] **(Claude)** Stacchi di camera al rallentatore nei momenti forti, con l'opzione Mai / Raramente / Spesso, di partenza "Raramente" (GDD 18 regola 10; decisione dell'utente 2026-12-27)
- [ ] **(tu)** Le inquadrature convincono in partita, su telefono
- [x] **(Claude)** Conto alla rovescia di 5 secondi con le regole prima di ogni partita, anche in locale (GDD 22 regola 5g; richiesta dell'utente 2026-12-27)
- [x] **(Claude)** Schermata di caricamento con nome del gioco, barra e "Riprova"; la musica si scarica dopo, così prima del menu passano 0,6 MB invece di 15,4 (GDD 22 regola 2, GDD 27 regola 6; richiesta dell'utente 2026-12-28)
- [ ] **(tu)** L'avvio convince sul telefono, con la rete mobile

### Modelli 3D ad alta qualità
Un'opzione della Grafica, da accendere e spegnere: accesa, i modelli fatti con Meshy prendono il
posto di quelli disegnati via codice; spenta, resta il gioco di oggi (decisione dell'utente 2026-12-27).
- [ ] **(Claude)** Licenza: leggere i termini di Meshy per il piano a pagamento e scriverla nella provenienza, prima del primo modello nel repository
- [ ] **(Claude)** Prova su un solo tema: pedine, segnaposto, dado e scenario; triangoli, texture, peso e aspetto
- [ ] **(tu)** La prova convince a occhio e resta fluida sul Nord 2 e sul Retroid
- [ ] **(Claude)** I modelli si scaricano solo a opzione accesa, fuori dalla pagina
- [ ] **(Claude)** Gli altri temi, fin dove arrivano i crediti; dove manca un modello resta quello via codice

### Pack della community
- [x] Un pack si crea, si valida e si carica da un file
- [ ] Un pack si carica da un link (`?pack=…`, pack-loading AC-11)
- [ ] I pack caricati si ritrovano alla visita dopo, sullo stesso dispositivo

### Contenuti
- [x] Mappe e imprevisti: bastano così, cinque tabelloni e nove temi (utente, 2026-12-27)
- [x] Quiz: va bene così (utente, 2026-12-27)
- [x] **(Claude)** Effetti sonori: i suoni scelti dall'utente dai pacchetti gratuiti di Kenney (CC0), più alcuni creati via codice; ringraziamenti nei Crediti, nel README e in `CREDITS.md` (2026-12-27)
- [ ] **(tu)** I suoni convincono in partita, su telefono
- [x] **(Claude)** Quattro playlist con temi a caso: Giro completo, Coop bonanza, Partite brevi, Amici mai (2026-12-27)
- [x] **(Claude)** Coop più svelta: la carta "Il tuo turno" degli altri passa in fretta, una partita dura meno della metà (2026-12-27)
- [x] **(Claude)** Una vittoria di squadra dà la 🏆 a tutta la squadra, nei risultati e nella lobby (GDD 35 regola 25; richiesta dell'utente 2026-12-28)
- [x] **(Claude)** Tana della volpe: i Rovi fermano il prossimo attacco della volpe invece di dare Rabbia, bilanciamento rimisurato; la Rabbia non suona più come monete (GDD 35 regola 6b, GDD 36; richiesta dell'utente 2026-12-28)
- [x] **(Claude)** Stagno: il contadino può distrarre la volpe, che salta il prossimo attacco (GDD 35 regole 6b e 27; richiesta dell'utente 2026-12-28)
- [ ] **(tu)** I Rovi che fermano la volpe convincono in partita

### Codice
- [x] **(Claude)** Il regista diviso in parti (QQ-09), senza cambiare una partita: 792 partite di confronto identiche prima e dopo (2026-12-27)

### Controlli automatici
- [x] **(Claude)** A ogni pull request anche i test del server e 15 test del browser (`npm run test:ci`), che bloccano la pubblicazione (2026-12-27)
- [-] I test che usano gli strumenti di Cloudflare: fuori dalla CI, si lanciano a mano prima di ripubblicare il server (utente, 2026-12-27)
- [x] **(Claude)** Verdi anche su GitHub, sulla pull request #12 (2026-12-27)

### Chiusura
- [ ] Controllo di sicurezza, licenze e crediti
- [ ] README aggiornato: versione, modalità, schermate
- [ ] Pulizia degli screenshot di prova nel repository (da concordare)
- [ ] `/release-checklist` e `/gate-check`
- [ ] Nessun bug S1 o S2 aperto
- [ ] **(tu)** Il sì finale

### Da decidere (tu)
- [x] Test del server e del browser nella CI: sì (utente, 2026-12-27)

### Tolti (decisioni dell'utente)
- [-] La serata con gli amici come condizione o fonte di feedback: non ci sarà a breve (2026-12-27)
- [-] Altre misure di fluidità sul Nord 2 e sul Retroid Pocket 6: il gioco è fluido, detto dall'utente (2026-12-27)
- [-] Prova su iPhone e con un lettore di schermo (2026-12-27)
- [-] Oca master che lancia eventi, sistema 29 (2026-12-26)
- [-] Server dedicato che fa da regista (2026-12-26)

## Budget per i modelli ad alta qualità

Misurato il 2026-12-27: partita con 3 IA, 412×800, massimo su 600 passi, ombre comprese.

| | Oggi, tema più pesante | Limite (GDD 27) |
|---|---|---|
| Triangoli | 37.426 (Marina); il più leggero 9.590 (pastello) | 150.000 |
| Draw call | 32 | 200 |
| Peso prima del menu sul web (gzip) | 0,6 MB, senza musica (2026-12-28) | 3 MB |

Il limite più stretto sarà la memoria delle texture (64 MB): i modelli di un tema devono dividersi poche texture.
Crediti Meshy: 2397. Un modello da gioco con texture costa 20 crediti, 29 con l'immagine di partenza:
circa 80 modelli, tentativi falliti compresi.

## Nice to have

Idee segnate, da non realizzare in questa milestone.

- A lungo termine: modalità endless, sistema 15 (utente, 2026-12-27: è una modalità in più, ora non serve). Prima vuole una ADR sulle partite lunghe: chi entra a metà riceve tutta la partita in un messaggio, e oltre 256 kB il server chiude la stanza
- Editor di mappe
- Server dedicato headless (GDD 6, ADR-0003, ADR-0013)
- Domande e imprevisti del quiz propri di ogni tema, piume sulla pedina (GDD 34)
- Elenco di pack consigliati (GDD 3)

## Rischi

| Rischio | Impatto | Che cosa facciamo |
|---|---|---|
| I modelli Meshy hanno stili diversi fra loro | Alto | un tema di prova, con immagini di partenza coerenti con l'art bible, prima degli altri |
| Troppe texture per la memoria di un telefono | Medio | texture condivise e misura sul tema di prova; l'opzione si spegne |
| La licenza non permette la ridistribuzione libera | Alto | si verifica prima del primo modello nel repository |
| Un difetto del server o del browser sfugge alla CI | Medio | quei test si lanciano a mano, finché l'utente non decide |
| Il divertimento (Pilastro 2) resta senza prova con gli amici | — | accettato dall'utente (2026-12-27) |
