# Résumé de PR : inventaire de l'espace et de la console apporteurs

Branche : `dc/v10-audit-inventaire` (depuis `main`). Aucune PR ouverte ; à ouvrir en brouillon si besoin.

1. Documentation seule : 6 fichiers sous `docs/audits/inventaire-v10/`. Aucun changement dans `src/`, `.github/`, `package.json`.
2. `ECRANS-ESPACE.md` : les 20 pages de `[id]/[jeton]` (route, composant, e-mails, jobs, interrupteur, textes, commit d'origine, état) et 3 pages voisines.
3. `ECRANS-CONSOLE.md` : les pages et routes de la console apporteurs, la sous-navigation et les composants de la fiche.
4. `EMAILS.md` : les 61 gabarits `apporteur-*` et `lead-apporteur-*`, regroupés par modèle, avec déclencheur et destinataire repris du catalogue.
5. Constat : le catalogue dit « pas encore émis » pour 4 gabarits, mais le code a un émetteur pour chacun (relevé mensuel, avenant proposé, avenant relancé, file d'attente).
6. `JOBS-ET-INTERRUPTEURS.md` : file `apporteur-crons` (8 passages programmés, 1 retiré), variables d'environnement et clés `equipe.*` du registre.
7. `ECARTS-V10.md` : V10 branché = cadre, « Mes entreprises », « Demandes reçues », écrans d'accès. Codé mais non branché : graphiques, `Feuille`, `EnTeteSection`, `AccesLimite`, `PageBientot`.
8. Limite principale : la valeur des interrupteurs en production n'est pas dans le dépôt ; « état » dit ce que le code fait par défaut.
9. Limite : aucune maquette V10 dans `docs/` ; la colonne « ce qui manque » compare le code à lui-même, pas à un cahier des charges.
10. Aucun build ni test lancé. `pnpm-lock.yaml` : branche créée depuis `main` sans changement de dépendances.
