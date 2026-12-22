# C44 : plan pour une chaîne d'articles souple (inventaire + plan de code, sans code)

Décision du propriétaire : beaucoup moins de contrôles automatiques, beaucoup plus de souplesse. Un article qui passe le FOND est publié, à la cadence existante. La forme se corrige par le code ou avertit.

**Statut de ce document : première version, inventaire partiel.** Les numéros de ligne viennent de la branche `blog/c43-strategue-souple`. Les points marqués « à vérifier » n'ont pas été lus jusqu'au bout (voir § 7).

## 0. Ce qui existe déjà (à réutiliser, pas à recréer)

- **Séparation forme/fond côté réécriture** : `estCorrectionGrave`, `estLotDeForme`, `trierCorrections`, `PROBLEMES_GRAVES` (`chaine/roles/commun.ts:862-945`). Grave = `texte_cache`, `html_interdit`, `relu_sans_relecture`, `etiquette_diagnostic`, `chiffre_hors_dossier`, `chiffre_sans_source`, `lien_non_autorise`, `faq_question_inventee`. Le reste est déjà « non grave » et devient avertissement quand le plafond de forme est atteint.
- **Réparation mécanique avant la porte** : `reparerFormeAvantPorte` (`chaine/branchement/reparation-forme.ts`) qui appelle `quality/reparer-forme.ts` (gratuit, aucun appel modèle).
- **Avertissements** : `avertissements: CorrectionARelire[]` dans `lancerContenu` (`orchestrateur.ts:~444`), déposés dans `ContenuARelire.correctionsARelire`. **Champ déjà existant, aucune migration.**
- **C43** : le stratège a déjà son tableau forme/fond (`docs/contenu/C43-STRATEGE-FORME-FOND.md`) et une seule redemande.
- **Cadence de publication** (à ne pas recréer) : worker `src/server/queue/workers/content-publish-worker.ts`, plafond journalier `MAX_PUBLISH_PER_DAY` (env + `ContentGenConfig`, la plus basse gagne, `:189-205`), fenêtre de goutte-à-goutte 8 h–22 h CET (`DRIP_HOUR_START_CET/END`, `msUntilDripStart`, `:214-231`), report par `job.moveToDelayed` + `DelayedError`. Publication automatique du plan 365 : `src/server/content-gen/plan-365/publication-auto.ts`.

## 1. Inventaire des contrôles qui bloquent, retiennent ou coûtent

Classe : **F** = FOND (reste bloquant), **FO** = FORME (à assouplir). Coût : « 0 » = pas d'appel modèle.

### 1.1 Orchestrateur (`chaine/orchestrateur.ts`, `lancerContenu` l. 423-1250 ; `lancerRelecture` l. 1321-1870 en double quasi identique)

| Où (lancerContenu / lancerRelecture) | Code ou nom                                                                                                                        | Effet actuel                                                                                                            | Classe                                                                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 487 / 1374                           | `autre` « correction globale non réécrivable » (`exigerReecriture`)                                                                | ABANDON, même pour une correction de forme grave-ou-non (le test `estLotDeForme` ne protège que le plafond, pas ce cas) | FO si la correction est non grave ; F sinon                                                                                      |
| 491 / 1378                           | `plafond_atteint` réécritures (`MAX_REECRITURES = 2`)                                                                              | ABANDON pour un lot grave ; relecture pour un lot de forme                                                              | F (graves)                                                                                                                       |
| 532-559                              | verdicts stratège `pas_de_matiere`, `pas_d_angle`, `deja_couvert`, `intention_hors_article`, brief inutilisable                    | ABANDON                                                                                                                 | `pas_de_matiere` = F (a) ; `deja_couvert`, `intention_hors_article`, `pas_d_angle` : plutôt FO/éditorial, à décider (voir § 3.3) |
| 595                                  | `dossier_insuffisant` (collecteur)                                                                                                 | ABANDON                                                                                                                 | F (c) : pas de matière sourcée                                                                                                   |
| 661, 768 / 1510                      | rédacteur `illisible` / schéma de sortie                                                                                           | ABANDON `autre`                                                                                                         | FO (schéma de sortie réparable)                                                                                                  |
| 815 / 1544                           | expert `illisible`                                                                                                                 | ABANDON `autre`                                                                                                         | FO                                                                                                                               |
| 817 / 1546                           | expert `abandonner`                                                                                                                | ABANDON (code de l'expert)                                                                                              | F ou FO selon le motif : à ne garder que pour (a)-(e)                                                                            |
| 834 / 1561                           | « réécriture demandée sans correction localisée »                                                                                  | ABANDON `autre`                                                                                                         | FO                                                                                                                               |
| 854 / 1581                           | vérificateur `illisible`                                                                                                           | ABANDON `autre`                                                                                                         | FO (réponse illisible : relancer une fois, sinon passer avec avertissement « non vérifié » ? NON : voir risque R1)               |
| 859 / 1584                           | vérificateur en défaut sans correction localisée                                                                                   | ABANDON                                                                                                                 | F (c) si c'est un fait ; sinon FO                                                                                                |
| 872 / 1597                           | éditeur `illisible`                                                                                                                | ABANDON `autre`                                                                                                         | FO : garder l'article d'avant l'édition                                                                                          |
| 826 / 1555                           | `reecritures >= MAX_REECRITURES \|\| reecrituresForme >= MAX_REECRITURES_FORME`                                                    | sort de la boucle vers la porte                                                                                         | FO                                                                                                                               |
| 880-915                              | passe SEO (`ports.seoCorrection`) : `versCorrections(seo)`                                                                         | 1 réécriture payante, gardée seulement si `reecritures + 1 < MAX_REECRITURES` ; sinon avertissement                     | FO                                                                                                                               |
| 994, 1013 / 1658, 1669               | `PLAFOND_COUT_USD = 3` « avant la porte » et « par la porte »                                                                      | ABANDON `plafond_atteint`, même si le verdict est publiable                                                             | coût (voir § 5)                                                                                                                  |
| 1100-1110                            | tolérance « défauts non graves » (note ≥ 85)                                                                                       | seulement alors : avertissements + dépôt ; sinon la porte réécrit encore                                                | FO                                                                                                                               |
| 1130-1175                            | action `abandonner` / `reecrire` d'une section « globale »                                                                         | ABANDON (`sansSection`)                                                                                                 | FO si critère non grave                                                                                                          |
| 1175-1240 (à vérifier)               | `deposer()` : `relectureObligatoire = brief.relectureHumaineObligatoire \|\| avertissements.length > 0 \|\| !publicationAutorisee` | **tout avertissement force la relecture humaine** (`orchestrateur.ts:~1060`)                                            | **FO : c'est le blocage central**                                                                                                |

### 1.2 Porte qualité (`chaine/contrat-porte.ts`, critères dans `porte-qualite/criteres/`)

- Seuils : `SEUIL_PUBLICATION_DEPART = 85`, `SEUIL_BLOQUE = 70`, `MAX_REECRITURES = 2`, `PLAFOND_COUT_USD = 3` (`:32-38`).
- Classes de critères (`CLASSE_CRITERE`, `:66-82`) : durs B01, B02, B03, B04, B09, B12, B14, B15 ; dérogeables B05, B06, B07 (« à trancher » par un humain) ; corrigeables B08, B10, B11, B13, B16 ; report B17. Avertissements W01-W10.
- `actionApresVerdict` (`:450-520`) : `publiable` + note ≥ 85 + aucun défaut → **`relecture_humaine`** (jamais publication directe) ; critère non évalué hors B04 → `mettre_en_attente` ; dérogeable seul → `derogation_ou_fusion` (attente humaine) ; corrigeable → `reecrire` (1 réécriture par critère jusqu'au plafond) ; plafond → `abandonner`.
- Note < 70 : abandon, sans égard au fond.
- **Classement FOND / FORME de B01-B17** (lot 1a ; code : `chaine/fond-forme.ts`, `CODES_FOND`). Dans le doute : FOND. B02, B04, B09, B10, B12 et B16 sont aujourd'hui « non branchés » (`porte-qualite/non-branches.ts`) ; le classement vaut pour le jour où ils le seront.

| Critère | Objet                               | Classement | Raison                                                         |
| ------- | ----------------------------------- | ---------- | -------------------------------------------------------------- |
| B01     | Doctrine et communication           | FOND       | marque et interdits de publication (b, d)                      |
| B02     | Faits chiffrés sourcés              | FOND       | fait ou chiffre sans source (c)                                |
| B03     | Faits canoniques (prix)             | FOND       | prix contraire à `pricing.ts` (e)                              |
| B04     | Exactitude réglementaire            | FOND       | risque juridique (d)                                           |
| B05     | Intention déclarée et libre         | FORME      | doublon de sujet, pas une erreur de fond                       |
| B06     | Unicité sémantique                  | FORME      | doublon, pas une erreur de fond                                |
| B07     | Apport original                     | FOND       | matière réelle (a), classé par doute                           |
| B08     | Réponse directe en tête             | FORME      | présentation                                                   |
| B09     | Sources externes primaires          | FOND       | source manquante (c), classé par doute                         |
| B10     | Un seul appel à l'action            | FORME      | style                                                          |
| B11     | Complétude de la page               | FORME      | présentation ; causes « sources » et « titre interdit » = FOND |
| B11a-c  | H1, sauts de titre, réponse sous H1 | FORME      | structure                                                      |
| B12     | Métadonnées relues                  | FORME      | présentation ; les fautes de doctrine relèvent de B01          |
| B13     | Maillage minimal                    | FORME      | présentation                                                   |
| B14     | Auteur et dates honnêtes            | FOND       | honnêteté des mentions (c), classé par doute                   |
| B15     | Texte caché, consigne aux modèles   | FOND       | contenu interdit (d)                                           |
| B16     | Relecture adverse                   | FOND       | problèmes P0 et listes biaisées, classé par doute              |
| B17     | Coupe-circuit                       | FORME      | report, pas un défaut du contenu                               |

Codes hors B01-B17 ajoutés après la relecture de la PR 4396 (`CODES_FOND` / `CODES_FORME`, liste fermée ; un code absent des deux vaut FORME à l'exécution avec un `console.warn`, et le test d'exhaustivité échoue) :

| Code                      | Classe | Justification                                                               |
| ------------------------- | ------ | --------------------------------------------------------------------------- |
| `marque_non_normalisee`   | FOND   | « Axion IA » au lieu de « Axion-IA.com » (b)                                |
| `marque_incomplete`       | FOND   | nom sans « .com » (b) ; avertissement, normalisé                            |
| `meta-titre-marque`       | FOND   | marque dans le metaTitle (b)                                                |
| `h1_marque_ou_separateur` | FOND   | mélange marque et séparateur « \| » : classé FOND en bloc                   |
| `conseil_faire_seul`      | FOND   | détecte « faites-le vous-même », « sans prestataire » : promesse fausse (d) |

### 1.3 Publication (`queue/workers/content-publish-worker.ts`, 2557 lignes)

Chaque ligne = mise en `needs_review` (fiche « pending », message au journal), sans publier.

| Où                                                                                                   | Contrôle                                                                                                                                                                                     | Classe                                                                                                                        |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| ~523-548                                                                                             | surface de doctrine (`controlerSurfacePublication`, `quality/barrieres-publication.ts`)                                                                                                      | F (b)(d) pour marque et interdits ; formules/tutoiement : FO                                                                  |
| ~530-548                                                                                             | garde fact-check Claude « non vérifié » (`decisionGardeFactCheck`, `barrieres-publication.ts:350`) : sans la preuve du worker de génération, pas de publication                              | F (c)                                                                                                                         |
| ~560-600                                                                                             | C2 : tout contenu généré sans `reviewedBy` retourne en relecture sauf `publicationSansRelectureAutorisee`                                                                                    | **FO/politique : blocage global**                                                                                             |
| ~600-660                                                                                             | `relectureObligatoire(politiques)`                                                                                                                                                           | idem                                                                                                                          |
| ~660-700                                                                                             | `relectureExigeeParOrigine` (plan 365) sauf `autoPlan365`                                                                                                                                    | idem                                                                                                                          |
| ~700-735                                                                                             | `exigeRelectureHumaine` (`quality/relecture-journee-ia.ts:111`)                                                                                                                              | à vérifier (probablement F : contenu à risque)                                                                                |
| ~735-770                                                                                             | contrôle des pages « cas » (`analyserArticleCas`)                                                                                                                                            | FO                                                                                                                            |
| ~775                                                                                                 | doctrine à la publication                                                                                                                                                                    | F                                                                                                                             |
| ~885-935                                                                                             | porte rendue en mode réel : `autoPlan365` exige `verifierPorteSansTolerance` (aucun critère toléré, `plan-365/publication-auto.ts:116`) ; sinon `retenir`, `reporter` (B17)                  | **FO : un critère non « ok » même mineur bloque la publication auto**                                                         |
| ~1111-1150                                                                                           | `CONTENT_QUALITY_GATE_ENABLED === "true"` : refus `failed` (sinon journal seul)                                                                                                              | FO si activé                                                                                                                  |
| `plan-365/publication-auto.ts:91-115`                                                                | `verifierConditionsAvantPorte` : drapeau de publication auto + fact-check Claude allumé, passé, **couverture complète du texte** (`fact_check_tronque`)                                      | F (c)                                                                                                                         |
| `quality/seo-avant-publication.ts` + `-io.ts` (appelé par le worker, `appliquerSeoAvantPublication`) | `meta-titre-longueur`, `meta-titre-marque`, `meta-titre-mot-cle`, `meta-description-longueur` (110-160), `h1-dans-le-corps`, `residu-markdown`, `h2-hors-bornes` (3-8, 15 pour guide/pilier) | `needs_review` + `reviewQueue pending` avec `[SEO avant publication]`                                                         | FO, sauf `meta-titre-marque` (b) qui reste F |
| `quality/barrieres-publication.ts:129-260` `evaluerBarrieresRelecture`                               | `sortie-tronquee`, `section-indisponible`, `h2-hors-plan`, `soft-404`, `porte-qualite`, `moins-de-850-mots`, `aucun-fait-de-base`, `accroche-trop-proche`, `lisibilite-v2`                   | `sortie-tronquee` et `aucun-fait-de-base` = F ; `soft-404`, `section-indisponible` = F ou technique (page vide) ; le reste FO |

### 1.4 Rôles (nombre de points de rejet dans chaque fichier de `chaine/roles/`, lus par `grep` seulement)

`strateg-brief.ts` (14 `problemes.push`/`invalide`/`throw`, traités par C43), `redacteur.ts` (2), `collecteur-faits.ts` (1), `expert-critique.ts`, `verificateur-faits.ts`, `editeur-forme.ts`, `seo-article.ts`, `structure-hn.ts` (aucun `throw` : ils rendent des corrections ou `illisible`). **À vérifier** : les listes de `problemes` de `redacteur.ts` (longueurs, structure) et `structure-hn.ts` (H1/H2) pour les classer ligne à ligne.

### 1.5 Appels payants déclenchés par un contrôle

| Étape                                   | Appels possibles aujourd'hui                                                                                                                                                                                              | Cible                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Appel d'un rôle via `relance-sortie.ts` | `RELANCES_MAX = 2` (3 appels), plafond `PLAFOND_COUT_RELANCE_USD = 0,5`, déclenchée par méta/réponse directe hors fourchette (`META_DESCRIPTION_RELANCE 120-180`, `DIRECT_ANSWER_RELANCE_MOTS 30-120`) ou sortie tronquée | **0 relance pour la forme** (correction par le code), 1 seule pour sortie tronquée/JSON illisible |
| Stratège                                | appel + relance `pas_d_angle` (`relancerAngle`, :1009) + redemande C43 (`:943`) = jusqu'à 3                                                                                                                               | 1 au total                                                                                        |
| Collecteur                              | appel + relance (`collecteur-faits.ts:181`, `:247`) = 2                                                                                                                                                                   | 1                                                                                                 |
| Rédacteur                               | rédaction + réécriture par section (`:456`, `:583`) ; `reecritures` jusqu'à 2 grave + 2 forme                                                                                                                             | forme : 0 ; fond : 1                                                                              |
| Expert / vérificateur / éditeur         | 1 appel chacun par passage de boucle ; la boucle revient jusqu'à `MAX_REECRITURES` fois                                                                                                                                   | 1 passage chacun                                                                                  |
| Passe SEO (`seoCorrection`)             | 1 réécriture                                                                                                                                                                                                              | 0 (réparation mécanique)                                                                          |
| Porte                                   | 1 appel, et un nouvel appel à chaque réécriture                                                                                                                                                                           | 1 appel, au plus 1 réécriture de fond                                                             |

## 2. Définition du FOND (les seuls blocages permis)

(a) sujet sans matière réelle ; (b) erreur de marque (« Axion-IA.com ») ; (c) fait, chiffre, exemple client ou témoignage inventé ou sans source ; (d) contenu interdit ou à risque juridique ; (e) prix contraire à `src/lib/pricing.ts`.

Correspondance avec l'existant : (a) `pas_de_matiere`, `dossier_insuffisant`, B04 « dur » ; (b) `verifierReglesMarque`, `h1_marque_ou_separateur`, `meta-titre-marque`, doctrine ; (c) `chiffre_hors_dossier`, `chiffre_sans_source`, `faq_question_inventee`, `fait_non_source`, garde fact-check ; (d) `texte_cache`, `html_interdit`, `lien_non_autorise`, `doctrine`, secteur critique (`roles/secteur-critique.ts`) ; (e) `quality/price-gate.ts` (à vérifier : source de vérité réellement `pricing.ts`).

## 3. Plan de code

### 3.1 Principe unique : un « drapeau de fond » séparé

Introduire dans `chaine/contrat-porte.ts` (ou un nouveau `chaine/fond-forme.ts`, pur) une fonction `classerFondForme(code|critère) : "fond" | "forme"`, source unique, avec une liste fermée des codes FOND. Tout ce qui n'y figure pas est FORME par défaut (le sens inverse de l'existant, qui liste les graves). Chaque garde l'utilise au lieu de sa propre logique.

### 3.2 Lot 1 : chaîne et porte (orchestrateur, rôles, quality)

1. `chaine/orchestrateur.ts`, `lancerContenu` ET `lancerRelecture` (code dupliqué : factoriser les blocs communs ou modifier les deux de la même façon) :
   - `exigerReecriture` : une correction globale non grave devient avertissement (plus d'`Abandon`) ; un lot de forme ne consomme aucune réécriture payante (voir 3).
   - Rôles `illisible` (rédacteur, expert, éditeur, vérificateur) : une seule relance (déjà dans `appelerRole`/`relance-sortie`), puis : rédacteur → abandon (rien à publier) ; expert et éditeur → on garde l'article précédent + avertissement ; vérificateur → voir R1.
   - Expert `abandonner` : n'abandonne que si le code est FOND.
   - `deposer()` (`~1060`) : `relectureObligatoire = brief.relectureHumaineObligatoire || !publicationAutorisee` ; retirer `avertissements.length > 0`. Les avertissements restent dans `correctionsARelire`.
   - Plafond de coût : abandon « avant la porte » remplacé par un saut de la réécriture (la porte est le dernier appel, voir 4).
   - Bloc « tolérance » (`~1100`) : étendre à toute note ≥ 70 (au lieu de 85) quand tous les échecs sont FORME ; abandon uniquement si échec FOND ou note < 70 avec échec FOND.
2. `chaine/contrat-porte.ts` : `actionApresVerdict` rend `publier_apres_avertissements` (nouvelle action) quand les seuls échecs sont FORME, quelle que soit la note ≥ 70 ; `corrigeable` → toujours « correction mécanique d'abord » ; `derogeable` B05-B07 : à classer FOND/FORME critère par critère (lire `porte-qualite/criteres/`), le FORME ne déclenche plus `derogation_ou_fusion`.
3. `chaine/roles/commun.ts` : `MAX_REECRITURES_FORME` passe à 0 (la forme n'appelle plus le modèle) ; `MAX_REECRITURES` (fond) passe à 1. `PROBLEMES_GRAVES` renommé/aligné sur la liste FOND.
4. `chaine/branchement/reparation-forme.ts` + `quality/reparer-forme.ts` : étendre les gestes mécaniques (sans fait ajouté) : troncature propre de la méta-description à 160 sur une limite de phrase/mot, complément depuis la réponse directe sous 110, retrait d'un H1 dans le corps, retrait des résidus markdown, normalisation des H2 (fusion du dernier H2 quand > 8, pas de coupe de contenu), complément de la FAQ par questions déjà présentes au brief, retrait de lien invalide (déjà fait en C43 pour le brief). Dans les cas non réparables : avertissement.
5. `shared/relance-sortie.ts` : couper les relances « forme » (`META_DESCRIPTION_RELANCE`, `DIRECT_ANSWER_RELANCE_MOTS`) ; garder uniquement la relance de sortie tronquée (`tronque`). **Attention :** ce fichier est partagé avec d'autres générateurs ; ajouter une option (`relancesForme: false`) passée par la chaîne, ne pas changer le défaut des autres.
6. Stratège (`strateg-brief.ts`) : ramener à 1 appel payant en tout : fusionner `relancerAngle` et `redemanderBrief` dans une seule relance (déjà C43 pour le second).
7. Collecteur : une seule relance. Passe SEO payante (`seoCorrection`) supprimée : les constats SEO deviennent avertissements ou réparations mécaniques.

### 3.3 Lot 2 : publication

1. `quality/seo-avant-publication-io.ts` + `seo-avant-publication.ts` : `appliquerSeoAvantPublication` ne retient plus pour `meta-titre-longueur`, `meta-titre-mot-cle`, `meta-description-longueur`, `h1-dans-le-corps`, `residu-markdown`, `h2-hors-bornes`. Il **corrige** (réutilise `metas-publication.ts`, qui a déjà un repli) ou **écrit un avertissement** dans `reviewNotes`/journal et rend `false` (l'article continue). Seul `meta-titre-marque` retient.
2. `quality/barrieres-publication.ts` : `evaluerBarrieresRelecture` rend deux listes : `bloquantes` (`sortie-tronquee`, `aucun-fait-de-base`, `soft-404`, `section-indisponible`, `porte-qualite` si FOND) et `avertissements` (`moins-de-850-mots`, `h2-hors-plan`, `accroche-trop-proche`, `lisibilite-v2`). Le worker ne retient que pour la première liste.
3. `queue/workers/content-publish-worker.ts` :
   - gardes C2 (`~560`), `relectureObligatoire` (`~600`), origine plan 365 (`~660`) : remplacées, pour un article de la chaîne qui a passé le FOND, par une condition unique « fond OK » ; elles ne retiennent plus pour la forme. Un `reviewedBy` humain reste un feu vert.
   - `autoPlan365` : `verifierPorteSansTolerance` (`plan-365/publication-auto.ts:116`) ne tolère plus « aucun critère non ok » mais « aucun critère FOND non ok ». `verifierConditionsAvantPorte` reste (fact-check = FOND (c)).
   - contrôle des pages « cas » (`analyserArticleCas`) : avertissement.
   - garde fact-check « non vérifié » : reste bloquante (FOND (c)) ; mais une **preuve absente par panne** (job de fact-check pas terminé) doit **reporter** (`moveToDelayed`) et non passer en `needs_review`, pour ne pas créer une file humaine pour une panne.
   - Cadence : inchangée (`MAX_PUBLISH_PER_DAY`, goutte-à-goutte 8-22 h, report par `DelayedError`).
4. Avertissements visibles : champs existants `correctionsARelire` (dépôt), `reviewNotes` de `ReviewQueue` et journal `logStepError`/`journal` ; **aucune migration**. La console « À relire » (`src/features/console-contenus/relire/`) lit déjà `correctionsARelire` ; il faut seulement une liste « Publiés avec avertissements » (lecture, pas de nouvelle table) : à décider en lot 3.

### 3.4 Lot 3 : plafond de coût affiché + essai

Voir § 5 et § 6.

## 4. Redemandes payantes : où il y en a plus d'une, et comment ramener à une

Résumé de `§ 1.5`. Règle de code : un helper `appelUneFois(role)` dans `chaine/roles/commun.ts`, qui compte les appels par rôle dans `CompteurCout` et lève `PlafondAtteintError` à la deuxième tentative demandée par le même rôle. Le compteur a déjà `parRole` ; ajouter `appelsParRole`. Le test de contrat (`roles/contrat-roles.spec.ts`) verrouille « un rôle, au plus un appel de redemande ».

## 5. Plafond de coût par article

Existants : `PLAFOND_COUT_USD = 3` (`contrat-porte.ts:38`), `PLAFOND_COUT_CONTENU_USD = 3` (`roles/commun.ts:51`, doublon), `PLAFOND_ROLE_USD` par rôle (0,15 ; 0,6 ; 1,0 ; 0,9 ; 0,6 ; 0,8 ; 0,4 ; 0,02 — somme > 3 volontairement), `PLAFOND_COUT_RELANCE_USD = 0,5`, `PLAFOND_JOB_USD_DEFAUT = 1,2` (`queue/reprise-et-budget.ts:152`), `PLAFOND_SECURITE_PAR_DEFAUT = 3` (`porte-qualite/plafond-securite.ts`), `COUT_MAX_PORTE_DEFAUT_USD` (réserve de la porte), plafonds de jour (`PLAFOND_JOUR_USD_DEFAUT`, `blog-claude-plafonds.ts` 10 $/jour, 200 $/mois), plafonds de file de mise à jour (60 $, 30 $, 3 $).

Proposition : **une seule valeur, 1,50 $ par article** (`PLAFOND_COUT_ARTICLE_USD`), exportée de `roles/commun.ts` et réutilisée par `contrat-porte.ts` (supprimer le doublon). Les plafonds par rôle sont conservés comme garde-fous mais divisés pour que leur somme reste ≤ 2× le plafond de l'article. Valeur à confirmer avec le propriétaire après l'essai (§ 6) : si le coût médian mesuré est de 0,8 $, 1,50 $ ; sinon recalage sur la mesure (jamais l'inverse, voir la doctrine des cliquets d'`AGENTS.md`).
Comportement : l'atteinte du plafond n'abandonne plus un article déjà écrit ; elle **saute** les étapes restantes non essentielles (réécriture, relance) et va à la porte si la réserve le permet, sinon dépôt avec avertissement « plafond de coût ». Seul un article non écrit (rien à publier) est abandonné.
Affichage : le coût figure déjà dans `journal(...)` (`coutUsd`, `parRole`) et `vue-job.ts`/`vue-console.ts` ; ajouter « coût / plafond » dans la ligne du journal du contenu. Pas de migration.

## 6. Essai hors production, 5 titres, 3 $ au plus

- Script : `scripts/contenu/essai-chaine-souple.ts` (nouveau, **non lancé par la CI**), basé sur `chaine/branchement/essai-chaine-c24.test.ts` (déjà un essai de chaîne). Ports de base **moquées en mémoire** (`PortsChaine` : `enregistrerRefus`, `journaliser`, `deposerEnRelecture`, `memoriserArticle`, `appelerPorte`) ; `appel` réel vers le modèle avec une clé de robot passée par variable d'environnement dédiée (aucune valeur dans le dépôt) ; `DATABASE_URL`/`REDIS_URL` en `stub.invalid` (contrat de `AGENTS.md`).
- Choix des 5 titres : lire `docs/contenu/titres-2027-priorite.csv`, prendre 5 lignes de familles différentes (par exemple une par type de gabarit : guide, comparatif, cas pratique, question courte, sujet réglementé) ; le script les choisit par argument `--ids`.
- Plafond d'essai : `PLAFOND_COUT_ARTICLE_USD` appliqué par titre et **un compteur global** de 3 $ qui arrête l'essai au cinquième titre si dépassé.
- Sortie, une ligne par titre : identifiant, **état final** (`publie`/`a_relire`/`abandonne`/`reporte`), **liste des avertissements de forme**, **liste des retenues FOND**, **coût par rôle et total**. Fin : total, et **échec du script (code 1) si un seul titre est retenu ou abandonné pour une raison de FORME**.
- Preuve attendue : 5 titres sans retenue de forme ; au moins un avertissement visible ; coût total ≤ 3 $.

## 7. Tests à modifier ou à ajouter

À modifier : `chaine/orchestrateur.test.ts` (1651 lignes : cas « abandon pour forme » → « avertissement »), `orchestrateur-c37e.test.ts`, `orchestrateur-q7.test.ts`, `lot-porte.test.ts`, `chaine/plafond-forme-separe.test.ts`, `chaine/contrat-porte.spec.ts` (nouvelles actions), `chaine/roles/contrat-roles.spec.ts`, `chaine/roles/forme-tous-roles.test.ts`, `chaine/branchement/__tests__/reparation-avant-porte.test.ts`, `quality/__tests__/` pour `seo-avant-publication` et `barrieres-publication`, tests du worker de publication.
À ajouter : `chaine/fond-forme.spec.ts` (liste fermée des codes FOND ; tout code inconnu est FORME), `appel-unique-par-role.spec.ts`, `publication-forme-non-bloquante.spec.ts` (worker : un article avec 7 écarts de forme est publié, avec avertissements ; un article avec une faute FOND est retenu), `plafond-article-unique.spec.ts`.
Non touchés : `tests/unit/ci/*`.

## 8. Découpage en lots livrables seuls

1. **Lot 1 : chaîne + porte** (3.2, § 4, § 5 sans l'affichage). Livrable seul : les articles arrivent en relecture sans abandon pour la forme ; la publication ne change pas encore.
2. **Lot 2 : publication** (3.3). Dépend du lot 1 pour la classification ; livrable après lui. Active la publication automatique sur le FOND.
3. **Lot 3 : essai + affichage du plafond + liste « Publiés avec avertissements »** (§ 5 affichage, § 6).

## 9. Drapeaux d'environnement (actions du propriétaire, rien n'est changé par le code)

Relevés : `CONTENT_QUALITY_GATE_ENABLED` (éteint = journal seul ; ne pas l'allumer tant que le lot 2 n'est pas livré), `CONTENT_PORTE_QUALITE` (10 lectures), `CONTENT_CHAINE_EDITORIALE`, `CONTENT_PILOTAGE_SEO`, `CONTENT_EQUIPE_EDITORIALE`, réglage de publication automatique du plan 365 (`publicationAutoPlan365Allumee`), `MAX_PUBLISH_PER_DAY` (env + console), politiques `publicationSansRelectureAutorisee` et `relectureObligatoire` (console), `publication_auto_par_type` (`ContentGenConfig`, `chaine/publication-auto.ts` : éteint par défaut, exige 50 relectures humaines et Wilson ≥ 85 % : **cette condition par type est un autre verrou qui retiendra les articles même après le lot 2 ; à lever ou à contourner par décision du propriétaire**). Les noms exacts et les valeurs à poser sont à confirmer par lecture du worker avant la mise en ligne.

## 10. Risques

- **R1 : laisser passer un fait inventé.** Ne jamais assouplir la garde fact-check, `chiffre_*`, `faq_question_inventee`, B04. Un vérificateur « illisible » ne doit pas devenir « vérifié ». Mitigation : liste FOND fermée + test dédié ; un vérificateur illisible reporte l'article (une relance), sinon retenue.
- **R2 : classer FORME ce qui est FOND** (critères de porte B05-B07, `intention_non_respectee`, `doublon_semantique`, `plagiat`). Mitigation : lecture critère par critère en lot 1, défaut prudent = FOND si doute.
- **R3 : réparation mécanique qui ajoute un fait.** `reparer-forme.ts` doit rester sans ajout de chiffre ni de nom ; test existant à conserver.
- **R4 : publication sans relecture d'un défaut de ton ou de prix.** Le prix reste FOND (e) ; ajouter un test sur `price-gate`.
- **R5 : volume.** La cadence existante limite le dégât, mais un défaut de fond systématique publierait N articles par jour : prévoir un coupe-circuit (déjà `coupe_circuit`) sur le taux d'avertissements FOND des dernières 24 h.
- **R6 : code dupliqué** (`lancerContenu` / `lancerRelecture`) : une modification oubliée d'un côté crée deux comportements.
- **R7 : verrou `publication_auto_par_type`** (§ 9).

## 11. Fichiers que le futur code ne doit PAS toucher

`.github/workflows/*` (dont `deploy-coolify.yml`, `garde-file-pret.yml`), `tests/unit/ci/*`, `src/env.ts`, `src/lib/refonte/pages.ts`, `src/server/content-gen/shared/meta-length.ts`, `src/server/content-gen/shared/titre-unique.ts`, et `prisma/` (**aucune migration prévue** : avertissements dans `correctionsARelire`, `reviewNotes` et le journal existants).

## 12. Ce que cette première version n'a pas lu

Les critères B01-B17 un par un ; les listes de problèmes de `redacteur.ts`, `structure-hn.ts`, `seo-article.ts` ; le détail des lignes 700-935 du worker ; `price-gate.ts` ; l'origine réelle du réglage de publication automatique du plan 365. À compléter avant d'écrire du code.
