# Complément : PR 5378 allégée, champ fautif entouré

Planches « avant | après ». Avant : 03fffb2a (PR 5296). Après : 72deffff et le contour d'erreur (branche `fix/recette-portail-erreurs-allege`).
Largeurs 320, 390 et 1440 px (360 en plus pour « Mon compte »). Site compilé en local, base locale, personnes inventées, aucun envoi.

- Le message garde sa place près du bouton ; le contour montre où corriger quand il est hors de l'écran.
- `positionnement-*`, `mon-compte-nature-manquante` et `enquete-note-manquante` : contrôle du navigateur ou bouton grisé contournés pour voir notre message.
- `signer-code-second-clic` : R6, disparu.
- `captures.cjs` : le script de prise de vue et de mesure.
