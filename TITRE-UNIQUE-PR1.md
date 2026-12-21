Tu travailles dans le dépôt PUBLIC will383842/axion-ia. Rien de privé, aucun montant, aucun nom de client. Tu ne touches que du code serveur et des scripts (pas de rendu Next.js).

But : appliquer le §2 (PR-1, étapes 1 à 7) du plan « titre unique pour les 21 types », recopié plus bas. Le plan fait foi. N'applique QUE PR-1.

Départ :
1. git fetch ; branche feat/titre-unique-21-types depuis origin/main à jour.
2. gh pr view 4302 --json state : si elle n'est pas MERGED, code quand même mais signale-le dans la description de la PR.
3. Cherche la PR C22 (branche fix/porte-qualite-actus). Si elle n'est pas fusionnée, ne crée ni ne modifie generators/blog-from-rss-porte.ts, et écris-le dans la description.

Règles absolues :
- Le code ne coupe JAMAIS un titre : plus de clampTitle sur un metaTitle ou un H1 neuf. Un défaut qui reste part tel quel ; B11 le retient avec un motif lisible.
- Une seule source : src/server/content-gen/shared/titre-unique.ts. Recopie à l'identique les textes META_TITLE_RULE et H1_RULE du plan. Tous les prompts de génération interpolent REGLE_TITRES_PROMPT.
- Aucun nouvel appel au modèle : ajoute verifierMetaTitre et verifierH1 aux conditions des boucles de correction existantes.
- Ne modifie PAS : src/lib/seo.ts, keyword-selector, sujet-cible, CorpsHub, brand-voice.ts, positionnement.ts, docs/contenu/titres-2027-priorite.csv. Ne change aucun seuil de la porte qualité hors des longueurs de titre (H1 45-70, metaTitle 38-45). Ne change aucune énumération ni forme de job BullMQ. Aucune migration.
- Contrôles de titre étendus aux 21 types ; les contrôles metaDescription et H2 restent sur leurs 7 types.
- Slug : slugNouvelArticle seulement pour un NOUVEL article (!refreshArticleId && !existingArticle). Le chemin refresh reste identique.
- guide-conviction.ts:52 : retire seulement « Titres courts, à la troisième personne. ».
- metaTitleDepuisQuestion renvoie string | null : corrige execution-io.ts:305 et depot-adaptateurs.ts:173 avec `?? ""`.
- Écris tous les tests du §2 étape 7, dont le test de garde chaine/branchement/__tests__/titres-2027-meta-titre.garde.test.ts. Pour les entrées de TITRES_2027_PRIORITE : null ou unité entière de 38 à 45 caractères, jamais de coupe, marque présente au rendu et 60 caractères au plus. Les contrôles H1 et part de questions sont désactivés (skipIf) tant que le CSV V2 n'est pas là.
- Vérifie en local : pnpm vitest run <fichiers touchés> ; pnpm eslint <fichiers touchés> ; pnpm tsc --noEmit. Jamais la suite complète ni le build. Pas de git worktree.
- Commits en français, petits, poussés au fur et à mesure.
- Ouvre une PR en BROUILLON intitulée « feat(contenus) : règle de titre unique pour les 21 types (H1 45-70, metaTitle 38-45, jamais coupé) ». Description : liste des fichiers ; conflits (#4302, C22, #3112, #3387) ; risques du §6 ; la note « 142 H1 du CSV actuel dépassent 70 : mise en ligne seulement si la chaîne 2027 n'a rien lancé, ou après le CSV V2 ». Ne la passe PAS en « prête » : la Tour s'en charge après les relectures.
- À la fin, rends : les fichiers modifiés, les tests ajoutés avec leur résultat, et chaque écart au plan avec sa raison. Si un point du plan est impossible ou ambigu, arrête-toi sur ce point, écris pourquoi et continue le reste. Ne devine pas.

=== PLAN §2 ===
```
## 2. PR-1 : socle du titre unique

Branche : `feat/titre-unique-21-types`, partie d'`origin/main` APRÈS la fusion de #4302 (C21) et de C22 (voir §5).

### Étape 1 : la source unique

**1.1 `src/server/content-gen/shared/titre-unique.ts` (NOUVEAU).** Module pur : aucune entrée-sortie, aucun import de meta-length.
- `export const LONGUEUR_TITRE = { metaTitle: { min: 38, max: 45 }, h1: { min: 45, max: 70 }, titleAffiche: { max: 60 } } as const;`
- `export const MARQUE_SUFFIXE = " · Axion-IA.com";`. C'est la même chaîne que `seo.ts:312`, qui n'est pas exportée ; un test les compare.
- `export const PART_MAX_QUESTIONS = 0.4;`
- `MOTS_OUTILS_FIN` : réimporter `MOTS_OUTILS` exporté par `article-quality.ts` (une seule liste). Vérifier qu'elle contient au moins : de, des, du, la, le, les, pour, avec, en, et, ou, à, au, aux, sur, dans, par.
- `export const TYPES_TITRE_UNIQUE = REGISTERED_CONTENT_TYPE_NAMES;`, importé de `generators/registered-types.ts` (module léger).
- `export const TYPES_LOCAUX` : liste exacte des types locaux, dressée depuis registered-types (noms contenant « ville » ou « local »). Elle est figée ici et testée.
- `export const META_TITLE_RULE`, à recopier À L'IDENTIQUE :
  ```
  "metaTitle" : titre de la page dans Google, de 38 à 45 caractères espaces compris, SANS la marque (la page ajoute « · Axion-IA.com »). Phrase entière et autonome : jamais un début de phrase coupé, jamais de points de suspension, jamais un mot-outil en dernier mot (de, des, du, la, le, les, pour, avec, en, et, ou, à, au, aux, sur, dans, par). Le mot-clé principal figure dans les 3 premiers mots ; « IA » n'est pas obligatoire en tête. Nomme le gain concret pour l'organisation (temps rendu, erreurs évitées, coûts maîtrisés, clients mieux servis), sans jargon ni calque anglais (« Best … for … », « Top 10 … in … », « Pain point → solution » interdits). Ville seulement si la page est locale. Pas de question si le H1 en est déjà une. Ce n'est PAS le H1 recopié : reformule plus court.
  ```
- `export const H1_RULE`, à recopier À L'IDENTIQUE :
  ```
  "title" (H1) : de 45 à 70 caractères, une phrase entière, vouvoiement, mot-clé dans les 3 premiers mots, gain nommé ; ville seulement si la page est locale. Au plus 4 titres sur 10 sont des questions : préfère l'affirmation quand le sujet le permet.
  ```
- `export const REGLE_TITRES_PROMPT = \`${H1_RULE}\n${META_TITLE_RULE}\`;` : c'est le bloc que TOUS les générateurs interpolent.
- `export type DefautMetaTitre = "vide" | "longueur" | "marque" | "points_suspension" | "fin_mot_outil" | "mot_cle_loin";`
- `export function verifierMetaTitre(mt, opts?: { motCle?: string | null }): DefautMetaTitre[]` :
  - vide → `["vide"]` ;
  - hors 38-45 → "longueur" ;
  - `/Axion[-\s\u00a0\u202f]?IA/i` → "marque" ;
  - fin sur « … » ou « ... » → "points_suspension" ;
  - dernier mot (en minuscules, sans ponctuation) dans MOTS_OUTILS_FIN → "fin_mot_outil" ;
  - si un motCle est donné : son premier mot significatif doit figurer parmi les 3 premiers mots du metaTitle, sinon → "mot_cle_loin". On normalise des deux côtés (minuscules, sans accents) et on ignore les mots vides de `chaine/branchement/slug-seo.ts` ; il faut exporter cet ensemble, en lecture seule.
- `export function verifierH1(h1): Array<"vide" | "longueur" | "points_suspension">` : bornes de 45 à 70.
- `export function extraireUniteEntiere(texte): string | null`, dans l'ordre :
  1. la partie avant le premier « : », « — » ou « – », si elle fait de 38 à 45 caractères et passe `verifierMetaTitre` sans défaut ;
  2. sinon le texte entier, s'il fait de 38 à 45 caractères et passe sans défaut ;
  3. sinon `null`.

  **Ne coupe jamais.**
- `export function partDeQuestions(titres: readonly string[]): number`.

**1.2 `src/server/content-gen/shared/meta-length.ts`**
- `META_LENGTH.metaTitle` reprend `LONGUEUR_TITRE.metaTitle`, soit {38, 45}.
- `META_TITLE_RULE` devient un réexport : `export { META_TITLE_RULE } from "./titre-unique";`.
- Corriger le commentaire d'en-tête (la « cible 50-60 » est périmée).
- metaDescription et directAnswerWords restent INCHANGÉS.

**1.3 `src/server/content-gen/quality/article-quality.ts`**
- Exporter `MOTS_OUTILS`.
- Garder `clampTitle`, qui sert au contenu ancien et aux pages ville, avec ce JSDoc : « interdit pour un metaTitle ou un H1 neuf (règle titre unique, 21/12) ».

### Étape 2 : générateurs (aucun nouvel appel au modèle)

Pour CHAQUE fichier :
- (a) remplacer la consigne locale de title/metaTitle par `${REGLE_TITRES_PROMPT}` ;
- (b) retirer tout `clampTitle(...)` posé sur un metaTitle ou un H1 ;
- (c) dans la boucle de « Correction » DÉJÀ présente (2 essais), ajouter la condition `verifierMetaTitre(plan.metaTitle, { motCle }).length > 0 || verifierH1(plan.title).length > 0`. Le message de correction cite les défauts.

Si un défaut reste après les essais : **ne rien couper**. La sortie part telle quelle et B11 la retient, avec un motif lisible.

| Fichier (`src/server/content-gen/generators/`) | Lignes | Particularité |
|---|---|---|
| `blog-article.ts` | 95-97, correction 284, contrôle ~320, clamp 345-346 | Le H1 n'est plus coupé à 60. `blocFichesGuide` est DÉJÀ dans le prompt du plan (l.261) ; c'est testé en PR-2. |
| `blog-from-keywords.ts` | 102-104, 249, clamp 309 | |
| `blog-from-title.ts` | 120-121, 275, clamp 340 | Le title donné par l'utilisateur reste le H1 ; seul le metaTitle est rédigé. |
| `blog-from-rss.ts` | 144, 339, 351 | Après C22, `normaliserMetaTitreActualite` (`blog-from-rss-porte.ts`) ne doit plus COUPER : elle renvoie le metaTitle du modèle s'il est sans défaut, sinon `null` et le défaut. Mettre ses tests à jour : 53 caractères donnent `null`. |
| `comparison.ts` | 98-99, 248, clamp 297 | |
| `guide-pilier.ts` | 91-92 | H1 : « 60-90 » devient 45-70. |
| `barometer-insight.ts` | 101-102, 255, clamp 306 | |
| `qa-derived.ts` | 72, 260 | |
| `faq-standalone.ts` | 59, 224, 235 | |
| `v7-phase8-shared.ts` | 304, 383-401 | Le bloc commun des types de la phase 8 reçoit `REGLE_TITRES_PROMPT`, et sa vérification de titre appelle `verifierMetaTitre` et `verifierH1`. |
| `v7-phase8-generators.ts` | 96, 141-150, 157, 173, 220 | Retirer « Pain point → solution » (l.96) et « Best … for … in » (l.173). Pour top_x, un nombre reste permis dans le H1 (« 7 tâches que… »), sans « Top 10 ». La ville ne s'utilise que pour `TYPES_LOCAUX`. |

### Étape 3 : chaîne 2027

**3.1 `chaine/roles/strateg-brief.ts`**
- Schéma (vers la l.83) : ajouter `metaTitre: texte(80).optional()` à côté de `h1`.
- SYSTEM (l.305) : ajouter `metaTitre` à la liste des champs JSON, puis `${META_TITLE_RULE}`, avec la phrase : « le H1 est imposé par le plan ; tu rédiges seulement metaTitre ».
- `ContextePlan365` (l.141) : ajouter `metaTitreImpose?: string`. S'il est présent, `blocsPlan` (l.314) l'écrit en DONNÉES (`encadrerDonnees`), avec la consigne « recopie-le tel quel dans metaTitre ».

**3.2 `chaine/orchestrateur.ts`**
- `ContenuARelire` (l.114) : ajouter `metaTitre?: string`.
- Aux trois endroits `titre: structure.h1` (l.653, 779, 866), ajouter `metaTitre: <brief>.metaTitre`, en reprenant le nom réel de la variable du brief à chaque endroit.

**3.3 `chaine/branchement/adaptateurs.ts`**
- `metaTitleDepuisQuestion(question: string): string | null` devient `return extraireUniteEntiere(question);`. Retirer l'import de clampTitle.
- Nouvelle fonction pure exportée :
  ```ts
  export function choisirMetaTitre(e: { impose?: string | null; brief?: string | null; question: string; motCle: string }):
    { metaTitle: string | null; source: "csv" | "brief" | "question" | "aucune"; defauts: DefautMetaTitre[] }
  ```
  Ordre de choix :
  1. `impose`, s'il est sans défaut ;
  2. sinon `brief`, s'il est sans défaut ;
  3. sinon `metaTitleDepuisQuestion(question)` ;
  4. sinon `null`.

  Chaque candidat écarté écrit au journal `meta_titre_ecarte:<source>:<defauts>`.
- Dans `sortieDepuisContenu` (l.208) : `choisirMetaTitre({ impose: sujet.metaTitre, brief: contenu.metaTitre, question: titre, motCle: sujet.motCle })`. Un résultat `null` donne `metaTitle: ""` : B11 retient alors l'article (« metaTitle à rédiger »), sans repli coupé.
- Dans `contextePlanDepuisSujet` (l.69) : passer `metaTitreImpose: sujet.metaTitre` s'il existe.
- JSDoc l.188-191 : « borné à 49 » devient « rédigé, de 38 à 45, jamais coupé ».
- Appelants de `metaTitleDepuisQuestion`, dont le type de retour change : `chaine/branchement/execution-io.ts:305` et `depot-adaptateurs.ts:173` reçoivent `?? ""`.

**3.4 `plan-365/types.ts`** : `SujetPlan365` reçoit `readonly metaTitre?: string;`.

**3.5 `scripts/contenu/titres-2027-vers-ts.mjs`** : lecture TOLÉRANTE.
- Les 10 colonnes actuelles restent OBLIGATOIRES et dans le même ordre.
- Après elles, les colonnes facultatives `meta_titre`, `realisation_ids` et `statut` sont acceptées dans n'importe quel ordre. Une colonne inconnue est une erreur claire.
- `meta_titre`, s'il n'est pas vide : doit faire de 38 à 45 caractères, sans « Axion-IA » ni « … ». Sinon, erreur `${id} : meta_titre hors règle`. La valeur est écrite dans `metaTitre`.
- `realisation_ids` : en PR-1, la colonne est acceptée puis ignorée ; elle est lue en PR-2.
- `statut` : accepté puis ignoré. C'est une colonne de travail de la Tour, jamais publiée.
- Le contrôle de longueur des titres (> 140) ne change pas ici. Les bornes du H1 sont contrôlées par B11 et par le test de garde.
- Le CSV n'est **pas** touché ; `titres-2027-donnees.ts` n'est pas régénéré dans PR-1 (le CSV n'a pas changé).

**3.6 `depot/depot.ts:238`**
- `clampTitle(article.metaTitre ?? titre, 49)` devient `article.metaTitre ?? extraireUniteEntiere(titre) ?? ""`.

### Étape 4 : contrôles (B11, seo-avant-publication, metas)

**4.1 `porte-qualite/criteres/habillage.ts` (B11)**
- `TITRE_MIN` et `TITRE_MAX` deviennent `LONGUEUR_TITRE.h1` (45 et 70).
- `META_TITLE_MIN` et `META_TITLE_MAX` suivent META_LENGTH (38 et 45).
- Le contrôle du metaTitle appelle `verifierMetaTitre(metaTitle, { motCle })`. Chaque défaut donne un motif en français, par exemple : « Le titre de la page se termine sur « pour » : à reformuler. » ou « metaTitle à rédiger (aucun titre de page fourni). »
- Seuls les contrôles de TITRE (H1 et metaTitle) passent aux 21 types (`TYPES_TITRE_UNIQUE`). Les autres contrôles gardent `TYPES_ARTICLE`, soit 7 types.
- L'exemption `miseAJour` reste : un refresh garde ses titres.
- Corriger le commentaire périmé « titre 50-60 ».
- **Aucun autre seuil ne change.**

**4.2 `quality/seo-avant-publication.ts`**
- `META_TITRE_MIN` et `META_TITRE_MAX` deviennent `META_LENGTH.metaTitle` (38 et 45).
- Le contrôle de longueur du metaTitle (l.102) et celui du mot-clé dans le metaTitle passent aux 21 types.
- Les contrôles metaDescription, H2 et h1-dans-le-corps restent limités aux 7 types, comme aujourd'hui.
- À la l.92, `k.length > META_TITRE_MAX` limite la longueur du MOT-CLÉ. Le remplacer par `LONGUEUR_TITRE.titleAffiche.max` (60) pour garder le comportement actuel.

**4.3 `quality/metas-publication.ts`**
- `titreEnMetaTitre` devient `extraireUniteEntiere(titre)` : plus de coupe, `null` possible.
- `preparerMetas` : si le repli vaut `null`, garder le metaTitle d'origine et signaler les défauts dans un nouveau champ de retour, `defautsMetaTitre`. Le worker (l.952) n'invente rien.
- `MAX_META_TITRE_REMPLACEMENT` vaut 45, via META_LENGTH.

**4.4 `src/lib/blog/titre-page-ville.ts`**
- `titrePageAvecVille` essaie d'abord une forme de 45 caractères au plus (titre + « à <Ville> »), sans coupe.
- À défaut, on garde le comportement actuel, qui ne sert qu'aux anciennes lignes en base.

### Étape 5 : slug des nouveaux articles (21 types)

- `src/server/content-gen/lib/new-article-slug.ts` reçoit `export function slugNouvelArticle(motCle, slugPropose, title, repli): string`.
  - Elle renvoie `slugSeo(motCle)` si le mot-clé n'est pas vide et que le résultat n'est pas `SLUG_SEO_REPLI`.
  - Sinon, elle renvoie `slugAsciiArticle(slugPropose, title, repli)`.
- `src/server/queue/workers/content-publish-worker.ts` (vers la l.1175) :
  - **seulement quand `!refreshArticleId && !existingArticle`**, le candidat devient `slugNouvelArticle(motCleDuJob(cgJob.contentType, inputPayloadRaw, output), output.slug, title, \`article-${cgJob.id.slice(0, 8)}\`)` ;
  - le chemin refresh (`regeneratedSlug`, `refreshRenommeLeSlug`) reste STRICTEMENT inchangé, pour éviter un renommage et une 301 ;
  - `resolveNewArticleSlug` garde son refus des doublons (pas de « -2 »).

### Étape 6 : guide de conviction

`src/server/content-gen/brand/guide-conviction.ts:52` : retirer UNIQUEMENT « Titres courts, à la troisième personne. ». Le reste de la règle 11 et le vouvoiement ne changent pas.

### Étape 7 : tests de PR-1 (vitest, ciblés)

1. **`shared/__tests__/titre-unique.test.ts` (NOUVEAU)**
   - Longueurs : 37 → "longueur" ; 38 et 45 → OK ; 46 → "longueur".
   - Fin en « pour » → "fin_mot_outil" ; « … » → "points_suspension" ; « Axion-IA » → "marque" ; mot-clé au 4e mot → "mot_cle_loin".
   - `extraireUniteEntiere` ne renvoie que le texte entier ou un préfixe EXACT qui s'arrête à un séparateur.
   - `TYPES_TITRE_UNIQUE` est égal, comme ensemble, aux 21 noms de `REGISTERED_CONTENT_TYPE_NAMES`.
   - `TYPES_LOCAUX` est inclus dans `TYPES_TITRE_UNIQUE`.
   - `MARQUE_SUFFIXE` est égal à la valeur lue par regex dans `src/lib/seo.ts` (`TITLE_BRAND_SUFFIX = "…"`).
   - Aucun import circulaire : un import de meta-length puis de titre-unique ne lève pas d'erreur.
2. **TEST DE GARDE `chaine/branchement/__tests__/titres-2027-meta-titre.garde.test.ts` (NOUVEAU)**, pour chaque entrée de `TITRES_2027_PRIORITE` (202 aujourd'hui) :
   - (a) `metaTitleDepuisQuestion(s.question)` vaut `null`, ou une chaîne de 38 à 45 caractères qui est soit la question entière, soit le préfixe EXACT d'avant « : », « — » ou « – ». Il faut `s.question.startsWith(r)`, et la suite, espaces ôtés, commence par ce séparateur ou est vide. Pas de mot-outil final, pas de « … ».
   - (b) `choisirMetaTitre({ question: s.question, motCle: s.motCle })`, sans brief ni CSV, donne `null` ou le résultat de (a). Jamais une coupe.
   - (c) Pour tout résultat non nul, et pour `s.metaTitre` s'il existe : `titreRendu(mt)` contient « Axion-IA.com » et fait au plus 60 caractères. `titreRendu` recopie `seo.ts` l.493-499 (ligne citée en commentaire) : `e = ensureArticleMetaTitle(mt, mt); return /Axion[-\s]IA/i.test(e) ? e : (e.length + 15 <= 60 ? e + " · Axion-IA.com" : e)`.
   - (d) Si au moins une entrée a `metaTitre` (CSV V2 avec `meta_titre`), TOUTES doivent l'avoir, et chacune passe `verifierMetaTitre(mt, { motCle: s.motCle })` sans défaut.
   - (e) Le test compte `length > 0`, pas exactement 202 : le CSV V2 ne doit rien casser.
   - (f) Les contrôles du H1 (`verifierH1(s.question)` sans défaut, `partDeQuestions` ≤ 0,4) sont écrits en `it.skipIf(!csvV2)`, où `csvV2` = au moins une entrée a `metaTitre` ou `realisationIds`. Ils deviennent bloquants dès l'arrivée du CSV V2 ; le CSV actuel (142 H1 au-dessus de 70) ne casse pas la CI d'ici là.
3. **`adaptateurs.test.ts` l.253-264** : les attentes « ≤ 49 » sont remplacées par « `null` ou unité entière ». On ajoute deux cas de `sortieDepuisContenu` :
   - un `contenu.metaTitre` valide est retenu ;
   - un `contenu.metaTitre` de 47 caractères est écarté, et le journal contient `meta_titre_ecarte:brief`.
4. **strateg-brief (test existant)** : le schéma accepte `metaTitre` facultatif, et le SYSTEM contient `META_TITLE_RULE`.
5. **habillage (B11, test existant)**
   - Un type de la phase 8 (par exemple `pain_point`) avec un metaTitle de 47 caractères est retenu.
   - Un H1 de 44 ou de 71 caractères est retenu ; un H1 de 60 passe.
   - Un metaTitle vide donne « metaTitle à rédiger ».
   - `miseAJour` reste exempté.
   - Les contrôles autres que les titres ne s'appliquent toujours pas aux types non-article.
6. **seo-avant-publication (test existant)** : bornes de 38 à 45. Un type non-article est contrôlé sur le titre, mais pas sur la metaDescription ni sur les H2.
7. **metas-publication (test existant)** : aucune sortie coupée ; un repli `null` arrive avec `defautsMetaTitre`.
8. **`shared/meta-length.test.ts`** : 40/49 devient 38/45 ; `META_TITLE_RULE` est la même valeur que dans titre-unique.
9. **Test existant de chaque générateur modifié**
   - Le prompt du plan contient `REGLE_TITRES_PROMPT`.
   - Il ne contient plus « Best », « Pain point », « 60-90 », « 50-60 » ni « pour TPE/PME ».
   - Un metaTitle de 47 caractères déclenche la correction déjà en place.
10. **`new-article-slug.test.ts`** : `slugNouvelArticle("budget IA comité de direction", …)` renvoie `slugSeo(...)`. Un mot-clé vide garde l'ancien comportement.
11. **`brand/__tests__/guide-conviction.spec.ts`** : plus de « troisième personne », et « vous » est toujours présent.
12. **Test `blog-from-rss-porte` de C22, après sa fusion** : un metaTitle de 53 caractères donne `null` et un défaut, sans coupe.
13. **`titre-page-ville` (test existant)** : la forme de 45 caractères au plus est préférée ; au-delà, l'ancien comportement reste.

**Avant de pousser, en local :**
- `pnpm vitest run <fichiers touchés>` ;
- `pnpm eslint <fichiers touchés>` ;
- `pnpm tsc --noEmit`, seulement s'il reste plus de 1 Go libre ; sinon en CI.

Jamais la suite complète ni le build en local.


Va au bout sans t'arrêter.
