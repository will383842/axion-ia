# Rapport de correction, PR #4233

Tête poussée sur `claude/coordonnees-espace-seulement` : `a92f077d08c22ad54484cd77d2143f0b1509204c` (push normal, sans force).

## Fait

1. **Demande terminée masquée côté serveur.** Nouveau calcul `demandeTerminee` (`src/lib/equipe/demande-terminee.ts`, même règle que la carte : `etatRappel(...).phase === "termine"`). `terminee` est passé par `lecture.ts`, `acces-collaborateur.ts` et `construire-appel.ts` (`EntreeAppel.terminee`). Une demande close n'envoie plus aucune coordonnée à la page. Fichiers `_v10` non touchés.
2. **Export art. 15** : même règle que l'espace, plus de coordonnées pour une demande terminée ou reprise.
3. **Tests ajoutés** : lecture de l'espace (demande terminée, demande reprise, « Voir en tant que » même lecture donc même masque) et export (terminée / reprise). La résiliation n'est pas retestée : la page reste introuvable sans dossier signé (`page.tsx`), non modifié ici.
4. **Réserves « exactitude » et « global »** :
   - nom de l'entreprise conservé après reprise ou fin de demande (le masque complet ne vise que contact, téléphone, e-mail, ville, message) ; deux anciens tests mis à jour en ce sens ;
   - commentaire périmé de `gabarits-copie-sans-coordonnees.ts` corrigé ;
   - variante d'aperçu `avec-coordonnees` renommée `avec-espace`.

## Non fait (à décider)

- **Annonce partie après une reprise** (exactitude n° 2) : l'annonce « coordonnées dans votre espace » peut encore partir après reprise. La retenir change un comportement voulu et testé (`relecture-au-depart`) : laissé tel quel, à trancher.
- **Vue V10** (`_v10`, global n° 2) : consigne de ne pas y toucher. Côté serveur plus aucune coordonnée n'arrive ; le bouton « J'ai parlé au client » et la phrase « vous pouvez toujours le joindre » y restent à reprendre dans une autre PR.

## Tests lancés (résultats réels)

- `tests/unit/ci` + `structure-document` + `rate-limit` + `limites-connexion-admin` + `delai-interne-sous-le-budget` : 253 fichiers verts, 1 ignoré ; 2 307 tests verts.
- Lot ciblé (espace, équipe/demandes, demandes de contact, `src/lib/equipe`) : verts après correction des fixtures (champs absents) ; `lecture-appel.spec.ts` : 26/26.
- tsc : vert (hook pré-commit) ; eslint et prettier : propres.
- Garde retirée une fois (`terminee` dans `lecture.ts`) : 2 tests rougissent ; remise en place.
- Relances aux entreprises : non touchées, restent éteintes.
