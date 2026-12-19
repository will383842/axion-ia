# Verdict : appel-textes-ecrans

- PR : n° 4194 (brouillon, vers `claude/appel-assemblage`)
- Tête : `a4b7c81238b82de1f7d2eb3c91ce0ee7a5f1ad64`
- Avis : BON AVEC RÉSERVES (travail livré par la routine elle-même, non relu par un tiers)

## Fait

1. Message au client : l'essai ne réserve ni n'envoie plus rien (`appel-gestes.ts`, `messages-gestes-appel.ts`). Seul `demanderMessageAppel` envoie, une fois par demande. Aucun texte d'écran ou d'e-mail ne l'annonçait comme automatique.
2. Accord téléphone : `rappelSouhaite` passe de `lecture.ts` à `construire-appel.ts`, puis à la vue. Sans accord ou accord inconnu : pas de lien `tel:`, ni numéro en clair, lien « Écrire » (e-mail de l'entreprise) et phrase « Cette entreprise n'a pas demandé à être rappelée par téléphone. ». Le geste « J'ai parlé au client » reste.
3. Textes : « C'est à vous. Vous pouvez contacter le client. » ; « Une entreprise a fait une demande sur votre page. ».
4. Virement en examen : `src/server/equipe/demandes/echeance-examen.ts` (fonction pure, la plus proche entre le 15e jour de l'examen et l'échéance de 30 jours de l'autofacture). Phrase « Votre virement attend la fin d'un examen, au plus tard le {date}. » ; date absente : « En cours de vérification. Nous revenons vers vous. ».

## Tests lancés (résultats réels)

- tsc : propre.
- eslint et prettier sur les fichiers touchés : propres.
- Vitest ciblés (échéance, garde des messages, affichage des commissions, dossier `demandes/appel`, écrans de vérification) : 12 fichiers, 256 tests verts.
- `tests/unit/ci` en entier + structure-document + rate-limit + limites-connexion-admin + delai-interne : 251 fichiers verts, 1 ignoré, 2293 tests verts.
- NON joués : tests d'intégration Postgres (`appel-messages-gestes-postgres`, `commission-examen-affichage`), pas de base dans ce bac à sable. Leurs attentes ont été mises à jour à la main : à vérifier en CI.
- Garde « retirer puis voir rougir » : non rejouée pour chaque garde.

## Doutes

- Spéc 2 : « le bouton principal devient Écrire ». Aujourd'hui le seul bouton plein de la carte est « J'ai parlé au client » ; « Appeler » était un lien secondaire. J'ai remplacé « Appeler » par un lien « Écrire » de même rang et gardé un seul bouton plein. À trancher si Will veut « Écrire » en bouton plein.
- Sans e-mail d'entreprise lisible : pas de lien « Écrire », seule la phrase reste.
- Le champ `limites` de `ExamenAffiche` est remplacé par `ouvertures` (l'assemblage calcule la date avec l'autofacture). Une commission sans autofacture n'a pas de date (phrase sans date).
- Tests d'intégration modifiés (`appel-messages-gestes-postgres.spec.ts`, `commission-examen-affichage.spec.ts`) : les cas « file refusée / qui lève » passent maintenant par le clic.
- `examen-appel.ts`, `gestes-equipe.ts`, `controles-contact.ts`, tests 28, 29 et appel-espace-actions-postgres : non touchés. Aucune assertion e2e à signaler.
- Îlot client : `TEXTES_ILOT` inchangé, donc poids inchangé.
