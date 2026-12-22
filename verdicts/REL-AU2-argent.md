BON

# Relecture AU2 — exactitude de l'argent et de la TVA

Branche relue : `claude/au2-coherence-argent` (commits 921198fb, b2b9388f) contre `origin/main`.
Code de la PR non modifié.

## Ce qui a été vérifié

- **Vigilance HT/TTC** (`src/features/apporteurs-reseau/commissions.ts:379-385`) : le cumul
  (`cumulVigilanceCents`) est en TTC ; la nouvelle commission y est désormais ajoutée en TTC par
  `totalTtcPieceCents`, même fonction que le cumul et la facturation. Montants en centimes entiers
  (arrondi de `computeTotauxFacture`) ; l'écart entre TTC(cumul) + TTC(nouvelle) et TTC(somme) est
  d'un centime au plus. Franchise ou régime nul : TTC = HT. Seul le STATUT (`due` /
  `en_attente_vigilance`) change : aucun montant facturé ni versé n'est touché
  (`montantCents` stocké reste le HT). `facturation.ts:412` (nouvelle = 0) et la console
  (`requetes-console.ts:327`) comparent le même cumul TTC au même seuil : cohérents.
- **Message « introuvable »** (`controle-registre.ts:155`) : exact. `entrepriseApporteurBloquee`
  ne bloque que sur `fermee` ; « introuvable » ne suspend ni commissions ni avenants, et
  l'autofacture reste bloquée par « SIREN introuvable au registre public » (`facturation.ts:901`).
- **Pages formation et session** : la mention passe par `regimeTvaDepuisConfig` ; une
  exonération ou une franchise saisie en configuration donne `assujetti` et aucune mention.
  TVA toujours facturée, aucune exonération écrite par ces pages.
- **Commentaire du verrou** (`tva.ts:104-111`) : conforme au code (aucun verrou dans
  `tauxTvaLigne` / `computeTotauxFacture`, ADR 0050 §3).
- **Rappels d'invitation** (`relecture-au-depart.ts:109-119`) : rang 1 et 2 relisent
  `equipe.rappels` au départ ; rang 0 et accord v2 inchangés. Pas d'effet sur l'argent.
- Autofactures et moteur de commission : aucun changement de calcul ; suites voisines vertes.

## Remarques (non bloquantes)

1. `src/server/qualiopi/documents/organisme.ts:156` (préexistant, hors diff) : la mention de TVA
   des PDF (ex. kit CPF) est lue avec `isRegimeTva(...) ? ... : REGIME_TVA_DEFAUT`, sans le
   verrou. Une exonération saisie en configuration y serait encore ÉCRITE. Correction proposée :
   `mentionTva(regimeTvaDepuisConfig(regimeConfig))`, et ajouter ce fichier à la liste de
   `tva-verrou-pages.spec.ts`. Idéalement dans ce lot, puisque le nouveau commentaire du verrou
   annonce « devis, factures, pages qui affichent la mention ».
2. `src/server/qualiopi/legal/tva.ts:160-171` : la doc de `regimeTvaDepuisConfig` parle encore
   du « verrou posé sur les trois portes d'USAGE », ce que le nouveau commentaire (l. 104-111)
   contredit. Correction proposée : réécrire ce paragraphe (un seul verrou, au point de création).
3. `commissions.ts:381` : le régime de la nouvelle commission est lu à `maintenant`, celui du
   cumul à `new Date()` (`commissions.ts:289`). Identiques en exécution normale ; ne divergent
   que si un appelant passe une date passée la veille d'un changement de régime. Correction
   proposée (facultative) : passer `maintenant` à `cumulVigilanceCents`.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `pnpm exec vitest run src/features/apporteurs-reseau src/server/qualiopi/legal
  src/server/email/__tests__/relecture-au-depart src/server/qualiopi/documents/templates/tva-mention.spec.tsx
  src/server/qualiopi/remuneration` : 601 fichiers, 8023 tests réussis, 3 ignorés, 6 à faire, 0 échec.
- Les 4 fichiers de test de la PR posés sur `origin/main` sans le correctif : 6 tests ÉCHOUENT
  (vigilance TTC, message « introuvable », 2 rappels, 2 pages TVA) — ils gardent bien le correctif.
- `NODE_OPTIONS=--max-old-space-size=12288 pnpm exec tsc --noEmit -p .` : 0 erreur.
