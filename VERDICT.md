# Correction 2FA PR 5 : empreinte à clé secrète

FAIT — tête f670a97c0 (branche claude/2fa-codes-secours)

- Empreinte des codes de secours : HMAC-SHA256, déterministe (l'index unique reste utile). Clé dérivée par HKDF (étiquette propre « codes de secours 2FA ») du secret serveur des sessions, déjà exigé en production : aucune nouvelle variable d'environnement. Sans ce secret, pas d'empreinte (erreur).
- Comparaison en mémoire à temps constant ajoutée (`empreintesEgales`). L'usage unique reste une seule écriture conditionnelle (usedAt vide, count = 1), inchangée.
- Rien n'est activé.

## Joué

- vitest : auth-codes-secours (6) et connexion-codes-secours (8) : verts.
- Contre-épreuve : retour au SHA-256 simple, 2 tests rougissent ; remis, verts.
- tsc : sans erreur. prettier et eslint des fichiers touchés : propres.
- Non joué : test d'intégration sur vraie base (adapté pour définir le secret, non exécuté), tests/unit/ci en entier.
