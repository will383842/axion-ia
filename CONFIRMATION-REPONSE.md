# Tâche : la confirmation d'une réponse disparaît avec la carte

Branche neuve `claude/confirmation-reponse-entreprise` depuis `origin/main`. PR vers `main` en BROUILLON. Ni migration, ni interrupteur, ni changement de texte d'e-mail. Ne touche à rien d'autre : d'autres branches modifient aussi `page.tsx`, garde un diff minimal dans ce fichier.

## Constat
Console, « Entreprises présentées », onglet « À traiter » : après « Bien reçu » puis « Envoyer », la carte quitte l'onglet (`rafraichir()` dans `src/features/apporteurs-reseau/actions-presentations.ts`). La confirmation `role="status"` est dans `src/components/admin/apporteurs/entreprises/ReponsePresentation.tsx`, donc DANS la carte : si la liste se met à jour avant elle, elle n'est jamais vue. Le test `tests/e2e/apporteurs-ui/12-declaration-vers-console.spec.ts` (12.9) échoue alors (3 essais sur 3 dans un run, réussi dans d'autres sur le même code). Cette cause est une DÉDUCTION : commence par la confirmer ou l'infirmer (test qui démonte la carte au retour de l'action, lecture du code de Next dans `node_modules/next`). Si la cause est autre, dis-le et corrige la vraie.

## Correction attendue
- La confirmation vit hors de la liste, au niveau de la page, et survit au retrait de la carte : par exemple un petit fournisseur client (contexte) autour de la liste, avec UNE zone `role="status"` au-dessus, toujours présente dans le DOM et vide au départ. Elle nomme l'entreprise et reprend le message de l'action. Elle est remplacée à la réponse suivante et disparaît au changement d'onglet.
- Les erreurs restent dans la carte (`role="alert"`).
- Même comportement dans l'affichage v10 (`src/components/admin/apporteurs/v10/EntreprisesOngletsV10.tsx`, qui réemploie le composant). Sans fournisseur (tests isolés), le composant garde son affichage actuel.
- Ne retire pas `rafraichir()`, n'ajoute aucun délai. Regarde si d'autres actions de la même carte perdent leur confirmation de la même façon : corrige celles qui passent par le même mécanisme si c'est trivial, sinon liste-les.
- Classes `.admin-*` jamais combinées à un utilitaire Tailwind neutralisé.

## Tests
- Test de composant, d'abord ROUGE sur le code actuel : l'action réussit et la carte est démontée, la confirmation reste visible.
- Test 12.9 : viser la confirmation par son texte, et non `getByRole("status").first()`, sans l'affaiblir ni le sauter.
- Tests voisins, typage, ESLint, Prettier. Si tu ne peux pas jouer 12.9, dis-le.

Verdict : `verdict/confirmation-reponse-entreprise`, `VERDICT.md` : tête, cause confirmée ou non avec la preuve, tests réellement lancés, autres actions touchées.
