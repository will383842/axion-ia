# Verdict rel3-4022-tests : BON

PR #4022, tête 56f7834f. Le dernier commit ne touche que 3 fichiers de tests (aucun fichier hors tests).

| Test | Vert | Code cassé | Remis |
| --- | --- | --- | --- |
| 1 offres-en-cours-doublon.spec.tsx (retrait de `d.garde.promesseClientAt !== null &&`) | 2/2 | ROUGE (2 échecs) | oui |
| 2 garde-origine-doublons.spec.ts (`return lues`) | 7/7 | ROUGE (1 échec) | oui |
| 3 garde.spec.ts, interrupteur éteint, apporteur abonné (branche d'extinction de passerGardes neutralisée) | 41/41 | ROUGE (rappels: 1 au lieu de 0) | oui |

Aucune modification du code n'a été poussée ; arbre propre après chaque casse.
