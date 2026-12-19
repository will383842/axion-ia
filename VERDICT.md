fadd70a03009dc1ea72854e5b1d1a4bc972fd7fd BON AVEC RÉSERVES

# Relecture Opus des corrections de la PR #4142 (réception sous le régime appel)

Tête relue : `fadd70a030` (celle attendue). Relecture seule, rien n'est modifié sur la branche de la PR. Diff relu :
`main...claude/appel-reception`, 19 fichiers.

**Verdict** : rien ne bloque la fusion tant que l'interrupteur `equipe.appel_reception` reste éteint. Trois points sont à
régler avant de l'allumer. L'allumage est de toute façon impossible aujourd'hui : `avenantAppelEnVigueur` rend toujours
« non ».

## Essais

- Postgres 16 jetable avec pgvector, `prisma migrate deploy` (431 migrations) puis `prisma generate`.
- Branche seule : `appel-reception-postgres` (21), `echeance-appel-postgres` (18) et `option-appel-postgres` (9) :
  **48/48 verts**. Tests unitaires `src/server/equipe/demandes`, interrupteurs, occupation et motifs : **677 verts**.
- Simulation `main` + #4132 + #4142 : les mêmes fichiers plus `appel-gestes-postgres` et `alertes-appel-postgres` :
  **88/88 verts** ; `tsc --noEmit` propre sur l'arbre fusionné.
- Mutations (Postgres) : 4 tuées et 1 survivante (voir à la fin).

## Constats des relectures de `112da887`

| Constat | État | Preuve |
| --- | --- | --- |
| Opus 1 : une ligne `appel_v4` orpheline n'est reprise par personne | **Corrigé** | La reprise est faite par `echeance-appel.ts` sur main (orpheline au bout de 10 min, motif `appel_sans_offre`, sans prise en charge). `garde.ts:997-1001` : `passerOrphelines` reste limité à `garde_v3`, donc pas de double reprise. Tests « panne de pose… UNE fois » et « deux passages… une seule reprise » ; mutation 2 tuée. |
| Opus 2 : `version_cible = 'appel'` | **Corrigé** | `garde.ts:135-147` : une seule fonction, fermée, qui ne lit jamais `version_cible`. Le marquage réel est reporté au lot de l'avenant. |
| Opus 3 : un doublon `appel_v4` traité comme une offre échue | **Corrigé sur main** | `echeance-appel.ts` : une ligne sans promesse client est rendue avec le motif `appel_sans_offre`, sans prise en charge. |
| Opus 4 : reprise « sans fenêtre » d'une offre `appel_v4` | **Corrigé sur main** | `fenetre.ts:88` : filtre `HORS_REGIME_APPEL`. |
| Opus 5 : motif trompeur | **En partie** | La ligne porte bien `occupee_a_reception` (`garde.ts:546-553`), mais la trace écrite garde l'ancien motif : constat C. |
| Opus 6 : lectures hors transaction | **Corrigé** | Interrupteur relu sans cache dans la transaction (`garde.ts:513-522`, mutation 1 tuée) ; réservations lues avec `tx` (`occupation.ts:176-179` et son test). |
| Opus 7a : `promesse_client_at` écrit aussi en `garde_v3` | **Gardé exprès, testé** | Test « la reprise immédiate d'une ligne garde_v3… ». Sans effet : `garde_v3` n'est jamais écrit. |
| Opus 7b : lecture limitée à 100 lignes | **Corrigé, mais le test ne le prouve pas** | Le code filtre sur le SIRET en base (`option-appel.ts:125`). La mutation 3 survit : constat D. |
| Sonnet 1 : le passage planifié ignore `appel_v4` | **Corrigé sur main** | Échéance et orphelines dans `echeance-appel.ts` ; alertes dans #4132. |
| Sonnet 2 : demande sans SIRET, aucune comparaison | **Reporté exprès** | Comportement voulu et verrouillé par le test « sans SIRET… sans rien comparer ». La décision métier reste ouverte (constat E). |
| Sonnet 3 : table des retraits absente vue comme « ouvert » | **Corrigé** | `garde.ts:191-195` rend `null`. Il reste un cas : délégué absent, voir constat F. |
| Sonnet 4 : cas non couverts par les tests | **En partie** | Tests ajoutés pour l'absence de SIRET et le double envoi (`enregistrer-appel.spec.ts`). Aucun contrôle « SIREN inactif ». |
| Sonnet 5 : la console ne montre pas `appel_v4` | **Corrigé (chronologie)** | `console.ts:621-636`. `suivi-garde.ts` lit encore `garde_v3` seul, ce qui est sans gravité. |

## Points demandés

- **Interrupteur éteint** : `regimeDemande` lit l'interrupteur en premier, et toute erreur rend `null`. `enregistrer.ts`
  n'écrit jamais `appel_v4`. Pour le reste, le comportement ne change pas, à trois détails près : quelques lectures en
  plus, et dans `creerPresentation` une requête qui ne trouve aucune ligne.
- **Une demande n'est jamais perdue** : la ligne est créée avant la pose. Si la pose échoue ou rend `non_ecrit`, la
  ligne devient orpheline et l'échéance la reprend une seule fois.
- **Lecture en erreur** : renvoie à l'ancien régime (`regimeDemande`) ou rend la demande à l'équipe (`poserAppel`).
- **Transaction** : Serializable, relancée en cas de conflit. Le verrou est pris en première requête, l'heure est relue
  à chaque essai et tout est lu avec `tx`. `fenetre_rappel_fin_at` reste vide (mutation 4 tuée).
- **Occupation** : une offre, une option ou une prise en charge d'un autre rend la demande à l'équipe, sans nommer
  personne. Le même SIREN que l'apporteur ne donne aucune offre. Deux valeurs vides ne sont jamais égales (mutation 5
  tuée).

## Constats, du plus grave au moins grave

### Ne bloquent pas la fusion (interrupteur éteint)

**A. Conflit de texte avec #4132, sans conflit de sens.** Fichier : `prise-en-charge-societe.ts`. Le conflit vient de
l'historique croisé : la version de #4142 est identique à celle de main. Correctif : garder la version de #4132 telle
quelle. L'arbre ainsi fusionné passe les types et les 88 tests Postgres.

### Bloquent l'allumage seulement

**B. Après #4132, une demande rendue à la réception n'a pas d'alerte de relance.** Le motif `occupee_a_reception`
n'est ni dans `MOTIFS_U3` (`alertes-appel.ts`) ni dans `MOTIFS_ALERTES` (`alertes-reprise.ts`). Le commentaire dit
pourtant que les autres motifs ont leur alerte ailleurs. Seule l'alerte U2 part, à l'heure annoncée au client. Correctif :
ajouter `MOTIF_OCCUPEE_A_LA_RECEPTION` à `MOTIFS_U3`, avec un test, dans la PR qui fusionne en second.

**C. La trace de reprise donne un motif faux.** `tracerReprise` (`garde.ts:274-279`) écrit toujours
`offre_caduque`, alors que la ligne porte `occupee_a_reception`. Correctif : passer le motif à `tracerReprise`.

**D. Le test du filtre SIRET ne prouve rien.** En retirant `option-appel.ts:125`, les 21 tests restent verts. Le test
« beaucoup d'établissements » ne sème que des options, que `perimetreOccupe` voit de toute façon. Correctif : semer plus
de 100 **offres** (promesse posée, heure limite à venir) et appeler `offreOuOptionOuverte` directement.

**E. Décision à prendre (reportée) : une demande sans SIRET n'est comparée à rien.** Deux apporteurs peuvent recevoir
chacun une offre pour la même entreprise. C'est voulu et testé. À trancher par Will avant l'allumage.

**F. Une lecture « tolérante » laisse passer au lieu de rendre à l'équipe.** Deux endroits :
`offreOuOptionOuverte` (délégué absent, `option-appel.ts:114`) et le délégué des retraits absent (`garde.ts:186`).
#4132 rend justement `teamMemberDemande` obligatoire pour cette raison. Sans effet avec un vrai client Prisma.
Correctif : lever une erreur, ce qui donne un échec fermé.

### Faible

**G. Test peut-être instable.** « une option reprise ou une offre échue ne retient plus rien » a échoué une fois,
juste après un essai muté qui avait échoué, puis plus jamais sur trois passages propres. Plusieurs tests partagent le
même SIREN fictif. Correctif : un SIREN par test, ou un nettoyage avant chaque test.

## Mutations

| Mutation | Résultat |
| --- | --- |
| 1. Interrupteur relu dans la transaction ignoré | Tuée (2 tests) |
| 2. `passerOrphelines` étendu à `appel_v4` | Tuée (4 tests) |
| 3. Filtre SIRET en base retiré (`offreOuOptionOuverte`) | **Survit** (constat D) |
| 4. `fenetre_rappel_fin_at` écrit à la pose | Tuée |
| 5. Deux SIREN vides égaux | Tuée |
