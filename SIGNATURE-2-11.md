# Signature directe du contrat 2.11 par un nouvel apporteur (éteint)

Branche de travail : `claude/signature-2-11`, créée depuis `origin/claude/avenant-2-11-parcours`. PR en BROUILLON avec pour base `claude/avenant-2-11-parcours`. Aucune migration, aucun interrupteur allumé, aucun texte validé modifié (`CONTRAT_V2_11_MARKDOWN` et ses empreintes restent intacts). Outils : Read, Grep, Glob ; commandes Bash simples, une à la fois.

Aujourd'hui `signature.ts` fait signer la version 2.9 (`CONTRAT_VERSION_EN_SERVICE`) et `gabaritContrat2_11` n'est branché nulle part. But : quand `contrat2_11Actif()` est vrai, un NOUVEL apporteur lit et signe directement la version 2.11 ; éteint, tout reste strictement identique.

1. Recense d'abord tous les lecteurs de la version à signer et de la version signée : écran de signature, aperçu, PDF, preuve, e-mails, contresignature en console, « Mes documents », règles, cases de signature (`estDepuis2_11`, `texteAcceptation`). Écris ce plan dans le verdict avant de coder.
2. Une seule fonction décide de la version à faire signer, lue côté serveur. La version montrée et la version signée doivent être la même : si l'interrupteur change entre l'affichage et le clic, refus clair (« Le texte a été mis à jour, relisez-le ») et rien d'écrit.
3. Un dossier déjà signé en 2.9 et pas encore contresigné garde la 2.9 partout. Rien ne change pour un contrat existant.
4. Les cases affichées sont celles que le texte 2.11 annonce ; la case facultative n'est jamais cochée d'avance ni exigée. SIREN actif toujours exigé.
5. Règle de validation, grille et parrainage : un signataire direct 2.11 est traité comme un titulaire de l'avenant n° 2, jamais éligible à un avenant de plus.
6. Contresignature, PDF, empreintes et preuve portent la bonne version. Aucune pièce d'une autre version écrasée.
7. Écran simple : un seul bouton principal, mots simples, lisible à 360 px, résultat visible après le clic.

Tests d'abord (rouges puis verts) : éteint identique, allumé, bascule pendant la lecture, dossier 2.9 en attente, double clic, Postgres réel si possible. Fin : tests ciblés, `tsc`, ESLint, Prettier, `tests/unit/ci`. Verdict dans `verdict/signature-2-11`, fichier `VERDICT.md`, avec ce qui n'a pas été joué et l'ordre de mise en service.
