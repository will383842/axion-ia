# Verdict relecture PR #4038 (claude/textes-sans-delai) : A CORRIGER

Diff lu : 4 fichiers (`promesse-reponse.ts` + 3 specs), lecture seule.

## Ce qui est bon
- (2) Aucun renommage ; `affectation-demande-regles.ts`, `alerte-telegram.ts`, `garde-demande.ts`, `garde-clic.ts` et la logique de reprise/garde ne sont pas touchés. Seul le code retiré : l'import `FENETRE_RAPPEL_MINUTES_OUVREES` et la constante `HEURES`, devenus inutiles.
- (3) Que du texte. Les 3 specs qui lisaient l'ancien texte sont mises à jour (+ garde `not.toMatch(/\d+\s?(heures|h)\b/)` ajoutée).
- (4) Ni « Grenoble », ni « Aucun gain garanti » ; rien ne dit à l'entreprise qu'on vérifie l'apporteur.
- (5) « vous recontacte rapidement » / « l'équipe vous rappelle » : n'impose pas d'appel à l'apporteur et ne dit rien de l'attribution, donc pas de contradiction avec la règle « appel réel ».

## A corriger / à trancher
1. **Délais chiffrés encore présents dans des textes publics hors du diff** (point 1 non tenu sur l'ensemble du dépôt, à confirmer si le périmètre de la PR est volontairement limité à la page « Écrire à ») :
   - `src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes.ts:10` : « dans les 4 heures ouvrées … de 9 h à 19 h » (test associé : `demandes/__tests__/demandes-rappel.spec.tsx:96`).
   - `src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/avenant.ts:17-18` : « avant 18 h … avant 11 h » (garde-test `ma-page-avenant-v10.spec.tsx` l.34, l.83).
   - Non publics (hors sujet) : commentaires/Telegram/console admin (`alerte-telegram.ts`, `reglages-lecture.ts`), laissés car interdits de modification.
2. **« Axion-IA.com » écrit en entier** dans la nouvelle ligne « Sinon, l'équipe Axion-IA.com vous rappelle. » (promesse-reponse.ts, 3 emplacements + specs). Si la consigne « jamais en entier » vise ce texte, remplacer (ex. « Sinon, l'équipe vous rappelle. »). Note : l'ancien texte et `CONDITION_SIRET` l'écrivent aussi en entier, et la charte impose ce nom ; à trancher par Will.
3. Mineur : « Sinon » suit une phrase conditionnelle sur le SIRET ; sens correct (pas de SIRET → l'équipe rappelle), mais un peu elliptique.
4. Mineur : commentaires de tête de `promesse-reponse.ts` parlent encore de `promesseQuatreHeures` (nom de fonction, à ne pas renommer ici) : cohérent avec la consigne.
