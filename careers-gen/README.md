# careers-gen/

Textes de départ des offres d'emploi, un fichier JSON par offre (lus par `scripts/seed-careers-*.ts`).

**Le dépôt et la base diffèrent.** Pour les 10 offres publiées ci-dessous, la base fait foi (lieu,
titres, marque) : `architecte-cloud-ia`, `consultant-data-strategie`, `consultant-ia-generative`,
`data-engineer`, `data-scientist`, `ingenieur-machine-learning`, `ingenieur-mlops`,
`ingenieur-rag-llm`, `product-manager-ia`, `prompt-engineer`.

🔴 **Ne pas lancer `.github/workflows/careers-grenoble-seed.yml`** : son entrée `dry_run` vaut `false`
par défaut, et il exécute `scripts/seed-careers-grenoble.ts`, qui réécrit ces 10 offres depuis le dépôt
(titres, corps, lieu et les autres champs), les repasse en « publiée » et déplace `updatedAt`.
