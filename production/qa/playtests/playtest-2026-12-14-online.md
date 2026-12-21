# Playtest — 2026-12-14 (online, con amici)

**Tipo**: playtest online con persone vere: l'utente e 3 amici, ognuno da casa sua. Vale come
P-01, P-02 e P-03 del [QA plan](../qa-plan-vertical-slice-2026-12-13.md) (decisione
dell'utente 2026-12-14: "3 playtest online: fatto").
**Build**: 1.1.1 (https://vfansss.github.io/open-oca/), stanze sul server Cloudflare
**Dispositivi**: desktop (Chrome, Firefox, Edge), telefoni

## Partite

5–6 partite intere, in 3 o 4 giocatori, con e senza IA. Nessuna desincronizzazione; chi
è uscito ed è rientrato ha ritrovato il suo posto (M-03: "funziona molto bene, è bello").

## Che cosa hanno detto (riassunto, con le parole dei giocatori dove servono)

- **Tutto troppo veloce**, soprattutto online: "sembra che la partita vada avanti da sola",
  "devono essere dettati i tempi dei turni".
- **Non è chiaro di chi è il turno**, nemmeno quando è il proprio. La timeline aiuta ma non
  basta. Col tema chiaro il bordo del giocatore di turno ha pochissimo contrasto.
- **Non è chiaro che cosa succede** e che cosa ti succede su una casella: i messaggi in alto
  passano troppo in fretta.
- Proposta di un amico: un gesto sul telefono per tirare il dado.
- La mappa "è poco comprensibile". **Non accolto** dall'utente: la mappa va bene così.

## Che cosa hanno trovato

- Su Edge desktop musica e suoni non sono partiti; su Firefox sì (BUG-007).
- Chi resta nella lobby non vede la Modalità e il Ruleset che sceglie chi ospita finché la
  partita non parte (BUG-010).
- Se un altro giocatore risponde in fretta a una carta, sugli altri schermi la carta non si vede:
  spariscono solo le monete (BUG-008).
- Una carta mostrata a tutti: chi preme OK va avanti, chi non lo preme resta fermo sulla carta
  e poi recupera di colpo; il ritmo si rompe.
- Un ospite tornato alla lobby prima di chi ospita può premere "Alzati" o cambiare posto, ma
  non succede niente finché chi ospita non torna (BUG-009).
- In alcune carte Spazio e Invio non fanno niente (BUG-006: da rivedere con tutti i tasti).
- Su desktop i pulsanti della carta non stanno più nella carta, solo in basso a destra
  (BUG-011: la correzione per il telefono del 2026-12-14 valeva anche per il desktop).
- "Turbo ⚡⚡" diventa bianco e non si legge.

## Decisioni prese (utente, 2026-12-14)

- Un **diario degli eventi** a destra, al posto dei messaggi in alto, con i nomi nel colore del
  giocatore e quattro livelli (spento, contrasto alto, leggero, quasi trasparente).
- Accanto alle righe dei giocatori un segno **"TU"** e un gettone **"ORA"** che scorre.
- **Online**: una carta sparisce da sola dopo 7 secondi, uguale per tutti, senza "Avanti". Da
  riprovare: se non va, si torna indietro.
- **Conto alla rovescia** di 7 secondi prima di una partita online, con la Modalità e il Ruleset
  spiegati.
- Il pulsante "i" spiega la Modalità e il Ruleset e dice da quanto dura la partita.
- "Torna al focus" sul desktop in alto a sinistra della timeline.

## Non coperto

- Le domande fisse del QA plan (lo rigiocheresti? racconta un imprevisto) non sono state
  fatte per iscritto: il criterio del Pilastro 2 resta da confermare con l'utente.
