À CORRIGER

# Relecture AU3 (exactitude, régressions, données) — `claude/au3-durcissement-espace` (commit 53085cc9) contre `origin/main`

En marche normale, aucun changement de parcours : le correctif est juste et sans régression trouvée. Un seul point à corriger avant fusion, léger : pendant une panne du limiteur, la personne reçoit un message faux (point 1). Le reste est secondaire.

## À corriger

1. **Message inexact pendant une panne du limiteur.** Avant la PR, une panne laissait passer et ce texte ne s'affichait jamais dans ce cas. Désormais une personne qui signe ou dépose une pièce pour la première fois lit « Trop d'essais depuis cette connexion ». `checkRateLimit` rend `panne: true` précisément pour éviter cela (`src/lib/rate-limit.ts`, champ `panne`).
   Lieux, dans `src/app/apporteur/dossier/[id]/[jeton]/` :
   - `actions.ts:113-116` (`debitAutorise` ne rend que `allowed`), puis `:301` (pièce) et `:367` (signature), texte `textes.ts:159` ;
   - `avenant/actions.ts:63` (« Trop de demandes… ») ;
   - `avenant-page/actions.ts:62` et `avenant-appel/actions.ts:61` (`?refus=debit`).

   Correction proposée : tester `debit.panne`. Pour les avenants « page » et « appel », rediriger vers `?refus=panne` : le code et son texte existent déjà (`avenant-page/page.tsx:64`, `avenant-appel/page.tsx:88`). Pour la signature, les pièces et `avenant`, rendre un texte du type « Nous n'avons pas pu enregistrer votre demande pour le moment. Réessayez dans quelques minutes. ». Ajouter un test qui simule `{ allowed: false, panne: true }` et vérifie le texte ou le code.

## Points secondaires (non bloquants)

2. `actions.ts:84-87` : le commentaire est inexact. Il annonce « laisser passer pour la lecture et la recherche », mais la famille `activite` ÉCRIT (`enregistrerCoordonneesAction`, `enregistrerActiviteAction`) et reste en « laisser-passer ». Le choix se défend (ne pas perdre la saisie) : corriger le commentaire, ou aligner la conduite si ce n'était pas voulu.
3. `actions.ts:98-111` : le `catch` couvre aussi `getClientIp()` ; toute erreur y est journalisée « sel absent ». Les trois actions d'avenant envoient ce cas à Sentry avec le nom de l'erreur, ici c'est un `console.error` seul. Proposé : même signalement Sentry, une fois par processus, avec `e.name`.
4. Tests : ils vérifient la valeur `surPanne`, pas l'effet.
   - `durcissement-espace-au3.spec.ts:52` : remplacer `toBeGreaterThan(0)` par `toBe(2)`, sinon le test passerait si une des deux actions n'atteignait plus le limiteur. Ajouter que `deposerPiece` et `signerContrat` ne sont pas appelés.
   - `avenants-limite-refuse-sur-panne.spec.ts` : ajouter que la fonction de décision n'est pas appelée.
5. `ma-page/actions.ts:39-42` : la vérification anticipée évite la copie du fichier, mais le corps de la requête a déjà été reçu par Next avant l'action. Gain réel mais partiel ; rien à changer.

## Vérifié

- **Parcours normal** : limiteur en service, mêmes seuils, mêmes clés, mêmes réponses pour la signature, les pièces et les trois avenants (accepter et décliner).
- **Photo** : l'affichage et le circuit photo ne sont pas touchés par le diff. L'envoi par « Ma page » garde le même traitement une fois le lien reconnu.
- **Lien expiré, révoqué ou inconnu** (« Ma page ») : même message qu'avant, rendu plus tôt ; `demanderMaPage` refait tous ses contrôles. Base injoignable : message d'erreur existant, rien d'écrit.
- **Panne partielle** : le refus intervient avant toute écriture ; aucun état à moitié enregistré.
- **Double clic** : inchangé (boutons désactivés pendant l'envoi de la signature, limites et contrôles serveur identiques).
- **Données** : aucune migration, aucun changement de schéma, aucune suppression.
- **Interrupteurs** : aucun allumé ni modifié, `equipe.*` intacts.
- **Build avec les stubs** (lecture du code, build non lancé) : aucun appel à la base ou à Redis au chargement des modules ; `lireDossierParLien` rend `null` sur `stub.invalid`. Les modules « use server » n'exportent toujours que des fonctions asynchrones.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `vitest run` sur tout `src/app/apporteur/dossier`, plus limiteur, page équipe et avenants : 269 fichiers, 3 574 tests verts.
- **Sans le correctif** (fichiers source de `main`, tests de la PR) : 6 tests échouent, comme attendu (3 avenants, 1 pièce et signature, 1 journal du sel, 1 lien avant fichier). Le 7e nouveau test (la recherche laisse passer) décrit un comportement inchangé. Remettre la seule signature en « laisser-passer » fait aussi échouer son test.
- ESLint et Prettier sur les 8 fichiers touchés : OK.
- `tsc --noEmit -p .` (12 Go) : OK.
- Non joués : tests d'intégration (base requise), E2E, `next build`. Au moment de la relecture, la CI du commit était annulée ou sautée : aucun verdict de CI à ce jour.
