# Relecture finale de la PR #4132 — gestes de l'apporteur (prendre, essayer, contact)

**Verdict : BON AVEC RÉSERVES.** Le moteur fait ce qu'on lui demande, sur un vrai Postgres. Deux points sont à régler **avant de le brancher** : la minute de la limite (réserve 1) et un commentaire faux sur le verrou (réserve 2).

**Tête relue : `fbfe12453c`** (branche `claude/appel-gestes`), comparée à `origin/main` (`91ac058460`). Relecture seule : je n'ai rien modifié dans la PR.

## Ce qui tient (lu, puis joué sur Postgres 16)

| Point demandé                                                          | Où                                                                                                                     | Résultat                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transaction Serializable relancée, heure lue DANS la fonction relancée | `src/server/equipe/demandes/appel-gestes.ts:265-270`                                                                   | Oui. Prouvé par le test R1 (voir plus bas) : la limite passe entre deux tentatives → `trop_tard`.                                                                                                                                                       |
| Verrou de la demande en première requête                               | `appel-gestes.ts:268` (`verrouillerDemande`, SIREN trié puis demande)                                                  | Oui, première requête. Voir la réserve 2 sur ce que ce verrou garantit vraiment.                                                                                                                                                                        |
| Tout lu avec `tx`                                                      | `appel-gestes.ts` en entier                                                                                            | Oui dans le moteur. Une seule lecture annexe passe ailleurs, voir la réserve 3.                                                                                                                                                                         |
| Aucun e-mail ni job dans la transaction                                | `appel-gestes.ts:179-208`, `279`                                                                                       | Traces et alerte vont dans `apres`. Cette liste est vidée à chaque relance (`:267`) et jouée seulement après le commit. Aucun `enqueue`.                                                                                                                |
| P2002 distingué                                                        | `appel-gestes.ts:288-290`, `option-appel.ts:135-159`                                                                   | L'index d'option donne `deja_prise` (la prise seulement). La clé d'envoi relance un tour, et le rejeu retrouve la ligne. Tout autre P2002 → `indisponible`.                                                                                             |
| Prise : aucune présentation                                            | `appel-gestes.ts:383-404`                                                                                              | Seule la demande est écrite. Testé (`count = 0`).                                                                                                                                                                                                       |
| Deux prises simultanées = une seule                                    | test `:213`                                                                                                            | Oui, et l'autre reçoit `deja_prise` sans nom. Vrai aussi sans SIREN, grâce à l'index (test `:837`).                                                                                                                                                     |
| 2e essai strictement après la première fin ; 2 essais au plus          | `appel-gestes.ts:483-489`, `prolongationApresEssai`                                                                    | Oui (comparaison à la minute, voir réserve 1). Le 3e essai est refusé `essais_epuises`.                                                                                                                                                                 |
| Contact : réservation 60 jours                                         | `appel-gestes.ts:563-614`                                                                                              | `recueAt = declareAt` ; ligne `rendez_vous` à `finReservation` (60 jours) quand la règle le veut. Sinon c'est la réservation provisoire de 60 jours, calculée depuis `recueAt`, comme dans `presentations.ts`.                                          |
| Présentation existante liée sans changer ses dates                     | `appel-gestes.ts:714-716`                                                                                              | Oui. Mutation « redater » tuée.                                                                                                                                                                                                                         |
| À l'heure exacte ou après = trop tard                                  | `:348`, `:474`, `:676`                                                                                                 | Oui, comparaison à la milliseconde (`<=`). Le contact tardif laisse une ligne `non_retenue` seule.                                                                                                                                                      |
| Geste sur la demande d'un autre apporteur                              | `appel-gestes.ts:327`                                                                                                  | Même refus que pour une demande absente, pour les trois gestes, et rien n'est écrit.                                                                                                                                                                    |
| Interrupteurs éteints = aucun effet                                    | —                                                                                                                      | Le moteur n'est importé par aucune page ni action. L'espace garde `GESTES_INDISPONIBLES` (`demandes/appel/gestes.ts`). Les gardes ajoutées (`optionAppelOccupe`) ne lisent que des lignes `appel_v4`, et aucune n'existe tant que le régime est éteint. |
| Ancien régime inchangé                                                 | `occupation.ts`, `garde-occupation.ts`, `entreprise-libre.ts`, `reponse-presentation.ts`, `prise-en-charge-societe.ts` | Seuls ajouts : la lecture d'option (vide hors `appel_v4`), le passage du client `tx` aux lectures annexes, et `prendreEnChargeDansTx` (même corps qu'avant ; `enregistreeAt` vaut `maintenant` par défaut).                                             |

## Réserves

### 1. La minute de la limite n'est pas traitée de la même façon à l'écran et dans le moteur (à régler avant le branchement)

- Moteur, `appel-gestes.ts:488` : 2e essai accepté seulement si `minute(faitAt) > minute(gardeJusquAt)`. Avec une limite à 18 h 00 min 00 s, un essai noté à 18 h 00 min 20 s est **refusé** (`essai_trop_tot`), et le test `:692` le veut ainsi.
- Écran, `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-vue.ts:145-146` : le lien « 2e essai » s'ouvre dès `m >= finInitiale`, **à la milliseconde**.
- Action, `appel-actions.ts:89` : « maintenant » envoie l'heure exacte, secondes comprises.
- Vue, `appel-vue.ts:275-277` : le refus `essai_trop_tot` ne s'affiche que dans l'état `premier_avant`. Or l'écran est déjà en `premier_apres` : le refus est **avalé**, sans aucun message.

Conséquence : pendant la minute qui suit la limite (jusqu'à 59 s), l'apporteur voit le bouton, clique, et rien ne se passe. Même effet s'il tape à la main l'heure de la limite, par exemple « 18:00 ».

Correctif proposé : aligner l'écran sur le moteur (la règle du moteur est testée et voulue).

```ts
// appel-vue.ts
const debutSecond = finInitiale ? Math.floor(finInitiale.getTime() / 60_000) * 60_000 + 60_000 : null;
const premierApres = essai && appel.prolongations === 1 && debutSecond !== null && m >= debutSecond;
// et pour le refus :
case "essai_trop_tot":
  return (v.essai === "premier_avant" || v.essai === "premier_apres") && v.finInitiale
    ? alerte(TEXTES_APPEL.refus.essaiTropTot(v.finInitiale)) : null;
```

Ajouter un test de vue : limite 18:00:00, maintenant 18:00:20 → lien fermé ; 18:01:00 → lien ouvert.

La limite de l'option elle-même (prise, essai tardif, contact tardif) est cohérente : écran `m >= fin` et moteur `fin <= maintenant`, tous deux à la milliseconde.

### 2. Le verrou en première requête ne donne pas une vue fraîche (commentaire faux, coût en relances)

`option-appel.ts:106` et `appel-gestes.ts:8-10` disent que poser le verrou en première requête suffit. Mesuré sur Postgres (test R2) : l'instantané Serializable est pris **au début** de `SELECT pg_advisory_xact_lock(...)`, donc **avant** l'attente du verrou. Un geste qui attend lit l'état d'avant, échoue en 40001 puis est relancé : 2 transactions mesurées pour un seul geste. Le résultat reste juste, grâce à la relance. `prise-en-charge-societe.ts:118-121` le dit déjà correctement.

Limite : avec 4 essais (`ESSAIS_SERIALISATION`), un 5e geste concurrent sur le même SIREN finit en `conflit`. C'est rare.

Correctif : corriger les deux commentaires (« le verrou sérialise ; la relance rattrape l'instantané ancien »). Aucun changement de code n'est nécessaire.

### 3. Une lecture hors `tx` reste dans la garde d'occupation

`src/features/apporteurs-reseau/occupation.ts:176-177` (`perimetreOccupeParPresentation`) : `lireReservations(manquantes…)` lit par le client global, alors que la prise et le contact l'appellent DANS leur transaction. Le défaut existait déjà sur `main`, mais la PR a corrigé exactement la même ligne dans `garde-occupation.ts:31-36` et pas ici.

Correctif : passer `clientReservations(db)` en second argument.

### 4. Trous de tests (le code est juste, mais rien ne le garde)

Trois mutations survivent :

- **M1** : heure figée avant la relance. Elle survit parce que le test 40P01 (`:460`) garde une horloge fixe. Test proposé : le premier tour fait son travail puis lève P2034 ; l'horloge rend « limite − 1 s » puis « limite + 1 s » ; attendu `trop_tard` et 0 prolongation. Je l'ai écrit et joué : vert sur la PR, rouge avec M1.
- **M2** : sans `verrouillerDemande`. Elle survit parce que l'index et la relance Serializable suffisent dans les tests actuels. C'est attendu (réserve 2), mais il n'existe aucun test du verrou lui-même.
- **M7** : sans le `continue` sur P2002 de la clé d'envoi. Elle survit parce qu'en Serializable deux insertions concurrentes de la même clé donnent un 40001, pas un P2002. Joué (test R3) : trois envois simultanés de la même clé donnent 1 ligne, 1 prolongation et trois réponses positives (dont deux `deja`). Le chemin P2002 est donc presque inatteignable. Le garder ne coûte rien.

### 5. Détails (non bloquants)

- `appel-gestes.ts:346` : une nouvelle prise sur une demande déjà passée au contact (ou à un état final) rend `{ ok: true, fait: "pris", deja: true }`. C'est sans danger, mais l'écran affichera « déjà noté ».
- `appel-gestes.ts:660-661` : les contrôles de date (`faitAt`, `suiteAt`) passent avant le contrôle « trop tard ». Un contact tardif avec une date incohérente rend donc `saisie`, et aucune ligne `non_retenue` n'est écrite.
- `appel-gestes.ts:356` : une prise avec SIRET mais sans SIREN ne contrôle pas les présentations (seul l'index arrête une autre option). `enregistrer.ts` tire toujours le SIREN du SIRET, donc le cas est théorique.

## Conflits avec la PR #4139 (`claude/appel-echeance`, tête `c60bee7789`)

Il y a 10 fichiers communs. Ils viennent tous des fondations, que les deux branches portent dans deux versions : #4132 a la plus récente (`1261716257`), #4139 l'ancienne (`559f040e71`) plus son ajout `HORS_REGIME_APPEL`.

Fusion d'essai faite sur `main` (#4132 d'abord, puis #4139) :

1. **Un conflit affiché** dans `src/features/apporteurs-reseau/prise-en-charge-societe.ts`, au commentaire de `prendreEnChargeDansTx` (vers les lignes 135-146). Garder le texte de #4132 (« Deux heures, jamais confondues… »). Il dit la même chose que celui de #4139, en plus complet.
2. **Un conflit muet dans le même fichier** : la fusion automatique garde **deux** `const enregistreeAt = options.enregistreeAt ?? maintenant;`, une en tête de fonction (#4132) et une juste avant `priseEnChargeSociete.create` (#4139). La compilation échoue (variable redéclarée). Garder seulement celle du haut.
3. Les 9 autres fichiers fusionnent seuls. `option-appel.ts` garde `HORS_REGIME_APPEL` de #4139 ; `serialisation.ts` et `entreprise-libre.ts` sont identiques des deux côtés.

Après cette résolution : `tsc --noEmit` ne rend aucune erreur. Sur Postgres réel, `appel-gestes-postgres`, `option-appel-postgres` et `echeance-appel-postgres` passent (59 sur 59). En unitaire, `option-appel`, `option-appel-branchements`, `echeance-appel`, `echeance-appel-ecrivains` et `prise-en-charge-societe*` passent aussi (59 sur 59).

Si #4139 est fusionnée la première, le même conflit apparaît sur #4132, avec la même résolution. La PR #4145 part de `claude/appel-echeance` : elle portera la même ancienne version et rencontrera le même conflit face à #4132.

## Ce qui a été joué

Environnement : Postgres 16 + pgvector, `prisma migrate deploy` sur une base locale jetable, `NODE_OPTIONS=--max-old-space-size=13000`, `pnpm install`, `prisma generate`.

- `appel-gestes-postgres.spec.ts` + `option-appel-postgres.spec.ts` : 41 sur 41. `option-appel.spec.ts` + `option-appel-branchements.spec.ts` : 25 sur 25.
- Prettier et ESLint sur les fichiers touchés : propres.
- Mutations sur vrai Postgres (annulées ensuite) : **6 tuées sur 9**.
  - Tuées : contact accepté à l'heure exacte ; contrôle « demande d'un autre » retiré ; 2e essai accepté à la minute de la limite ; P2002 d'option non traduit ; présentation existante redatée ; et, avec le test R1 en plus, l'heure figée hors relance.
  - Survivantes : M1 (sans R1), M2 et M7 (voir réserve 4). La mutation « 3 essais au plus » survit aussi, mais elle est équivalente, puisque `prolongationApresEssai` plafonne déjà à 2.
- Sondes non versionnées : R1 (heure relue à la relance), R2 (instantané pris avant l'attente du verrou), R3 (même clé envoyée trois fois en même temps).
- Fusion d'essai #4132 + #4139, résolution, `tsc` et tests (voir plus haut).

**Non joués** : `pnpm pre-pr`, `next build`, la CI.
