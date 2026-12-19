# Verdict : courriers, examen et file de la console

Tête relue : `d4649cc2bb6efeebc5cec328894558b7a5fc4d0e` (branche `claude/appel-courriers-examen`, PR en brouillon n° 4201 vers `claude/appel-assemblage`).

Verdict : **BON AVEC RÉSERVES**.

## Ce qui est fait

1. **File tolérante** : lecture du téléphone dans `telephone-lisible.ts`, utilisée par `file-rappel.ts`, `file-appels.ts` et `acces-collaborateur.ts` ; le prénom de `console.ts` est aussi protégé. La carte reste, « Téléphone illisible », pas de lien d'appel ; journal et Sentry sans donnée personnelle.
2. **Proposition non partie** : nouvelle cible `demande-appel-offre` dans `CIBLES` (datée par la création de la ligne). Heure limite passée : aucun courrier, une alerte (clé unique par demande, trace après l'alerte). Opposition : la ligne est close, rien ne part, rien n'est alerté.
3. **Examen défavorable** : champ `faits` séparé, obligatoire (20 à 600 caractères), saisi et relu à l'écran avant envoi ; courrier à l'apporteur seul (gabarit `apporteur-presentation-non-retenue`, motif `appel-non-retenu`), après la transaction. Les faits sont gardés chiffrés dans la transaction (trace `demande.appel_examen_courrier`) ; le rejeu est dans le passage des crons d'apporteurs ; l'échec est signalé une fois. Le motif interne n'est jamais lu par l'envoi.
4. **Bornes du virement** : `passerBornesVersementsEnExamen` (première des deux bornes, via `echeance-examen.ts`) pose une trace de libération ; `examen-commission.ts` ne retient plus la présentation concernée. Alerte une seule fois ; aucun versement automatique.
5. **Case de contact** : « Je confirme que ce contact a bien eu lieu. » ; titre de la feuille « Contact avec le client » ; bouton « J'ai parlé au client » inchangé.
6. **E2E commissions** : écran de virement (gardes, montant viré, case, bouton « Confirmer : virement fait », tiroir V10) et écran de l'espace (deux rendus possibles) remis à jour.

## Tests réellement lancés

- Nouveaux : `file-telephone-illisible`, `rattrapage-offre-appel`, `courrier-examen-defavorable`, `bornes-versements-en-examen`, `examen-commission-borne-liberee`, `apporteur-non-retenue-appel`, cas ajoutés à `examen-appel.spec.ts` et `file-appels.spec.tsx` : tous verts.
- Passage ciblé (équipe, actions, composants, e-mails, commissions, espace apporteur, file, fonctionnalité apporteurs) : 10 677 verts, 5 rouges, tous **déjà rouges sur la base** : `carte-appel-espace.spec.tsx` (4, coordonnées absentes de la carte) et `echeance-appel-ecrivains.spec.ts` (1, `attribution-appel.ts` écrit `reprisePar`). Fichiers d'une autre routine, non touchés.
- `tests/unit/ci` en entier, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : verts, sauf le plafond des suppressions (`Set.delete` ajouté par moi), corrigé puis relancé vert.
- `tsc --noEmit` (crochet de commit), Prettier, ESLint : propres.
- Gardes retirées une fois, test rouge, remise : téléphone illisible, faits obligatoires, bornes, alerte « heure passée ».

## Réserves

- **Non joué** : le parcours e2e `05-commissions` (pas de bac à sable ici) ; les sélecteurs sont relus sur le code des écrans, pas exécutés. Le contrôle des quatre derniers caractères de l'IBAN fait sauter l'essai.
- **Fenêtre app/worker** : le courrier d'examen réutilise un gabarit existant avec un motif et un champ nouveaux. Un worker plus ancien qui reçoit la charge rendrait le texte « mise en relation non aboutie » sans les faits ni le droit de contester. À mettre en ligne dans l'ordre : worker avec ce gabarit d'abord, ou ne pas laisser l'écran de clôture atteindre un examen avant le worker.
- Le gabarit modifie le texte d'un fichier d'e-mail à relire par le propriétaire (le sujet et les trois phrases du motif `appel-non-retenu`).
- Les bornes : la libération est une trace dans les événements (aucune migration). Une présentation libérée reste « en examen » côté ligne d'appel ; seule la retenue du virement tombe. `passage-quotidien.ts` (fichier d'une autre routine) n'est pas informé de la trace : il reste conservateur.
- Un envoi du rejeu de courrier dont l'apporteur s'oppose rejoue jusqu'à trois jours sans effet (une lecture par passage).
