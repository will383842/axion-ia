# Rapport : corrections notice #4196 (routine 534)

Tête finale de `claude/notice-demandes-appel` : `3ed0e675`.

## Phrases changées (FR)

- Avant la prise : « il connaît seulement, quand nous les connaissons, le secteur de votre entreprise, sa tranche d'effectif, son département et votre besoin. Il ne reçoit ni le nom de votre entreprise, ni votre nom, ni vos coordonnées, ni votre message. »
- Page pas encore complétée (`non_envoye_page_provisoire`, `decision.ts` : rien n'est transmis) : « elles ne lui sont pas transmises, et il n'en est informé d'aucune façon : Axion-IA.com vous répond seule. »
- Téléphone : « votre téléphone si vous l'avez donné et avez coché la case de rappel ».
- Après l'échange : « …s'il a pu vous joindre, le nom de la personne qu'il a eue, quand et par quel moyen, la suite que vous souhaitez et sa date… ».
- Relances : « …au plus deux fois à son sujet, en plus du court message de rappel décrit plus haut ».
- Conservation : « …puis nous les retirons de nos outils de prospection et ne les conservons que le temps nécessaire à la preuve des commissions, dans la limite de cinq ans à compter du dernier versement de commission… ». « Elles ne sont pas supprimées automatiquement » est conservé.
- Équivalents EN écrits. « par une personne qu'il nous a déclarée » : non touché.

## Plafond de conservation

Constante partagée `src/content/conservation-commissions.ts` (FR/EN), utilisée par la rubrique « demandes » et par l'e-mail `entreprise-information-coordonnees.tsx`. La rubrique « personnes présentées » garde son texte littéral ; un test vérifie qu'elle contient la même clause.

## Tests

- `PHRASES_FR` mis à jour, `PHRASES_EN` ajouté ; nouveaux contrôles : nom retiré avant la reprise (`lecture.ts`), téléphone selon l'accord (`appel-vue.ts`), page provisoire (`decision.ts`), égalité de la clause.
- `vitest run` de la spec : 20/20. `vitest run tests/unit/ci` : 255 fichiers passés, 1 ignoré. `vitest run src/content` : 142/142.
- `tsc --noEmit` : exécuté par le hook pre-commit (OK) ; hors hook il a manqué de mémoire (tas par défaut).
- Prettier : fait sur la spec, la constante et le gabarit. Sur `legal.ts`, Prettier a été refusé par le hook de confidentialité de la session : les deux concaténations ont été mises en forme à la main. À vérifier par la CI (Gate 0).
- ESLint : lancé sur la spec, la constante et le gabarit, sans sortie ; non lancé sur `legal.ts`, pour la même raison.
- `vitest related` : remplacé par `vitest run src/content`.
