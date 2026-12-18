A CORRIGER

Relecture lecture seule de la PR #4039, tête 265514fd (relecture B1 v2). Réserves mineures, aucune faille. Ordre : points 1 à 8, puis points de contrôle.

1. `_v10/VueDemandesV10.tsx:117-125` : la vue V10 montre encore `BoutonRappel` (« J'ai parlé au client ») pour une demande du régime garde. Seul le bouton d'essai est masqué (`avecEssai={!d.regimeOffre}`). Le serveur refuse ce clic (`actions.ts:73`), mais la personne voit un bouton qui ne marche pas. Ajouter `&& !d.regimeOffre` à `aucunAppelNote`, comme dans `demandes/VueDemandes.tsx:91-96`, et un test V10 « régime garde ».
2. Point 1 (ancienne vue, régime garde) : OK. `demandes/VueDemandes.tsx:91-96` retire le bouton, `actions.ts:143` refuse côté serveur, et les tests sont aux lignes `demandes-rappel.spec.tsx` (bloc « régime garde ») et `actions-rappel.spec.ts` (« régime garde → refus »).
3. Point 2 (garde-fous serveur) : OK. `actions.ts:633-646` filtre sur `rappelPersonneAt`, `rappelAxionAt`, `repriseAt` nuls, `apporteurId` et `informe`. L'interrupteur `fenetreRappel` est contrôlé, et un test `toEqual` verrouille le filtre.
4. Point 3 (idempotence et débit) : OK. `actions.ts:647-665` ne crée rien s'il existe un événement de moins de 15 min pour la même demande. La clé de débit `apporteur-demandes:essai:` est distincte. Le test « deux clics de suite » est réel.
5. Point 4 (phrase contradictoire) : OK. `textes-demandes.ts` remplace « Axion-IA.com rappellera le client. » sous le bouton par `pasDeReponse`, et le test vérifie l'absence de la phrase.
6. Point 5 (accusé) : OK. `BoutonRappel.tsx:53-57` affiche « Noté : vous avez essayé le JJ/MM à HH h MM. », avec un test à l'heure de Paris.
7. Point 6 (hiérarchie) : à durcir. `BoutonRappel.tsx:146` est bien secondaire (contour, pas de `font-bold`). Mais le test `demandes-rappel.spec.tsx` (« hiérarchie ») ne vérifie que ce bouton. Il n'affirme pas « un seul fond plein par carte », alors que son titre le promet. Compter les éléments `bg-terracotta` hors `<details>` ouvert, ou renommer le test.
8. `BoutonRappel.tsx:119` : le résumé passe de `text-terracotta-deep` à `bg-terracotta text-white`, c'est-à-dire le fond brique #b23f16 plein avec du blanc. Le même motif existe déjà ailleurs (bouton « Oui, je lui ai parlé »). Contraste à confirmer par Will, pas bloquant.
9. Point 7 : OK. Aucune trace de `axion_rappel_message` ni de `message-rappel` dans `src` et `tests`. Le lien « Mes demandes de contact et mes données » n'existe plus. Seule reste la page `ma-page/demandes-contact`, non touchée par la PR.
10. Point 8 (tests) : OK pour l'essentiel. Le double clic, les garde-fous, le régime garde et l'ordre essai → reprise → alertes sont couverts sur un état partagé (`essai-puis-reprise.spec.ts`). L'isolation « lien valide de A + demandeId de B » est dans `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts:1554-1581`, avec un témoin. Les deux actions sont ajoutées à la table `ACTIONS` du même fichier. Les tests existants ne sont pas affaiblis : seuls les libellés changent.
11. `demandes/lecture.ts:138-157` : la requête des essais prend `take: 200` sur tous les membres concernés, sans filtre de date. Un membre avec beaucoup d'événements peut perdre la note d'un vieil essai, et le bouton réapparaît alors. Cas rare, non bloquant. Un filtre `createdAt` récent ou un `groupBy` suffirait.
12. Contrôles de forme :
    - Français simple : OK.
    - Aucun délai chiffré promis : OK. La seule durée de 15 min est interne.
    - Ni « Grenoble » ni « Aucun gain garanti » dans la PR.
    - Rien sur la vérification de l'apporteur.
    - Aucun fichier interdit touché : `garde-demande.ts`, `garde-clic.ts`, `relances.ts`, `alerte-telegram.ts`, workflows et migrations sont absents du diff.
    - `alerte-telegram` n'est que mocké dans `essai-puis-reprise.spec.ts`.
