VERDICT : À CORRIGER

Relecture de la PR #4386 (tête 41e9c177), angle exactitude et régressions. Tests lancés : `pnpm vitest run src/server/content-gen/chaine src/server/content-gen/plan-365` → 92 fichiers, 2073 tests, tous verts. Le défaut ci-dessous n'est donc pas vu par les tests actuels, qui le figent même.

## Défaut bloquant

**1. Fourchette de repli incohérente avec le plan (`strateg-brief.ts`, bloc « FORME : fourchette impossible », ~l. 1275-1290).**
`calculerFourchetteMots` (`structure-hn.ts:328`) rend `ok: false` précisément quand `plancher > motsMax`, avec `plancher = 60 + nbH2 × 100` (ou 60 + nbQuestions × 60 pour `faq`). Le code remplace alors la fourchette par `repliMin`–`repliMax` du gabarit, qui est **toujours sous `motsMax`, donc sous le plancher**.
Scénario : gabarit `definition` (motsMax 1300, repli 700–1000), plan de 14 H2 → plancher 1460. Le brief part avec `longueurMinMots 700 / longueurMaxMots 1000` pour 14 sections. Le rédacteur ne peut pas tenir 14 H2 en 1000 mots ; `redacteur.ts:396-402` rend `longueur_hors_fourchette` et le contenu est abandonné **après** que le rédacteur a été payé : le « contenu payé jeté » que la PR veut éviter, déplacé en aval. Le test (« fourchette impossible… ») vérifie l'égalité avec `repliMin/repliMax` : il fige l'incohérence au lieu de la détecter.
Correction attendue : couper le plan au nombre de H2 que `motsMax` permet (avec avertissement), ou, au minimum, ne jamais rendre une fourchette dont le max est sous le plancher du plan. Ajouter un test qui vérifie `fourchette.max >= 60 + nbH2*100` ou que le plan est réduit.

## Défauts mineurs

2. **Liens internes : aucun complément après retrait.** Dans la branche sans `pagesReelles`, les liens fautifs sont retirés sans remplacement ; un brief peut partir avec 0 lien (test « autre domaine »). Rien ne casse (`liensInternesMin` n'est pas branché, `redacteur.ts:445` gère « (aucun) »), mais B13 attend 3 liens et l'avertissement ne dit pas que le seuil n'est plus tenu.
3. **`/appel` jamais gardé : vérifié.** Le filtre final (`hrefInterdit`) s'applique après les deux branches amont, complément `completerLiensInternes` compris. Le test n'exerce toutefois que la branche sans `pagesReelles` ; ajouter un cas avec `pagesReelles` + `/fr/appel` et un lien `calendly`.
4. **Redemande bornée : vérifiée** (une seule ; `appelerRole` applique `PLAFOND_COUT_CONTENU_USD` et `PLAFOND_ROLE_USD` ; `PlafondAtteintError` ou erreur d'appel → refus d'origine ; annulation de job relancée ; pas de boucle). Réserves : (a) elle s'ajoute à la correction JSON déjà faite par `lireJsonAvecUneCorrection`, soit jusqu'à 3 appels stratège ; (b) `brief_schema` peut venir de causes que le modèle ne corrige pas (ex. `slugify(motCle)` vide, plus de 20 questions) : appel payé pour rien, mais borné ; (c) aucun test pour `brief_schema`, ni pour le plafond atteint pendant la redemande, ni pour une redemande qui rend un verdict autre que `brief`.
5. **`question_inconnue`** : l'ancien test `p.question >= gardees.length` portait sur la valeur déjà remappée (donc `null`) et ne pouvait jamais se déclencher ; la nouvelle condition (`>= s.questions.length`) est correcte, mais une référence vers une question écartée (index valide, sans origine réelle) devient `null` sans avertissement. Cohérent avec `questionsEcartees`.
6. **`question_non_couverte`** : la question ajoutée à `faqPrevue` n'est utilisée que si le gabarit est `faq` ou s'il y a au moins 4 questions (`redacteur.ts`, `filtrerFaq`) ; sinon elle n'est traitée nulle part (avertissement seul). L'index ajouté est bien celui de `gardees`, cohérent avec `brief.questions`. Le test se contente de `faqPrevue.length > 0` : il ne prouve pas que c'est la question ajoutée (vérifier l'index attendu).
7. **Gabarit `faq` → `guide`** : ordre correct (compatibilité de format, titres et fourchette sont calculés avec le gabarit final).
8. **Script `controler-titres-2027.mjs`** : non branché (aucune référence dans `package.json`, workflows, worker). Il vit dans `docs/` et importe `../../scripts/…` ; l'en-tête dit de le déplacer. Après correction il signale encore **C723** (14 signalements), que le document ne cite ni parmi les corrigées valides ni parmi les « douteuses laissées » (il dit « angle juste ») : à mettre à jour.
9. **Plan 2027** : C502, C723, C726 corrigées ; `titres-2027-donnees.ts` correspond au CSV pour ces trois lignes (angle, liens, mêmes id/titre/mot-clé/ordre) ; `titres-2027.spec.ts` (27 tests) passe. Règles d'écriture respectées dans les angles : aucun prix, aucun chiffre, pas de « Aucun gain garanti » (C726 : « Aucun résultat promis »), l'IA reste un moyen. Les liens utilisés existent (le générateur les vérifie).

## Fond : aucune règle assouplie

`verifierReglesMarque` reste bloquant ; `pas_de_matiere` et `intention_absente` inchangés ; le test « FOND » couvre marque et matière. Seule remarque : `h1_marque_ou_separateur` (nom « Axion-IA » ou `|` dans le H1) passe en simple avertissement ; acceptable car le H1 vient du plan, mais c'est une règle de marque au sens large : à confirmer avec le propriétaire.

## Tests manquants

Cohérence plan/fourchette (défaut 1) ; redemande `brief_schema` ; plafond de coût pendant la redemande ; lien `/appel` avec `pagesReelles` ; index exact ajouté à `faqPrevue`.
