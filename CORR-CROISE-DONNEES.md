# Correctifs du croisement « données » (lot 2)

Source : `git show origin/verdict/croise-donnees:VERDICT.md`. Lis-la en entier.

Crée une branche neuve `claude/corr-croise-donnees`, partie de `origin/main`, et ouvre une PR en brouillon. Avant de coder, lance `gh pr list --state open`, puis `gh pr diff N --name-only` sur #4230, #4231 et #4235. Si un fichier ci-dessous y est déjà modifié, code le point quand même et décris le recouvrement dans la PR.

Les décisions sont prises : ne les rediscute pas.

1. **Constat 1 (bloquant).** Dans `export-client.ts`, utilise la constante du régime d'appel (`REGIME_APPEL`, ou la constante qui existe déjà) à la place de `"appel"`. Ajoute un test qui écrit la valeur réelle (`appel_v4`) et qui vérifie que la demande et son journal d'appel sont bien dans l'export. Montre que ce test rougit sans le correctif.
2. **Constat 2.** Ajoute `alerte-demande-client` aux gabarits « sans coordonnées » de la copie d'envoi (`gabarits-copie-sans-coordonnees.ts`). L'objet est gardé, et le contenu reste dans la demande. N'efface aucune copie déjà enregistrée : la règle est de ne rien purger, de ne rien effacer et de ne faire aucune migration. Ajoute un test.
3. **Constat 3.** Masque l'adresse e-mail dans le journal et dans le texte de l'alerte : `alerte-retenue-depart.ts`, puis `queues.ts` aux endroits cités. Réutilise la fonction de masque du dépôt (voir `suppression.ts`). Ajoute un test.
4. **Constat 4.** Dans `traiter.ts:662`, n'envoie à Sentry que le code et le nom de l'erreur, comme le fait `copie-interne.ts`. Ajoute un test.
5. **Constat 5.** Ne change rien au code : le nom de l'entreprise reste visible, c'est une décision de Will. Ajoute seulement un commentaire court à l'endroit des deux règles, qui renvoie de l'une à l'autre.
6. **Constat 6.** Dans la confirmation de la console pour une attribution au même collaborateur après une reprise, affiche une phrase simple : « Ses coordonnées redeviendront visibles pour ce collaborateur. » Ajoute un test.
7. **Constat 7.** Ajoute un test d'architecture qui échoue si un fichier sous `src/app/apporteur` lit les champs de contact recopiés par `garde-clic.ts` sans passer par `coordonneesMasquees`.

Interdits :
- aucune suppression ni purge de données de personnes ;
- aucun interrupteur, aucune migration, aucun workflow ;
- ne touche pas `_layout.tsx`.

Le dépôt est public : n'écris aucune adresse réelle dans les tests.

Vérifications à lancer : tsc, eslint sur les fichiers touchés, et les tests ciblés (Postgres jetable si besoin).

Verdict sur `verdict/corr-croise-donnees` : `FAIT — PR #N, tête X`.
