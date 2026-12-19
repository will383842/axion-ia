b54421fcffdce3172732453e7710645dd20b3ab8 BON AVEC RÉSERVES

# PR 4116 — l'équipe note un appel au client (non branchée), relecture du delta e8aaa40e..b54421fc

Tête relue : `b54421fc` (branche `claude/console-noter-appel`). Anciens verdicts : `verdict/4116` (constats 1 à 7) et
`verdict/4116-opus` (réserves 1 à 3, remarques). Le delta compte un commit propre (`b54421fc`, 5 fichiers) et une fusion
de la base `rgpd-journal-appels` (`cf039343`, sans conflit, aucun fichier en commun avec la PR, schéma inchangé).
Règle décidée, appliquée ici : corriger la DERNIÈRE ligne recalcule l'état de rappel ; une demande écartée n'est
jamais rouverte. Rien n'est atteignable tant que l'écran n'est pas branché (aucune page n'importe `FormulaireAppel`).

## Constats des anciens verdicts

| Constat | État | Où |
| --- | --- | --- |
| Impasse après un conflit (`verdict/4116` 1) | **Traité** : le refus rend la vraie dernière ligne, l'écran la reprend, saisie et clé gardées. Voir réserve A | `appel-equipe.ts:435`, `:394-407` ; `FormulaireAppel.tsx:82-96` |
| Opposition impossible sur une demande déjà écartée (`4116` 2, opus R1) | **Traité** : l'opposition se pose dès qu'une ligne « opposition » est au journal, quel que soit le motif d'écart ; le motif d'origine n'est jamais écrasé et la trace le nomme en code fermé ; « Réessayer » réussit. Prouvé sur Postgres | `appel-equipe.ts:313-335`, `:458-472` |
| Double envoi après succès (`4116` 3, opus R2) | **Traité** : saisie vidée, nouvelle clé, nouvelle dernière ligne, bouton éteint jusqu'à une nouvelle saisie | `FormulaireAppel.tsx:82-95`, bouton `disabled={enCours \|\| !modifie}` |
| Longueur du résumé (CRLF) (`4116` 4) | **Traité** : `\r\n` normalisé avant la mesure et avant l'écriture | `appel-equipe.ts:238` |
| Accessibilité (`4116` 5) | **Traité** : erreurs en `role="alert"`, focus sur le champ en cause ou sur le message, `aria-invalid`, `aria-required` sur le souhait, `min` du jour sur la date, message « aujourd'hui ou un jour à venir » | `FormulaireAppel.tsx:46-51`, `:101-103`, `:201`, `:232-238` |
| Droit d'accès (`4116` 6) | **À tenir au branchement**, comme demandé (aucune page branchée) | — |
| Correction sans effet sur la demande (opus R3) | **Traité selon la règle décidée** : seule la dernière ligne recalcule `rappelAxion*` (joint / pas joint) et « rien » passe sans suite ; demande sans suite ou sortie de campagne jamais rouverte ; une correction ne pose jamais d'opposition (refusée en saisie) | `appel-equipe.ts:515-596`, `:563-579` |
| Erreur inattendue sans trace (opus, remarque) | **Traité** : code d'erreur seul au journal technique, jamais message ni saisie | `appel-equipe.ts:403-405` |
| Note sur une demande effacée (opus, remarque) | **Traité** : refus `demande_effacee` pour toute saisie et toute correction, sous verrou | `appel-equipe.ts:342-361` |
| P2002 de clé d'envoi rendu « déjà corrigé » ; `apporteur_id` recopié (opus, remarques) | Inchangés, toujours sans effet pratique aujourd'hui | — |

## Réserves (à lever avant le branchement, ne bloquent pas la fusion)

### A — après un conflit, l'écran ne montre pas la ligne qui a changé

- `FormulaireAppel.tsx:95` reprend la vraie dernière ligne, mais rien ne relit le journal affiché : le refus
  « conflit » n'appelle pas `revalider` et le formulaire ne fait pas `router.refresh()`. Le message dit « relisez-le »,
  alors que le journal à l'écran est l'ancien ; un second clic passe sans que l'administrateur ait vu la ligne
  ajoutée par l'autre.
- Correctif : sur un refus « conflit », `router.refresh()` côté formulaire (l'état local et la saisie restent), ou
  `d.revalider(...)` dans le chemin du refus.

### B — la correction ne filtre pas l'auteur de la ligne

- `appel-equipe.ts:545-551` accepte toute ligne de la demande, et la « dernière ligne » (`:555-559`) est cherchée
  parmi toutes. Le journal est commun (colonne `auteur`, lignes de l'apporteur prévues par le lot « appel réel »).
  Une fois ces lignes écrites, l'équipe pourrait corriger une ligne de l'apporteur et, si c'est la dernière, changer
  l'état du rappel d'Axion-IA.com (`rappelAxion*`) d'après un appel qui n'est pas le sien ; et une ligne de
  l'apporteur venue après empêcherait le recalcul d'une correction de l'équipe.
- Correctif : refuser la correction d'une ligne dont `auteur !== "societe"`, et chercher la dernière ligne avec
  `auteur: "societe"` ; ou faire trancher par Will ce que « dernière ligne » veut dire quand les deux auteurs écrivent.

## Ce qui bloque la fusion

- Rien.

## Ce qui peut attendre (avant le branchement)

- A et B ci-dessus ; la garde d'accès commune à la fiche (`verdict/4116` 6).
- Nit : correction avec souhait « opposition » rendue en `saisie_invalide` (« Vérifiez les champs ») ; un message dédié
  serait plus clair.

## Tests réellement joués (tête `b54421fc`)

- `prisma generate` ; `prisma migrate deploy` sur un Postgres 16 local jetable (pgvector) : OK.
- Vitest : `appel-equipe.spec.ts` + `src/components/admin/collaborateurs` : 14 fichiers, 133 tests verts.
- Intégration `tests/integration/equipe/appel-equipe-simultane.spec.ts` avec `APPEL_TEST_DATABASE_URL` : 5 tests verts
  (même clé, conflit, opposition sur demande déjà écartée, correction de la dernière ligne, conflit qui rend la vraie
  dernière ligne). Sans cette variable, le fichier saute en entier.
- Non joué : `tsc` sur cette tête, Gate B.
