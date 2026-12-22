# C44, lot 2 : la publication devient souple (bilan)

Branche `blog/c44-lot2-publication-souple`. Section du plan : § 3.3, points 1 à 4, plus la décision R7 du propriétaire.

## Fait

1. **`chaine/fond-forme.ts`** : la branche `blog/c44-1a-fond-forme` ne contenait pas le fichier (seulement un test). Il est créé ici avec les 3 exports demandés (`classerFondForme`, `CODES_FOND`, `tousForme`) et les codes FOND de `PROBLEMES_GRAVES`, plus `pas_de_matiere`, `dossier_insuffisant`, `fait_non_source`, `h1_marque_ou_separateur`, `meta-titre-marque`, `prix_hors_grille` et les critères de porte B01, B03, B15. Au moment de fusionner, il faudra choisir entre cette version et celle du lot 1a.
2. **`seo-avant-publication-io.ts`** : seul `meta-titre-marque` retient. Les autres écarts (longueurs, mot-clé, H1, Markdown, H2) sont écrits au journal et dans `reviewNotes` (`[SEO avertissement]`), et l'article continue. Les métas sont déjà corrigées en amont par `preparerMetas`.
3. **`barrieres-publication.ts`** : nouveaux `separerBarrieres` et `evaluerBarrieres` rendent `bloquantes` et `avertissements`. Avertissements : `moins-de-850-mots`, `h2-hors-plan`, `accroche-trop-proche`, `lisibilite-v2`, `image-hero`. `evaluerBarrieresRelecture` garde sa forme (liste complète) pour ses autres appelants. Le worker de génération (`content-gen-worker.ts`) ne passe plus en relecture que pour les bloquantes.
4. **Worker de publication** :
   - formules refusées (`formule-refusee:`) : avertissement ; les interdits de doctrine restent bloquants ;
   - `verifierPorteSansTolerance` ne regarde que le FOND (motifs et critères de fond, retenue par verdict `a_corriger`/`bloque` dont tous les motifs sont de forme) ; `avertissementsPorte` liste les critères de forme, notés au journal ;
   - preuve de fact-check absente **par panne** (aucun verdict rendu au journal du job, moins de 6 h après sa création) : `moveToDelayed` de 15 min puis `DelayedError`, au lieu de la relecture humaine ; un verdict avec réserves, ou une panne de plus de 6 h, retient comme avant ;
   - cadence inchangée (`MAX_PUBLISH_PER_DAY`, goutte-à-goutte 8-22 h).
5. **R7** :
   - `quality/publication-auto-blog.ts` (pur) : `blog_article`, `blog_from_keywords`, `blog_from_title`, `blog_from_rss`. Pour eux, C2, `relectureObligatoire` et la garde d'origine plan 365 ne retiennent plus ; le fond reste contrôlé (fact-check, doctrine, porte, SEO marque).
   - **Interrupteur** : case « Publication automatique des articles du BLOG » dans Contenu, Règles de publication (champ `publicationAutoBlog` de la configuration `policies`, JSON existant : **aucune migration**). Champ absent = allumé ; décoché = relecture obligatoire comme avant.
   - `chaine/publication-auto.ts` : le blog n'est plus soumis aux 50 relectures, Wilson, abandon relu et indicateurs. Réseaux sociaux et e-mails les gardent (test ajouté).
   - Chaque publication automatique du blog écrit au journal des générations (`generation_logs`) : « Publication automatique du blog (sans relecture humaine, fond validé) », avec `publication_auto_blog: true`.

## Tests

Ajoutés ou modifiés : `barrieres-separees.spec.ts`, `preuve-en-panne.spec.ts`, `plan-365/__tests__/publication-auto.spec.ts` (fond seul), `chaine/publication-auto.spec.ts` (type réseau pour le verrou, blog sans verrou), `content-publish-worker-plan-365.spec.ts` (nouveau groupe « blog R7 »). `annulation-job-publication.spec.ts` et `content-publish-worker-indexation-auto.spec.ts` : la politique de test coupe `publicationAutoBlog`, parce qu'elles figent la relecture d'avant. `tsc` propre, eslint propre, 396 fichiers de tests ciblés verts.

## Reste

- Lot 3 : liste « Publiés avec avertissements » dans la console ; les avertissements sont dans le journal et `reviewNotes`.
- Le routeur `routerPublicationAuto` n'est appelé par aucun code de production (seulement des tests) : le verrou des 50 relectures n'agit pas en prod. La levée R7 s'applique donc dans le module et dans le worker de publication ; elle ne change rien d'effectif côté module.
- Le lot 1 (orchestrateur, porte, rôles) doit livrer l'approbation automatique des articles du blog qui passent le fond ; ce lot-ci n'agit que sur la publication.

## Non vérifié

- Aucun essai en environnement réel ni en préproduction ; seulement des tests unitaires avec mocks.
- La détection de panne s'appuie sur les lignes du journal « Fact-check par Claude … » ; si le libellé change dans le worker de génération, la détection ne verra plus de verdict et reportera pendant 6 h.
- Critères de porte classés FORME sans lecture approfondie : B05 (intention), B06 (unicité), B07 (apport original), B08, B11*, B13, B14. B07 pourrait relever de (a) « sujet sans matière » ; à trancher.

## Risques

- **Publication automatique du blog sans relecture par défaut** (interrupteur absent = allumé). Elle ne se déclenche pourtant qu'avec preuve de faits (fact-check Claude actif et marqueur posé) : sans elle, la porte retient (`porte_faits_non_verifies`). Pour couper : décocher la case.
- Le contrôle des études de cas (`analyserArticleCas`, faux témoignage, chiffre sans source) reste **bloquant**, contrairement au plan (§ 3.3 : « avertissement »), parce que c'est du FOND (c). Même chose pour les interdits de doctrine et la politique « Journée IA ». À confirmer.
- L'**indexation** à la naissance garde l'ancienne règle stricte (`verifierPorteSansCritereTolere`) : un article publié avec un avertissement de forme naît `noindex,follow`. Décision à prendre.
- `moveToDelayed` d'un job dont la panne dure : bornée à 6 h, puis relecture humaine.
- Prettier/eslint exécutés ; `pnpm pre-pr` non lancé.
