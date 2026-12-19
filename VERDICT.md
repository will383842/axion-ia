À CORRIGER

# Relecture ARGENT et DONNÉES — PR #4092 « Commissions : mêmes contrôles à la validation et au paiement »

- **Tête relue** : `d4728f2145` (branche `claude/commissions-memes-controles`), base `701d84751e`.
  Commits : `338b9f3360` (extraction, signature inchangée) puis `d4728f2145` (contrôles au paiement).
- **PR non modifiée**, ni passée prête, ni fusionnée. Toutes les données d'essai sont fictives.
- **Méthode** : lecture du diff et du code voisin ; essais sur un **Postgres 16 local jetable**
  (toutes les migrations du dépôt appliquées, vrai client Prisma, vraies transactions
  concurrentes) ; seuls l'enfilage d'e-mails (remplacé par une écriture réelle dans `email_logs`,
  pour que la déduplication des alertes soit la vraie), Sentry et l'autofacturation sont simulés.
  Fichiers d'essai dans `preuves/` ; sortie brute dans `preuves/sortie-essais.txt`.

## Résumé

L'intention est bonne et la majeure partie tient sur la vraie base : une commission au plus par
commande (même avec trois passages simultanés), alertes non répétées, panne de lecture sans effet
puis reprise, acomptes et solde réunis, parrain suivi, signature identique au bit près avant et
après le commit 1. **Deux défauts d'argent** bloquent toutefois la fusion : une décision « aucune »
prise en console est contournée si la présentation est confirmée ensuite (constat 1), et une
seconde présentation qui couvrirait la commande disparaît de la ligne « à attribuer » (constat 2).
Le verrou par SIREN annoncé n'apporte, en Serializable, aucune protection mesurable (constat 3).

## Constats, du plus grave au moins grave

### 1. IMPORTANT — « aucune » n'est pas définitif : la commission naît si la présentation est confirmée après la décision

- **Où** : `passage-quotidien.ts`, branche `else` après `presentationPourEtablissement` (≈ l. 1557-1577).
  La décision de la console n'est lue que si `p.reservation && p.confirmeeAt === null`.
- **Preuve (Postgres réel, essai 6)** : devis antérieur → ligne « à attribuer » ; « aucune »
  décidée → 0 € ; puis rendez-vous tenu (présentation confirmée, réservation validée) → au passage
  suivant, **commission de 600 € créée**. Sortie : `AUCUNE puis confirmée : commissions = [ 60000 ]`.
  `commandeCouverte` juge une présentation confirmée sur sa seule protection depuis `recueAt` : la
  commande signée pendant la réservation reste couverte.
- **Variante (essai 7)** : ligne ouverte mais **non décidée**, puis confirmation → commission créée
  et la ligne reste ouverte en console (`decideeAt = null`) : Williams peut encore « décider » une
  commande déjà payée à l'apporteur.
- **Correction** : dès qu'une ligne `commande_a_attribuer` existe pour la commande et qu'aucune
  commission n'est née, la décision l'emporte, que la présentation soit confirmée ou non :

  ```ts
  p = qui.presentation;
  const dejaUneCommission = /* inchangé */;
  const d = decisions.get(commande.factureCleId);
  if (d && !dejaUneCommission) {
    if (!d.decidee || d.aucune) continue;
    const choisie = (index.get(siren) ?? []).find((c) => c.id === d.presentationId);
    if (!choisie) continue;
    p = choisie;
  } else if (p.reservation && p.confirmeeAt === null && !dejaUneCommission) {
    controles = true;
  }
  ```
  Même règle dans la relecture (`if (rel.confirmeeAt)`) : elle ne doit pas lever une décision.
  Ajouter l'essai 6 aux tests unitaires.

### 2. IMPORTANT — motif « devis » : une autre présentation qui couvrirait la commande est oubliée

- **Où** : bloc `if (controles)`, `motif = "devis"` puis `ouvrirAAttribuer({ candidats: [p.id] })`.
- **Mécanisme** : sans date de devis, `presentationPourEtablissement` retient la **plus ancienne**
  présentation couvrante (`p`). Avec la date, `p` tombe et une présentation plus récente `q`
  (confirmée : la date du devis ne la concerne pas) peut couvrir — c'est exactement ce que
  ferait la signature. La PR conclut alors « devis » et n'inscrit **que `p`** comme candidat.
- **Preuve (essai 13)** : `p` réservée (apporteur 1), `q` confirmée (apporteur 2), même SIREN,
  devis antérieur aux deux → `{ commissions: [], candidats: [ [ 'p' ] ] }`. L'apporteur de `q`
  ne peut pas être choisi en console (candidat unique) : perte pour lui, et l'alerte affirme un motif
  qui ne vaut que pour `p`.
- **Correction** : si `avecDate` rend une autre présentation, appliquer le résultat de la signature
  (`p = avecDate.presentation`, et rejouer les contrôles si elle est elle-même non confirmée), ou au
  minimum ouvrir la ligne avec `candidats: [p.id, avecDate.presentation.id]` (et `avecDate.candidats`
  si `aAttribuer`). Ajouter l'essai 13 en test.

### 3. MOYEN — le verrou par SIREN ne protège rien en Serializable (instantané pris avant l'attente)

- **Où** : `prisma.$transaction(async (tx) => { pg_advisory_xact_lock … societePremiere(p, tx) … }, OPTIONS_SERIALIZABLE)`.
- **Preuve (essai 4)** : une transaction concurrente prend le verrou du SIREN, écrit une prise en
  charge vivante à la date de réception, attend 1,5 s puis valide. Le passage attend bien le verrou
  (`VERROU attente 1513 ms`) mais **lit l'état d'avant** et crée la commission (`commissions 1 ;
  à attribuer 0`). Postgres fige l'instantané Serializable au début de la première requête — le
  `SELECT pg_advisory_xact_lock` lui-même — donc avant l'attente ; et aucun cycle n'existe (l'autre
  transaction ne lit pas les commissions), donc aucun P2034 n'est levé ni rejoué.
- **Mutation M6** (Serializable retiré, Read Committed) : l'essai 4 donne le bon résultat. **M7**
  (verrou retiré) : aucun test, unitaire ou réel, ne change. Le commentaire « refait juste avant
  l'écriture, sous le verrou » promet donc plus qu'il ne tient.
- **Portée réelle aujourd'hui : faible.** `prendreEnCharge` écrit `enregistreeAt = maintenant`,
  donc postérieure à toute réception passée ; aucun écrivain actuel ne peut rendre vivante, à une
  date passée, une prise en charge. Le défaut deviendrait réel le jour où une prise en charge pourra
  être antidatée ou rouverte.
- **Correction** : transaction **Read Committed** (le verrou puis des lectures fraîches), ou retirer
  transaction et verrou et le dire. Corriger le commentaire et la description de la PR.

### 4. MOYEN — premier passage : rattrapage rétroactif des clients sans SIREN, non annoncé

- **Où** : `where` élargi (`client.siren null/""` et `emiseAt >= plusAncienneRecue`) + SIREN tiré du
  SIRET du devis.
- **Preuve (essai 10)** : client sans SIREN, SIRET valide sur le devis, commande payée de longue
  date → **une commission naît au premier passage**. Avec un devis antérieur ou une Société
  première, la même commande ouvre une ligne « à attribuer » dont l'alerte dit « dans les 15 jours
  de l'encaissement » alors que l'encaissement peut dater de plusieurs mois.
- **Effet sur l'historique** : les lignes naissent avec la date du jour, donc dans le relevé du mois
  en cours, pour des commandes anciennes. La borne est la plus ancienne déclaration protégée.
- **Volume** : pour les clients AVEC SIREN, presque rien (leurs commandes soldées ont déjà leur
  commission, et `dejaUneCommission` coupe les contrôles) ; le volume vient des clients sans SIREN.
  Requête ci-dessous à lancer **avant** la mise en ligne.
- **Correction** : annoncer ce rattrapage dans la PR, et soit le borner (par exemple aux factures
  payées après la mise en ligne), soit le faire valider sur le chiffre rendu par la requête.

### 5. MINEUR — commentaire L7 périmé et trous de test

- `passage-quotidien.ts` l. 302, 329 et 1981 : « la date d'émission ne sert qu'à la validation
  d'une réservation (jamais la commission) » — c'est désormais faux.
- Mutations survivantes : **M9** (validation Luhn du SIRET du devis retirée) et **M11** (borne de
  date des clients sans SIREN retirée) ne font tomber aucun test unitaire ; **M6/M7** non plus.
- `alerterSansSiren` interroge la base pour chaque commande sans SIREN ni SIRET à **chaque**
  passage horaire, avant le `dejaEnvoye` : coût qui croît sans fin. Tester `dejaEnvoye` d'abord.

### 6. MINEUR — lien « même adresse de contact » sans borne de date

`alerterSansSiren` alerte si une déclaration (réservée, confirmée ou terminée) porte la même
empreinte d'adresse, quelle que soit sa date : une commande antérieure à la déclaration alerte
aussi. Ajouter `recueAt <= date de la commande`.

## Ce qui a été vérifié et tient

| Point demandé | Essai | Résultat |
|---|---|---|
| Une commission au plus par commande | 3 passages simultanés (essai 2) | 1 ligne ; les perdants reçoivent P2002, absorbé |
| Deux commandes, même SIREN, simultanées | essai 3 | 2 lignes, aucun interblocage |
| Verrou : durée | essais 2-4 | quelques ms hors attente ; un seul verrou par transaction, pas d'ordre inversé possible |
| Panne de lecture puis reprise | essai 5 (colonne renommée) | rien créé ni ouvert, erreur signalée ; réparée → 600 € |
| Confirmation pendant le passage | unitaire existant + M3 | relecture effective (M3 tuée par le test unitaire) |
| Décision console « choisie » | unitaires + M4 | une commission, une fois |
| Acompte + solde | essais 8, 8b, 8c | une ligne à attribuer ; rien si non soldée ; 600 € sur le total |
| Avoirs | lecture | calcul et neutralisation non touchés par la PR |
| Parrainage | essai 9 | témoin : filleul 600 € + parrain 60 € ; Société première : aucune des deux |
| Alerte non répétée | essais 1, 4b, 11 | une alerte après 2 à 3 passages (déduplication réelle par `email_logs`) |
| Commission déjà née | essai 12 | jamais touchée, aucune ligne ouverte |
| Arrondis | essai 14 | 3 333,33 € HT → 500,00 € (49 999,95 c arrondi au centime) ; calcul non touché par la PR |
| Signature avant/après commit 1 | tests de main (205/205 sur base, commit 1 et tête) + essai réel | identique : postérieur → validée ; antérieur et Société → non validée, aux trois versions |

Suite complète de la tête : `vitest src/features/apporteurs-reseau` → **6 748 tests verts**.

## Le test inversé de `passage-rendez-vous.spec.ts`

« la COMMISSION n'est pas touchée : un devis émis avant la saisie reste commissionné » encodait la
règle **L7** (#2378) : la date du devis ne servait qu'à la validation. L'inverser est **justifié** :
c'est exactement le but de la PR (mêmes contrôles au paiement qu'à la signature), et le nouveau
libellé le dit. Deux réserves : (a) le test inversé ne vérifie ni la ligne « à attribuer » ni son
candidat — l'ajouter ; (b) les trois commentaires L7 du code (constat 5) disent encore l'inverse.
L'ajout du `$executeRaw` dans la base en mémoire est neutre. Mesuré : avec les tests de main, la
tête fait échouer ce fichier sur 5 tests — le test inversé et les 4 tests « commissions d'une
réservation », qui passent par la transaction verrouillée et donc par ce `$executeRaw`.

## Rubrique « À trancher » — recommandations

1. **Lien apporteur sans SIREN ni SIRET** : garder l'empreinte d'adresse (lien étroit, sans donnée
   personnelle dans l'alerte), **mais** la borner par la date (constat 6) et tester `dejaEnvoye`
   avant la lecture.
2. **SIRET de la fiche client** : l'utiliser aussi en repli, avec la même validation Luhn :
   `siretDeLaCommande` lui fait déjà confiance pour l'établissement, il serait incohérent de
   l'ignorer pour le SIREN.
3. **Parrain hors transaction** : acceptable. Il ne dépend que de la commission écrite, la clé
   unique empêche le double, et un échec est repris au passage suivant (`filleulVivant`). Vérifié :
   aucun parrain quand le filleul est bloqué.
4. **Plusieurs candidats déjà « à attribuer »** : laisser la console décider, **et** corriger le
   constat 2 pour que le cas à candidat unique n'écarte pas une présentation couvrante.
5. **Ordre des étapes** : la relecture suffit ; ne pas déplacer l'étape. Mais la relecture ne doit
   jamais passer outre une décision (constat 1).
6. **Requête élargie** : acceptable avec la borne ; mesurer avec la requête ci-dessous avant la
   mise en ligne et décider du rattrapage (constat 4).

## Requête SQL en LECTURE SEULE — commandes soldées qui passeraient « à attribuer » au premier passage

Fichier : `preuves/requete-premier-passage.sql`. Elle s'exécute dans une transaction `READ ONLY`
terminée par `ROLLBACK`. Exécutée **uniquement sur la base jetable** : elle annonçait 2 lignes à
attribuer et 2 commissions nouvelles, le passage en a créé exactement 2 et 2
(`preuves/requete-sql-pg.spec.ts`). C'est un **majorant** : la fenêtre de page (E9b), le repos de
30 jours et le rendez-vous en attente d'une prise en charge ne sont pas modélisés.

```sql
BEGIN TRANSACTION READ ONLY;
WITH RECURSIVE
pres AS (
  SELECT p.id, p.apporteur_id, p.siren, p.recue_at, r.reservee_jusqu_at
  FROM presentations_entreprise p
  JOIN presentation_reservation r ON r.presentation_id = p.id AND r.validee_at IS NULL
  WHERE p.statut IN ('reservee','terminee') AND p.confirmee_at IS NULL
),
fac AS (
  SELECT f.id, f.devis_id, f.emise_at, d.accepted_at,
         COALESCE(NULLIF(c.siren,''), CASE WHEN de.siret ~ '^[0-9]{14}$' THEN left(de.siret,9) END) AS siren,
         (NULLIF(c.siren,'') IS NULL) AS siren_du_devis
  FROM factures_formation f
  LEFT JOIN clients c ON c.id = f.client_id
  LEFT JOIN devis d ON d.id = f.devis_id
  LEFT JOIN devis_etablissement de ON de.devis_id = f.devis_id
  WHERE f.statut = 'payee' AND f.avoir_de_id IS NULL AND f.plan_recurrent_id IS NULL
    AND f.numero NOT LIKE '%-ESSAI-%'
),
soldee AS (
  SELECT DISTINCT ON (fac.devis_id) fac.* FROM fac
  WHERE fac.devis_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM factures_formation x
                    WHERE x.devis_id = fac.devis_id AND x.avoir_de_id IS NULL
                      AND x.statut NOT IN ('payee','annulee'))
  ORDER BY fac.devis_id, fac.emise_at
),
chaine(devis_racine, id, replaces, emis, n) AS (
  SELECT d.id, d.id, d.replaces_devis_id, COALESCE(d.sent_at, d.created_at), 0 FROM devis d
  UNION ALL
  SELECT ch.devis_racine, d.id, d.replaces_devis_id, COALESCE(d.sent_at, d.created_at), ch.n + 1
  FROM chaine ch JOIN devis d ON d.id = ch.replaces WHERE ch.n < 10
),
emission AS (SELECT devis_racine, min(emis) AS emis_at FROM chaine GROUP BY devis_racine),
candidats AS (
  SELECT s.devis_id, s.siren_du_devis, p.id AS presentation_id, p.apporteur_id,
         (e.emis_at < p.recue_at) AS devis_anterieur,
         EXISTS (SELECT 1 FROM prises_en_charge_societe pc
                 WHERE pc.siren = p.siren AND pc.enregistree_at <= p.recue_at
                   AND (pc.terminee_at IS NULL OR pc.terminee_at > p.recue_at)
                   AND COALESCE(pc.protegee_jusqu_at, pc.reservee_jusqu_at) >= p.recue_at) AS societe_premiere
  FROM soldee s
  JOIN pres p ON p.siren = s.siren
  JOIN emission e ON e.devis_racine = s.devis_id
  WHERE COALESCE(s.accepted_at, s.emise_at) BETWEEN p.recue_at AND p.reservee_jusqu_at
    AND NOT EXISTS (SELECT 1 FROM commissions_apporteur ca JOIN factures_formation y ON y.id = ca.facture_id
                    WHERE y.devis_id = s.devis_id AND ca.apporteur_id = p.apporteur_id AND NOT ca.parrainage)
    AND NOT EXISTS (SELECT 1 FROM commande_a_attribuer a JOIN factures_formation y ON y.id = a.facture_id
                    WHERE y.devis_id = s.devis_id)
)
SELECT
  count(*) FILTER (WHERE devis_anterieur OR societe_premiere)                        AS passeraient_a_attribuer,
  count(*) FILTER (WHERE devis_anterieur)                                            AS dont_devis_anterieur,
  count(*) FILTER (WHERE societe_premiere AND NOT devis_anterieur)                   AS dont_societe_premiere,
  count(*) FILTER (WHERE NOT devis_anterieur AND NOT societe_premiere)               AS commission_naitrait_sans_alerte,
  count(*) FILTER (WHERE siren_du_devis AND NOT devis_anterieur AND NOT societe_premiere) AS dont_rattrapage_siren_du_devis
FROM candidats;
ROLLBACK;
```

## Mutations (12, code remis à l'identique ensuite, `git status` propre)

Lancées par `preuves/mutations.py` sur `passage-quotidien.ts` ; « unitaires » = les deux specs de
la PR + `src/components/admin/apporteurs` (471 tests) ; « réel » = `commissions-controles-pg.spec.ts`
(l'essai 4 y échouait déjà sur la tête, avant d'être réécrit en constat : 1 échec = référence).

| Mutation | Unitaires | Réel | Bilan |
|---|---|---|---|
| M1 contrôles jamais armés | 6 échecs | 8 échecs | tuée |
| M2 contrôles même si commission née | 1 | 2 | tuée |
| M3 relecture de la confirmation ignorée | 1 | référence | tuée (unitaire) |
| M4 décision console ignorée | 2 | référence | tuée (unitaire) |
| M5 panne de lecture → on continue | 1 | référence | tuée (unitaire) |
| M6 Serializable retiré | 0 | **0 (corrige l'essai 4)** | survit — et améliore (constat 3) |
| M7 verrou SIREN retiré | 0 | référence | **survit** (constat 3) |
| M8 candidat retiré de la ligne | 2 | 2 | tuée |
| M9 SIRET du devis non validé (Luhn) | 0 | référence | **survit** (constat 5) |
| M10 motif absent de l'alerte | 1 | référence | tuée |
| M11 borne de date sans SIREN retirée | 0 | référence | **survit** (coût seulement) |
| M12 Société première retirée au paiement | 2 | 4 | tuée |

## Ce qui n'a pas été fait

- Pas de navigateur : écran « Commandes à attribuer » non ouvert.
- Rien exécuté contre la production ; la requête SQL n'a tourné que sur la base jetable.
- `pnpm pre-pr` et la CI n'ont pas été lancés.
