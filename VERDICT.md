# Verdict relecture PR #4038 (tête 47db4003)

**BON** (aucune correction bloquante)

1. Aucun délai ni heure restant dans les textes rendus : fiche collaborateur, « Écrire à », FAQ (`promesse-reponse.ts`), gabarits `contact-confirmed.tsx` et `apporteur-demande-via-page.tsx`. Les « 4 heures » qui restent sont dans des commentaires ou dans la logique serveur / page apporteur à jeton (non publique), hors périmètre.
2. « Axion-IA.com » partout, jamais « Axion-IA » seul dans les lignes modifiées.
3. Aucun fichier interdit touché (ni `garde-demande.ts`, ni `alerte-telegram.ts`, ni logique serveur, migration ou blog) : 13 fichiers, textes et tests seulement.
4. Tests de texte justes : assertions `toContain` / `toBe` sur le texte exact, aucun `indexOf` à -1 ; gardes « dans tous les cas » ajoutées.
5. Description de PR exacte.

## Remarques mineures (non bloquantes)
- `src/lib/equipe/ecrire-a.ts:19` : commentaire abîmé « ( interrupteurs allumés » (le nom `promesseQuatreHeures` retiré sans reformuler).
- Commentaires à l'ancien vocabulaire « promesse des 4 heures » : `MiseEnRelation.tsx:7,41,70`, `HeroCollaborateur.tsx:52`, `ProfilCollaborateur.tsx:140`, `FormulaireEcrireA.tsx:47`, `information.ts:34-35`.
- `apporteur-demande-via-page-fenetre.spec.tsx:~28` : l'aide `sansHeure` recopie la regex du gabarit ; la branche « dès maintenant » de `jourSansHeure` n'est pas testée.
- « Vous êtes rappelé » reste invariable en genre (conforme au texte demandé).
