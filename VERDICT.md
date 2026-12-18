# VERDICT relecture PR #4039 (tête 392ff414) : A CORRIGER

Les cinq points de code sont tenus. Un seul point bloque : le titre et la description de la PR décrivent une autre PR.

## Points vérifiés

1. **V10, régime garde sans `garde`** : OK. `&& !d.regimeOffre` est dans `aucunAppelNote` (`VueDemandesV10.tsx:106-112`). Test dans `offres-en-cours-doublon.spec.tsx` (`regimeOffre: true`, `garde: null`) : ni « J'ai parlé » ni « J'ai essayé », ni formulaire `demandeId`.
2. **« J'ai essayé » masqué après `repriseAt`** : OK dans les deux vues (`avecEssai={d.ligne.repriseAt === null}`). Tests ancienne vue (`demandes-rappel.spec.tsx`, « demande reprise ») et V10 (`offres-en-cours-doublon.spec.tsx`, `hist-1`).
3. **« Ce clic évite un double appel. »** : OK. La phrase est dans le `<form>` du `<details>` de « J'ai parlé » (`BoutonRappel.tsx`, `T.sousBouton`). Le test vérifie qu'elle est absente hors du `<details>`.
4. **Test de hiérarchie** : OK. Il compte les `class` contenant `bg-terracotta` (non suivi de `-`) hors `<details>` (0 attendu), puis exige que le `<summary>` soit plein (`demandes-rappel.spec.tsx:260-263`). « J'ai essayé » est en contour, sans `font-bold`.
5. **`lecture.ts`** : OK. Le `take: 200` (ligne 155) filtre aussi par `OR` sur les `demandeId` lus, en plus de `memberId in`.
6. **Garde-fous serveur** : sans régression.
   - `indiquerEssaiPersonneAction` : débit, dossier relu par jeton et statut signé, UUID, `findFirst` borné par `apporteurId` + `informe` + `rappelPersonneAt/rappelAxionAt/repriseAt = null`, refus du régime garde, interrupteur `fenetreRappel`.
   - Idempotence : un essai déjà noté depuis moins de 15 minutes pour la même demande n'écrit rien. Le test « deux clics » le couvre.
   - Seul écrit : l'événement `demande.essai_personne`. Jamais `rappelPersonneAt`.
   - IDOR : test d'intégration A/B avec témoin.
7. **Aucun interrupteur allumé** : rien dans le diff n'allume un interrupteur. Aucune nouvelle route, aucun JS client.
8. **Intuitivité** : bonne. Verbes simples. Un seul fond plein par carte (« J'ai parlé au client »). « J'ai essayé, pas de réponse » est secondaire. La note « Noté : vous avez essayé… Axion-IA.com rappellera le client. » remplace le bouton.

## À corriger

1. **Titre et description de la PR périmés (point 6 de la consigne non tenu).**
   - Titre actuel : « Harmonie C : message du bouton de rappel, régime garde sans bouton historique ». Il parle du message du bouton de rappel.
   - La description annonce un cookie de 30 s, un message rendu sous le bouton, un composant serveur et un lien « Ma page » retiré. Aucun de ces éléments n'est dans le diff (15 fichiers, aucun cookie, aucune page « Ma page »).
   - Elle ne mentionne ni le nouveau bouton « J'ai essayé, pas de réponse », ni l'action `indiquerEssaiPersonneAction`, ni l'événement `demande.essai_personne`, ni le renommage « J'ai rappelé le client » → « J'ai parlé au client ». Ce sont pourtant le cœur de la PR.
   - À réécrire : titre et corps décrivant ces ajouts, plus le test d'intégration d'isolation A/B.

## Remarques mineures (non bloquantes)

- `lecture.ts:136-163` : le nouveau chemin de lecture des essais n'a pas de test dédié. La mise en correspondance par `demandeId` (OR) n'est couverte que par le test mémoire `essai-puis-reprise.spec.ts`.
- `BoutonRappel.tsx:35` : « Pas de réponse ? Ne cliquez pas sur « J'ai parlé au client » » n'apparaît qu'une fois la confirmation ouverte. Pour un novice, cette consigne serait plus utile visible avant le clic.
