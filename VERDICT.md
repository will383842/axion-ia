# Verdict relecture #4233 — angle données-sécurité

Tête relue : 39ec1b880c43baaf23c05a16421544e6ecc79d4f (`claude/coordonnees-espace-seulement`).
Verdict : **BON AVEC RÉSERVES**

## Ce qui tient
- Un apporteur ne lit que ses demandes : `lireDemandesPourEspace` filtre sur `apporteurId` du dossier ; les coordonnées passent par la règle unique `coordonneesMasquees` (lecture.ts:418-433), appelée aussi par l'export et la carte d'appel.
- Après reprise (`repriseAt`), le masque est posé côté serveur pour tout régime : les champs ne sont ni lus ni envoyés à la page (lecture.ts:427-433). Même résultat pour l'export (acces-collaborateur.ts:120).
- E-mails : le gabarit et la charge (`informer.ts`) ne portent plus que le nom de l'entreprise ; les anciennes charges en file ne sont plus lues (le déchiffrement est retiré). Relecture au départ ajoutée pour retenir un envoi après reprise.
- Journaux : les nouvelles lignes de `relances.ts` n'écrivent que le code d'erreur, rien de personnel.
- Aucune suppression ajoutée : le masque est à l'affichage seulement.
- Relances aux entreprises : aucun changement, l'interrupteur reste éteint.

## Constats

1. **Moyen — le cas « terminée » n'est pas masqué côté serveur.** Le nouveau champ `terminee` de `PreuveAppel` (masque-coordonnees.ts:24, :34) n'est passé par aucun appelant : lecture.ts:418-427, acces-collaborateur.ts:120-130 et construire-appel.ts:189-199 ne l'alimentent pas. Pour une demande close, attribuée ou « relances finies » sans `repriseAt`, nom, téléphone et e-mail sont lus, déchiffrés et mis dans les propriétés de la page. Seul le rendu de `VueDemandes.tsx:113-114` les cache. Les tests ne couvrent que l'appel direct de la fonction.
   Correctif : calculer `etatRappel(...).phase === "termine"` dans lecture.ts, passer `terminee` aux trois appelants, et ajouter un test sur le résultat de `lireDemandesPourEspace`.

2. **Moyen — la vue V10 n'est pas modifiée.** `_v10/VueDemandesV10.tsx` (≈ l.140-175) affiche toujours contact, téléphone (lien `tel:`) et e-mail pour une demande terminée sans reprise. Dès que l'espace V10 est actif pour un dossier, la décision « disparaît à la reprise » ne vaut pas pour ces demandes. Correctif : même garde `reprise` que dans `VueDemandes.tsx`, ou, mieux, le point 1 qui règle les deux vues.

3. **Faible — export art. 15 et page « demandes de contact »** : ils masquent désormais après reprise (cohérent), mais pas après « terminée » (même cause que le point 1). À décider avec Will si le droit d'accès doit continuer à montrer les coordonnées reprises ; le texte de la page (`textes.ts`) ne dit rien de ce changement.

4. **Faible — résiliation / « Voir en tant que »** : non modifiés par la PR ; la page continue d'exiger un dossier signé et non restreint, et le mode « Voir en tant que » passe par la même lecture donc le même masque. Pas de régression vue, mais aucun test ne couvre ces deux cas avec reprise.

5. **Info** : l'ancienne mention « effacer à la fin du contrat » (art. 7.7) est retirée de l'e-mail, ce qui est logique puisqu'il n'y a plus de coordonnées.

## Tests
Non lancés : le bac à sable n'avait pas de `node_modules` et la relecture s'est faite par lecture du diff et du code appelant. Les nouveaux tests (masque, relances, e-mail, relecture au départ, audit « reprise ») n'ont donc pas été exécutés par moi.
