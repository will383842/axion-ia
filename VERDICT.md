# Verdict relecture PR #4039 (tête b00a716c) : BON

Lecture seule, sur `gh pr diff` + lecture des fichiers à la tête de la PR.

1. **Titre et description fidèles au diff : OUI.** Bouton secondaire, renommage, consigne visible, phrase « double appel » déplacée dans le détail, régime garde, masquage après `repriseAt`, filtre `demandeId` dans `lecture.ts`, tests : tout y est. Deux détails absents de la description (non bloquants) : le résumé « J'ai parlé au client » passe en fond plein (`BoutonRappel.tsx:~21`) ; la limite de débit a désormais une famille `essai` (`actions.ts:40`).
2. **Phrase « Pas de réponse ? Cliquez sur … » visible avant le clic : OUI.** Rendue hors du `<details>` (`BoutonRappel.tsx:54`, texte `textes-demandes.ts` `pasDeReponse`). Le test la couvre : `demandes-rappel.spec.tsx:209` (présence) et `:220-221` (absente du détail, présente hors détail).
3. **`indiquerEssaiPersonneAction` n'écrit que l'événement : OUI.** Seule écriture : `teamMemberEvent.create` avec `action: "demande.essai_personne"` (`actions.ts:~149`). `rappelPersonneAt` n'apparaît qu'en filtre `null` (`actions.ts:137`), jamais en écriture (l'écriture `rappelPersonneAt` à `actions.ts:92` appartient à l'action historique). Régime garde et demande reprise refusés côté serveur ; anti-doublon 15 min.
4. **Aucun interrupteur allumé, aucune migration : OUI.** Aucun fichier `prisma/`, workflow ou env dans le diff. `interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel)` (`actions.ts:144`) ne fait que lire un interrupteur existant.
5. **Un apporteur novice comprend-il sans aide : OUI, avec réserve mineure.** Libellés en langage courant, un seul bouton plein, l'autre en contour, consigne écrite avant le clic, confirmation « pas seulement laissé un message ». Réserve : « pas sur celui-ci » (`textes-demandes.ts`, `pasDeReponse`) désigne le bouton situé au-dessus ; à l'ouverture de la confirmation, la phrase se retrouve sous le formulaire, ce qui reste lisible. Suggestion facultative : « pas sur « J'ai parlé au client » ».

Aucune correction exigée avant de passer la PR en « prête ».
