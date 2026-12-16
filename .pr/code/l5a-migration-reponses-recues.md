# L5a — Migration : colonnes pour les réponses reçues des contacts

## Ce que ça change

- Nouvelle migration `20261211120000_reponses_entrantes_contact` : sept colonnes ajoutées à `submission_inbound_replies` (`corps_chiffre`, `origine`, `rattachement`, `reponse_a_id`, `in_reply_to`, `pieces_jointes`, `notifie_le`).
- `prisma/schema.prisma` : le modèle `SubmissionInboundReply` reçoit les champs correspondants, la classification `/// rgpd: dossier-client`, et son commentaire est corrigé (la « purge à 24 mois » n'existe plus ; décision de Will : texte entier gardé, chiffré par `encryptPii`, revue à 3 ans, aucune suppression automatique).
- Un `rollback.sql` est fourni (à n'utiliser que sur décision du fondateur).
- Aucun code applicatif ni worker ne lit ou n'écrit ces colonnes : elles servent au lot L5b.

## Risque

Faible. Ajout seul : colonnes nullables, sans défaut, sans clé étrangère, sans énumération, `ADD COLUMN IF NOT EXISTS`. Aucun DROP, aucun renommage. L'app et le worker, dans n'importe quelle version, restent compatibles. Après la mise en ligne, vérifier que la migration est passée (`prisma migrate status` dans le conteneur app) avant de fusionner L5b.

## Retour arrière

Ne rien faire de précis : les colonnes vides ne gênent personne. Si besoin, `rollback.sql` (après sauvegarde et retrait du code lecteur).

## Vérifications

- `prisma validate` : OK.
- 45 fichiers de tests de schéma et de migration (`tests/unit/ci`) : 366 tests verts.
- `pnpm typecheck` : vert (exécuté par le hook de pré-commit, avec `NODE_OPTIONS=--max-old-space-size=10240` : le plafond par défaut de 4 Go manque de mémoire sur cette machine).
- ESLint : aucun fichier TS modifié ; lint-staged vert au commit.
- `pnpm-lock.yaml` : inchangé.
