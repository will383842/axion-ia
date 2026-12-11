# L4a — Colonnes de livraison sur les réponses écrites à la main

## Ce que ça change

- Une migration (`20261211100000_livraison_reponses`) ajoute **quatre colonnes facultatives** à `submission_replies` : `livraison_evenement`, `livraison_le`, `livraison_motif`, `alerte_livraison_le`.
- Une migration (`20261211100000_livraison_reponses`) ajoute **quatre colonnes facultatives** à `submission_replies` : `livraison_evenement`, `livraison_le`, `livraison_motif`, `livraison_le`, `livraison_motif`, `alerte_livraison_le`.
- `prisma/schema.prisma` : les quatre champs optionnels sur `SubmissionReply`, et la classification `rgpd: dossier-client` sur le modèle (le motif stocké doit être masqué par `redactEmail` avant écriture, jamais d'adresse en clair).
- Un test de garde (`livraison-reponses-migration-additive.spec.ts`) : aucun DROP, NOT NULL, DEFAULT ni renommage.
- **Aucun code ne lit ni n'écrit ces colonnes** : c'est voulu (contrat app/worker d'AGENTS.md, migrations seules d'abord).

## Risque

Très faible : ajout seul, sans défaut, sans contrainte, sans énumération. L'ancien conteneur (app ou worker) tourne sans connaître les colonnes. Le verrou de table est bref (pas de réécriture).
À faire avant de fusionner L4b : vérifier `prisma migrate status` dans le conteneur app (l'entrypoint migre en best-effort).

## Retour arrière

Rien à défaire côté code. Si besoin, les colonnes inutilisées peuvent rester ; leur retrait serait une migration séparée, après coup (jamais dans cette PR).

## Contrôles

`prisma validate`, `pnpm typecheck` (avec `--max-old-space-size=12000` : la mémoire par défaut ne suffit pas), `pnpm lint` (0 erreur), tests de schéma/RGPD verts. Je n'ai pas touché `pnpm-lock.yaml`.

## Hors périmètre

La décision de Will (texte entier des réponses reçues, chiffré par `encryptPii`, revue à 3 ans, aucune suppression automatique) concerne L5a, pas ce lot.
