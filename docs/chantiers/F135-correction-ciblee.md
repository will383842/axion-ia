# F135 · Corriger un article au lieu de le réécrire

## 1. Décision

**Recommandation : C en deux lots. Cette PR = lot 1 = A (correction ciblée par IA) + version d'avant conservée et restaurable.** B (correction à la main) = lot 2, une autre PR.

- Cause confirmée : `genererArticle` (content-gen-worker.ts l.1549) ne transmet que l'ancien titre, l'ancien metaTitle et la consigne. L'ancien `bodyHtml` ne part jamais au modèle.
- Tous les contrôles (doctrine, vérification des faits, plagiat, barrières, porte) sont déjà en aval de `output`. Remplacer `generator.generate` par une correction les rejoue donc tous, sans nouvelle porte d'entrée.
- B demande un éditeur, une nouvelle entrée de job et un enfilage : plus gros, et inutile pour réparer le défaut constaté.
- Pas de migration, pas de changement de forme de job BullMQ, aucun interrupteur touché.
- Types corrigés dans ce lot : `blog_from_title`, `blog_from_keywords`, `blog_article` (même formule de note). Les autres types gardent la réécriture actuelle, mais leur version d'avant est conservée. `blog_from_rss` et `comparison` ont des paramètres de note différents : lot suivant.

## 2. Fichiers à créer

**`src/server/content-gen/correction/correction-ciblee.ts`** (pur, sans IO)

- `sortieCorrigeable(contentType, prev): boolean` : type de la liste ET `title` + `bodyHtml` non vides.
- `promptCorrection({ consigne, prev, refuses? }): { systemPrompt, userPrompt }`
- `lireReponseCorrection(raw): ReponseCorrection | null` (via `parseLlmJsonSafe` + Zod) : `{ remplacements: {cherche, remplace}[], champs: {title?, metaTitle?, metaDescription?, directAnswer?, keyTakeaway?, faq?}, sourcesARetirer: string[], nonTraites: string[] }`
- `appliquerRemplacements(html, liste): { html, appliques: number, refuses: {cherche, motif}[] }`
- `retirerSources(html, urls): string` : retire le lien en gardant son texte, et retire le `<li>` de la section Sources.
- `avecVersions(nouvelle, prev, colonnes, { ajouter: boolean })` : pose `versionsPrecedentes`.

**`src/server/content-gen/correction/corriger-article.ts`** (IO par ports)

- `corrigerArticle(entree, { generer, checkDoctrine }): Promise<GeneratorOutput>`
- `class CorrectionImpossibleError extends Error`, avec `this.name` fixé.

## 3. Fichiers à modifier

1. **`generators/types.ts`** : champs optionnels `versionsPrecedentes?`, `sourcesRetirees?: string[]`, `correctionHumaine?: { pointsNonTraites: string[]; appliques: number }`.
2. **`queue/workers/content-gen-worker.ts`**
   - `genererArticle` : après `leverSiAnnule`, si `consigneEstDemandeHumaine(improvementFeedback) && sortieCorrigeable(contentType, prevOutput)`, appeler `corrigerArticle` ; sinon `generator.generate` avec des arguments inchangés. Envelopper les DEUX résultats par `avecVersions` (`ajouter` = demande humaine ; sinon simple héritage).
   - `renvoyer` (l.2092, voie équipe) : si le texte vient d'une correction, lever l'erreur existante « Renvoi sans réécriture possible… » AVANT les remises à zéro. Sinon l'équipe régénérerait tout.
   - `retoucherSortie` (l.1962) : passer `excludeUrls: output.sourcesRetirees`.
   - `catch` commun (l.3108) : branche `CorrectionImpossibleError` après `etatExecution` et avant `failed` (voir § 5).
3. **`quality/intent-enforcement.ts`** : `excludeUrls?: ReadonlyArray<string>`. Demander `manque + excludeUrls.length` liens, filtrer sur l'URL, puis `slice`. Sans ce champ, résultat identique à aujourd'hui.
4. **`server/actions/content-gen/review.ts`** : action `restaurerVersionPrecedente(id, index): Promise<ResultatAction>`.
5. **`quality/demande-humaine.ts`** : `SUCCES_DEMANDE_ENVOYEE` dit « corrigé » et non « réécrit », sans le promettre pour les types non corrigés.
6. **`…/review-queue/[id]/page.tsx` et `_v2/ReviewDetailV2.tsx`** : encadré « Points non traités » ; « Version d'avant » (date, note, texte) avec bouton Restaurer, via `FormulaireAvecRefus`. Exclure `versionsPrecedentes` du JSON brut affiché (l.205).

## 4. Règles de la correction

- Appel : `routerGenerate` via `generateAvecRelance`, `role: "text"`, `blogClaudeRole: "ecriture"`, `responseFormatJson: true` (le prompt doit contenir le mot « json »). Donc mêmes plafonds que la génération.
- Le prompt reçoit l'ancien HTML tel quel entre délimiteurs. Il exige : seulement les points demandés ; `cherche` recopié mot pour mot ; jamais de « (source : Axion-IA…) » ; aucun chiffre ni URL inventé ; point infaisable → `nonTraites`.
- `cherche` doit exister exactement UNE fois dans l'original : essai exact, puis espaces / insécables / `&nbsp;` équivalents. Introuvable, ambigu, trop court (< 15 caractères) ou chevauchant : refusé.
- Positions calculées sur l'original, appliquées de la fin vers le début par `slice`. Jamais `String.replace` avec une chaîne (piège `$&`).
- Étendue : si les `cherche` dépassent 50 % du corps, `CorrectionImpossibleError` « utilisez Régénérer ».
- URL externe absente de l'ancien corps et de la consigne : remplacement refusé. Jetons `{{price:…}}` : aucun créé, aucun changé en montant.
- S'il y a des refus : UNE seule relance avec leur liste, puis application partielle. Le reste va dans `pointsNonTraites`, affiché et journalisé.
- Slug jamais modifié. Titre et métas seulement si présents dans `champs`.
- Ensuite : `sanitizeContentGenHtmlSansH1`, puis recalcul de bodyText, wordCount, temps de lecture, lisibilité, doctrine, SEO, note, soft-404, tier et villes, avec les formules de la fin de `blog-from-title.ts`. NE PAS rappeler `injectExternalLinks`, `appendSourcesSection` ni `injectInternalLinks`.
- `plannedH2Count` ajusté du nombre de H2 ajoutés ou retirés.

## 5. Invariants

1. **Liste blanche** : la sortie corrigée est construite champ par champ, JAMAIS par `{...prevOutput}`. Sinon les anciennes preuves (marqueur de fact-check, `affirmations`, `sourcesFactCheck`, `barrieresRelecture`, `equipe`, dérogation) couvriraient un texte non vérifié.
2. `versionsPrecedentes` est porté par l'objet `output`, pas ajouté à `persistedOutput`. Sinon `sauvegarderBrouillon` (plafond Claude atteint en aval) écrase l'ancien texte sans copie.
3. Une version = `{ enregistreeLe, motif, sortie, qualityScore, seoScore, readabilityScore, plagiarismScore, doctrineCheckPassed }`. `sortie` = ancien JSON complet sans `versionsPrecedentes` ni `judgeIssues`. 5 au plus, sans imbrication.
4. Coût et jetons de la sortie = cette passe seulement, relance comprise. Le compteur mensuel existant suffit : ne pas ajouter un second `addQualityLoopSpend`.
5. Une demande humaine finit toujours en `needs_review` (l.2893, ne pas toucher). Jamais `approved`.
6. Correction impossible : `ecrireSiProprietaire({ status: "needs_review", errorMessage, completedAt, costUsd, outputJsonRaw: prevOutput sans judgeIssues })`, puis `rendreFicheALaRelecture`, `compterDepenseArret`, libération des verrous comme les autres sorties du catch, `return`. Pas de relance BullMQ, donc pas de second paiement.

**Restauration** : `requireAdmin` + Zod ; transaction ; fiche `pending` ; job `needs_review` ou `failed`. Écriture conditionnelle sur `startedAt`, `qualityImprovementAttempts` et `updatedAt` lus : 0 ligne = refus lisible. C'est un échange : le texte actuel devient une version, l'ancienne revient avec SES notes et SES preuves. Retirer `derogationReserves` et `judgeIssues`, puis `logActivity`. Ni approbation, ni enfilage.

## 6. Cas limites

| Cas                                                  | Comportement                                                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Double clic                                          | `updateMany` sur `pending` existant : un seul envoi                                                                                    |
| Approbation pendant la correction                    | refusée par `STATUTS_JOB_EN_REECRITURE` (existant)                                                                                     |
| Annulation ou relance pendant l'appel                | jeton `startedAt` : rien n'est écrit                                                                                                   |
| Job relancé par le balayage                          | même clé `content-gen-improve-<n>-<job>` ; `judgeIssues` encore là, donc correction rejouée sur l'ANCIEN texte, sans version en double |
| Rejeu après la fin                                   | `STATUTS_DEJA_SORTI_DE_GENERATION` (existant)                                                                                          |
| Panne du fournisseur                                 | catch existant : `failed`, ancien texte intact, fiche rendue                                                                           |
| JSON illisible, sortie encore tronquée, 0 changement | `CorrectionImpossibleError`, ancien texte intact                                                                                       |
| Plafond Claude après correction                      | brouillon sauvé avec ses versions, repris ensuite                                                                                      |
| 2e demande                                           | part du texte corrigé, ajoute une 2e version ; limite d'essais inchangée                                                               |
| Passe automatique ultérieure                         | hérite des versions et de `sourcesRetirees`                                                                                            |

## 7. Tests (Vitest, ciblés)

- `correction/__tests__/correction-ciblee.spec.ts` : unique, introuvable, ambigu, chevauchant, `$&`, `&nbsp;`, étendue > 50 %, URL inventée, jeton prix, source retirée, 5 versions sans imbrication ; hors passages visés, HTML identique.
- `correction/__tests__/corriger-article.spec.ts` : relance unique, coût cumulé, JSON illisible, tronqué, aucune ancienne preuve dans la sortie.
- `queue/workers/__tests__/correction-humaine-worker.spec.ts` :
  - demande humaine : `generator.generate` non appelé ; première génération et passe automatique : appelé avec les mêmes arguments qu'avant ;
  - échec : ancien texte intact, fiche `pending`, pas de relance ; plafond Claude : version présente dans le brouillon ; type non corrigé : version conservée ;
  - voie équipe : l'erreur traverse `premiereEcriture` et un renvoi ne régénère pas.
- `intent-enforcement` : URL exclue non réinjectée ; sans `excludeUrls`, sortie inchangée.
- `review-restauration.spec.ts` : accès, index invalide, concurrence, échange aller-retour, aucun enfilage.
- Régression du cas réel (texte fictif, dépôt public) : 6 points, rubriques identiques, source retirée absente, aucun « stat-axion ».
- À relancer : `demande-humaine*`, `garde-humaine-boucle`, `equipe-editoriale-worker.integration`, `content-gen-worker-stalled`, `review*.spec`. Adapter un test seulement s'il fige le texte du message ou la réécriture sur demande humaine.

Ordre de codage : module pur + tests ; `corriger-article` ; worker ; `excludeUrls` ; restauration ; écran.

## 8. Hors périmètre

Option B ; types RSS, comparison, guide et autres ; nombre d'essais et plafonds ; boucle automatique ; Régénérer ; récupération de l'article déjà écrasé en prod (cette PR ne le rend pas).

## 9. Non vérifié

- État des interrupteurs en prod (équipe éditoriale, Claude, fact-check) et longueur réelle des articles face à `maxTokens`.
- Voie équipe : les étapes AVANT l'écriture semblent rester payées lors d'une correction. Non chiffré ; ne pas les court-circuiter ici.
- `premiereEcriture` relance l'erreur telle quelle d'après un grep ; `orchestration.ts` l.267-274 enveloppe certaines erreurs en `ErreurEquipeTransitoire`. Le test du § 7 doit trancher.
- Après restauration : je n'ai pas vérifié si la porte recalcule son verdict ou garde celui du texte remplacé. L'empreinte (`porte-qualite/empreinte.ts`) permet de voir l'écart. À contrôler avant de coder le bouton.
- Régénérer : je n'ai pas vérifié s'il réutilise le même job et donc écrase encore le texte. À traiter à part.
- Les seuils 15 caractères, 50 % et 5 versions sont mes choix, pas des mesures.

## 10. Relecture

Données et dépense concernées : auditeur Opus obligatoire avant fusion, surtout sur les invariants 1, 2 et 6 et sur la restauration.

## 11. Partage du travail (deux codeurs en parallèle)

`correction/versions.ts` et les champs de `generators/types.ts` sont DÉJÀ dans la branche : c'est le contrat commun, il remplace `avecVersions` du § 2 (les colonnes `factCheckScore` et `editorialScore` suivent aussi la version).

- Codeur A, branche `feat/f135-corriger-au-lieu-de-reecrire` : § 3 points 2, 3, 5 ; § 4 ; § 5 ; leurs tests.
- Codeur B, branche `feat/f135b-restaurer-version` : § 3 points 4 et 6, la restauration du § 5, leurs tests et ceux de `versions.ts`.
  Ce fichier est retiré avant la fusion.
