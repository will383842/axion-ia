# Verdict LOCAL-2 : tâche du worker et déclenchement (fiche locale par département)

Branche de code : `claude/local-tache` (partie de `origin/claude/local-socle`, dernier commit du socle intégré, rien à fusionner au moment du push). Aucune PR ouverte.

## Fait (section PR2, 2.1 à 2.7)

- 2.1 `src/server/equipe/fiche-departement/traiter.ts` : ordre strict interrupteur, état de la fiche, verrou, relecture, réservation du coût, appel, contrôle, enregistrement, rafraîchissement. Règles pures dans `traiter-regles.ts`. Verrou Redis à durée limitée (`verrou.ts`, 600 s, jeton, libération compare-et-supprime, fermé si Redis ne répond pas ou est factice). Échec technique ou contrôle insuffisant : brouillon, essais + 1, prochain essai à 7 jours. Plafond atteint ou absent, clés indisponibles : aucun essai compté, réservation libérée si rien n'a été facturé.
- 2.2 Worker : tâche `fiche_departement`, charge `{ tache, codeDepartement }`, union dans `types.ts` (plus d'`ameliorationId` pour cette tâche). Pas de nouvelle file ; les tâches existantes sont inchangées.
- 2.3 `demander.ts` : `demanderFicheDepartement(code)`, jobId `fiche-departement-<code>`, `removeOnComplete` et `removeOnFail` à `true`, ne lève jamais. Plus `demanderFicheDeLApporteur(apporteurId)` (lit le département sur la page de la personne).
- 2.4 `verification.ts` : appel après `creerPageProvisoire`, import paresseux, try/catch séparé (ajout de 8 lignes).
- 2.5 `filet.ts` + étape `fiches-departement` dans `passage-quotidien.ts`, après `pages-provisoires` : départements lus en base, publiées, archivées, épuisées et en attente retirées, 5 demandés par passage, interrupteur éteint = 0.
- 2.6 `src/server/equipe/cli/fiches-departement.ts` : `--etat`, `--departement <code>`, `--demarrage`. Sortie : codes et motifs seulement.
- 2.7 `chemins.ts` : après publication, rafraîchissement par `revaliderCheminsDepuisLeWorker` de `/fr/equipe`, la région, la page du département et les pages des personnes du département.

## Écarts et choix à connaître

- Le socle ne contient plus `cle-compte-a.ts` : il utilise la rotation commune des clés. Le cas « `compte_inattendu` : éteindre l'interrupteur et alerter » n'existe donc plus ; je ne l'ai pas recréé. « Compte A absent » devient `cles_indisponibles` (pas un essai).
- `--departement` et `--demarrage` sont des essais à blanc sans `--appliquer` (ils dépensent). Ajout non demandé, par prudence.
- Le contexte du contrôle lit `CommuneGeo` (nom) et `City` (slug facultatif) ; le nom du département vient de `nomDepartementSansArticle`.
- « Membres publiés » du filet = `TeamMember` catégorie apporteur, statut `published` ou page générique visible (`provisoireEnLigneAt` + statuts de parcours).
- La carte et `page-provisoire*` ne sont pas touchées.

## Pas fait

- Aucun test d'intégration avec une vraie base, Redis ou API : tout est simulé. Rien n'est allumé, aucune migration.
- Les points « non vérifiés » du plan (en-tête d'organisation, `output_config.format` avec les outils web, pages officielles, coût réel) restent à lever à l'allumage.

## Tests lancés (résultats réels)

- `vitest` : `src/server/equipe/fiche-departement` (dont `traiter.spec.ts` 22 tests, `demander-filet.spec.ts` 5), worker `content-pages-collaborateurs-worker.spec.ts`, `fiche-departement-branchement.spec.ts`, `page-provisoire-branchement-contresignature.spec.ts` : 10 fichiers, 217 tests, tous verts.
- `passage-rendez-vous.spec.ts` et `bascule-ancienne-regle-vers-rendez-vous.spec.ts` (étapes du passage) : 2 fichiers, 125 tests, verts.
- Prettier : appliqué. ESLint : 0 erreur (2 avertissements `no-console` de la commande, identiques à `interrupteur.ts`). `tsc --noEmit` avec `--max-old-space-size=13000` : sans erreur. Hook pre-commit : passé, sans `--no-verify`.
- Non lancé : la suite complète du dépôt (mémoire de la session limitée).

## Points incertains

- `departmentCode` de `TeamMember` peut ne pas être normalisé comme `codeValide` l'attend (ex. « 2a ») : le code invalide est alors ignoré sans effet.
- Le rafraîchissement passe par `/api/internal/revalidate` ; sans `REVALIDATE_SECRET` côté worker, il échoue en silence (journalisé) et l'ISR de 1 h prend le relais.
- Contrat app/worker : un worker plus ancien ignore `fiche_departement` (« tâche inconnue ignorée ») ; le filet quotidien rattrape.
