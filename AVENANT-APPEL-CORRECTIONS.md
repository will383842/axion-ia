# Corrections de l'avenant « option d'appel » avant son activation

Pars de la dernière `origin/claude/appel-avenant` et crée la branche `claude/appel-avenant-corrections`. Une autre routine termine des finitions sur `claude/appel-avenant` : n'y pousse JAMAIS. Avant ton dernier commit, fusionne la dernière `origin/claude/appel-avenant` dans ta branche et règle les conflits en gardant les deux apports. Aucune migration. Interrupteurs éteints ; éteint = rien ne change. Ne touche ni au texte figé, ni aux écrans V10, ni à `ci.yml`, `Dockerfile`, `_layout.tsx`. Pour lire et chercher : Read, Grep, Glob ; dans Bash, des commandes simples, une à la fois.

Lis d'abord la relecture : `git show origin/verdict/relecture-4203:VERDICT.md` (les numéros ci-dessous sont les siens). Le texte figé fait foi.

- **N° 1.** Retirer de la fiche et du service la fin décidée par la Société pour UN seul apporteur. La fiche garde seulement la fin demandée par l'apporteur. Le geste global de la Société n'est pas dans ce lot ; un refus côté serveur aussi, pas seulement un bouton caché.
- **N° 2.** Une ligne `retire` dont `retire_at` est dans le futur compte comme active, dans `lireAvenantPageActif` et dans les deux chemins de proposition. Instant lu dans la transaction. Vérifie d'abord les autres appelants de `lireAvenantPageActif` et cite-les dans le verdict.
- **N° 3.** Ne code pas de voie de remplacement. Remplace « se traite à la main » par un message exact : cet apporteur a déjà accepté l'avenant précédent, la nouvelle proposition n'est pas possible pour lui aujourd'hui. Garde le refus.
- **N° 4.** À l'acceptation, version et empreinte du contrat en vigueur doivent être celles utilisées au remplissage ; sinon refus, message simple pour l'apporteur (« Votre contrat a changé, nous vous envoyons une nouvelle proposition. ») et signalement à l'équipe par le chemin d'alerte existant. Range ces valeurs dans un champ JSON existant de la ligne ; s'il n'y en a pas, recalcule depuis le texte rempli, sans migration.
- **N° 5.** Seul un e-mail qui porte réellement la copie de l'avenant d'appel compte comme notification : marque propre à cette variante, écrite au moment du rendu ou de l'envoi par le worker, exigée à la lecture. Un ancien worker ne doit jamais pouvoir la produire. Préfère un nom de gabarit distinct si le registre des gabarits le permet (un ancien worker échoue alors au lieu d'envoyer un autre texte).
- **N° 6.** Les finitions refusent déjà la prise après la fin de l'avenant. Vérifie que la fin du CONTRAT a le même effet ; complète sinon.
- **N° 7.** Empreinte du contrat absente, ou version sans empreinte correspondante : refuser la proposition (`dossierIncomplet`) avec un message clair à l'équipe.
- **N° 8.** Acte d'audit propre à cet avenant. **N° 9.** Alerte « Technique » si la première mise en file de l'e-mail échoue. **N° 10.** Clé de renvoi arrondie à la minute. **N° 12.** Test unitaire du filtre de version de `avenantPageAccepte`, et test Postgres de course « acceptation contre retrait ».

Chaque correction : un test qui rougit sans elle (vérifie-le vraiment). Postgres local pour 2, 4, 5, 6, 12. Puis `tests/unit/ci` en entier, `isolation-entre-apporteurs.spec.ts`, tsc, ESLint, Prettier. Pousse à chaque point terminé. Ouvre une PR BROUILLON, base `claude/appel-avenant`, titre neutre. Ne passe rien prêt, ne fusionne rien.

Verdict dans `verdict/appel-avenant-corrections:VERDICT.md` : tête, points faits, tests réellement lancés, reste.
