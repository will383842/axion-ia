# C44 lot 1 : bilan (chaîne d'articles et porte souples)

Branche `blog/c44-lot1-chaine-souple`, § 3.2 points 1 à 7 du plan `C44-PLAN-CHAINE-SOUPLE.md`.

## Règle appliquée

Seul le FOND bloque : (a) sujet sans matière, (b) erreur de marque, (c) fait, chiffre, client ou témoignage inventé ou sans source, (d) contenu interdit ou à risque juridique, (e) prix contraire à `pricing.ts`. La forme est corrigée par le code ou notée en avertissement. Au plus une redemande payante par étape.

## Ce qui est fait

1. **Classement** `chaine/fond-forme.ts` (`classerFondForme`, `CODES_FOND`, `tousForme`). La branche `origin/blog/c44-1a-fond-forme` ne contenait que le plan : le fichier est créé ici avec les 8 codes FOND de l'ancien `PROBLEMES_GRAVES`, qui lit désormais `CODES_FOND`. À rapprocher de la livraison de l'autre tâche (même contrat, 3 exports).
2. **Orchestrateur**, `lancerContenu` ET `lancerRelecture`, modifiés des deux côtés :
   - une correction globale non grave n'abandonne plus (elle est avertissement) ;
   - rôle expert `illisible` : article gardé + avertissement ; expert `abandonner` : n'abandonne que pour un code FOND (`codeRefusEstFond`) ; « réécriture demandée sans correction localisée » : avertissement ;
   - vérificateur en défaut sans correction : abandon seulement si le code est FOND ; éditeur `illisible` : article d'avant gardé ;
   - vérificateur `illisible` et rédacteur `illisible` : **abandon conservé** (risque R1 du plan : un vérificateur illisible ne devient pas « vérifié ») ;
   - `deposer()` : un avertissement ne force plus la relecture humaine ; elle reste obligatoire si le brief l'exige, si la porte n'autorise pas et que l'échec n'est pas de forme seule, ou si un défaut de FOND n'a pas pu être corrigé (plafond de coût) ;
   - plafond de coût `PLAFOND_COUT_ARTICLE_USD = 1.5` (`roles/commun.ts`) : atteint, la réécriture est **sautée** (corrections notées), la porte juge quand même, l'article n'est pas abandonné. Un défaut de FOND non corrigé impose la relecture humaine.
3. **Porte** (`contrat-porte.ts`, module pur) : nouvelle action `publier_apres_avertissements` quand tous les échecs sont de FORME, aucun critère non évalué, note ≥ 70. `CRITERES_FOND = B01, B02, B03, B04, B06, B15` ; tout autre critère (dont B05 intention, B07 apport, et les corrigeables B08, B10, B11, B13, B16) est de forme. B06 (unicité, plagiat) est rangé FOND par prudence (R2). `MAX_REECRITURES = 1`, `PLAFOND_COUT_USD = 1.5`.
4. **`roles/commun.ts`** : `MAX_REECRITURES_FORME = 0`, `MAX_REECRITURES = 1`. Une correction demandée par la porte compte comme réécriture de fond (sinon boucle porte → avertissement → porte).
5. **Réparations mécaniques** `chaine/branchement/reparation-mecanique.ts`, appelées par `reparerFormeAvantPorte` après `reparerForme` : méta coupée à 160 sur fin de phrase ou de mot, H1 retiré du corps, résidus markdown retirés, H2 au-delà du 8e rétrogradés en H3 (aucun contenu coupé). Aucun fait ni chiffre ajouté.
6. **`shared/relance-sortie.ts`** : option `relancesForme: false` (défaut `true`, les autres générateurs inchangés). Elle coupe la relance pour méta hors norme et garde la relance de sortie tronquée.
7. **Stratège** : une seule relance payante pour tout le rôle (angle OU brief refusé). **Collecteur** : une seule relance en tout (correction JSON ou relance du dossier ; la relance du dossier n'a plus de seconde correction JSON). **Passe SEO payante** retirée : les constats « à corriger » deviennent avertissements.

## Ce qui reste / non fait

- **`relancesForme:false` n'est passé nulle part** : la chaîne n'appelle pas `generateAvecRelance` (elle passe par `appelerRole`/`lireJsonAvecUneCorrection`). L'option est prête pour le lot qui branchera les générateurs concernés.
- **Plafond dur** : `PLAFOND_COUT_CONTENU_USD` (compteur, lève `PlafondAtteintError`) reste à 3 $ comme filet. Le plafond « souple » de 1,5 $ saute la réécriture ; le dur reste un abandon. Les plafonds par rôle ne sont pas divisés (plan § 5) : à décider après l'essai (lot 3).
- Le code mort de la passe SEO payante (`seoRepli`, `seoPossible = false`) n'est pas supprimé ; le champ de port `seoCorrection` est conservé, sans effet.
- Réparations mécaniques non faites : complément de la méta sous 110 depuis la réponse directe (déjà tirée de celle-ci), complément de la FAQ par questions du brief, retrait de lien invalide.
- `deposer()` ne publie rien : la cadence et la publication relèvent du lot 2 (fichiers non touchés : `seo-avant-publication*`, `barrieres-publication`, `content-publish-worker`, `plan-365/publication-auto`).
- Affichage « coût / plafond » dans la ligne du journal : lot 3.

## Tests

Mis à jour (ils figeaient 2 réécritures, 3 $, rejet strict de la forme, abandon sur édition illisible) : `contrat-porte.spec`, `plafonds-figes`, `commun.test`, `plafond-forme-separe`, `orchestrateur.test`, `orchestrateur-c37e`, `orchestrateur-q7`, `lot-porte`, `reparation-avant-porte`. Ajoutés : `fond-forme.spec`, `plafond-article-unique.spec`, `reparation-mecanique.test`, cas `relancesForme` dans `relance-sortie.test`.

## Risques

- R1 : un défaut de FOND qui n'a pas pu être réécrit (plafond de coût) part en relecture humaine obligatoire, jamais publié seul.
- R2 : B07 (apport original absent) et B05 (intention) sont classés FORME ; à reconfirmer par le propriétaire.
- R6 : les deux voies sont modifiées à l'identique, mais `lancerRelecture` garde `relectureObligatoire: true` (texte humain).
