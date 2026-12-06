# Epic: Pipeline degli asset e licenze

> **Layer**: Foundation
> **GDD**: design/gdd/asset-pipeline.md
> **Architecture Module**: `utils/resources` (caricamento), `tools/` (controlli), `assets/provenance.yaml`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories asset-pipeline`

## Overview

Ogni asset del pack base `openoca` deve avere una licenza che ne permetta la
ridistribuzione e una storia verificabile: chi l'ha fatto, con quale strumento,
quando. L'art bible (§8) fissa formati, nomi e orientamento; questo sistema fissa
il percorso dal file sorgente alla build e i controlli automatici sulla
provenienza. Le versioni derivate vivono in cartelle di `assets/` ignorate da git
e possono usare asset proprietari. I budget numerici (triangoli, peso) sono del
GDD 27; i limiti dei pack scaricati sono del GDD 3.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0002: Validatore dei pack | firme dei file e SVG su allowlist, controllati sui byte | MEDIUM |

ADR-0006 (rendering mobile: formato e compressione dei GLB) è da scrivere prima
delle storie sui modelli 3D.

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 7 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-asset-pipeline-??? | Provenienza e licenza per ogni asset del pack base | ❌ No ADR (processo, non un ADR) |
| TR-asset-pipeline-??? | Firme e SVG controllati sui byte | ADR-0002 ✅ |
| TR-asset-pipeline-??? | Formato e compressione dei modelli 3D | ❌ No ADR (ADR-0006 da scrivere) |

⚠️ Formato e compressione dei GLB non hanno un ADR Accepted.

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/asset-pipeline.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
