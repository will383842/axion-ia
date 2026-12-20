# Remise à jour de la PR 4219

- Tête de la branche avant mise à jour : dc62984eb7. Aucun push sur la branche de la PR.
- Fusion de origin/main (be6c20ddac) : 3 conflits (BlocAxionProvisoire.tsx, ProfilProvisoire.tsx, profil-provisoire.spec.tsx), tous de type « ajouté des deux côtés ».
- Choix : #4231 (déjà fusionnée) a posé le même bloc commun, le même bouton orange brique et la même page sans délai de rapport. J'ai gardé la version de main pour les trois fichiers. Écart restant avec la PR : main n'a ni lien par prestation ni lien « Découvrir la Journée IA », et affiche le bouton « Écrire à » selon l'existence du contact.
- Après résolution, l'arbre est identique à celui de main : la PR n'ajouterait plus aucune ligne.
- Tests : non joués, aucun code nouveau à contrôler (arbre = main).
- Specs e2e : aucune concernée, rien joué.
- Reste à faire : **à fermer** (contenu entièrement inclus dans main). Si Will veut les liens du bloc, ce serait une nouvelle PR.
