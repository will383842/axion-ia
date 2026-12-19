# Tâche : afficher le besoin du client avant la prise d'une demande

Base : `claude/appel-assemblage` (PR #4186). Branche à créer : `claude/appel-besoin`. Ouvre une PR en BROUILLON avec base `claude/appel-assemblage`. Ne pousse jamais sur `claude/appel-assemblage`.

## But
Sur la carte d'une demande proposée (état « offre »), l'espace montre déjà secteur, tranche d'effectif, département. `besoin` vaut toujours `null` (`demandes/appel/construire-appel.ts`, fin de `faitsDepuisEntreprise`). Il faut y mettre le SUJET choisi par le client dans le formulaire.

## Règles
1. Source unique : la valeur fermée `details.unifiedType` de la `Submission` (voir `src/lib/schemas/unified-contact-schema.ts`, `UNIFIED_CONTACT_TYPES`, `unifiedTypeLabel`). Vérifie le nom exact du champ écrit à l'enregistrement. Réutilise un libellé existant ou une table fermée de libellés courts en français ; ne recopie pas une seconde liste de types.
2. JAMAIS le message libre, un nom, une ville, un e-mail, `subType` libre ni un autre champ saisi. Valeur absente, inconnue, mal typée (nombre, tableau, objet, `__proto__`, `constructor`) : `null`. Jamais deviner. « autre » : `null`.
3. Types sans rapport avec un besoin client (presse, recrutement, investisseur, partenariat, support) : `null`.
4. Le besoin vient du client lui-même : il s'affiche même si les faits de l'entreprise sont inconnus ou écartés (origine du SIRET, diffusion, opposition). Ces écartements restent inchangés pour secteur, effectif, département. Si rien n'est connu : la phrase actuelle `faitsAbsents`.
5. La mention de source (`T.faitsSource`) doit rester vraie : si seul le besoin est connu, elle ne doit pas attribuer le besoin au registre des entreprises. Phrase courte, mots simples, par exemple « Sujet choisi par le client : Formation ».
6. Après la prise, le message et les coordonnées restent réglés par `coordonneesMasquees` : ne change rien.
7. Les deux vues (ancienne et V10) utilisent la même carte : vérifie les deux. Aucun interrupteur modifié, aucune migration, aucun poids client ajouté (composant serveur). Les courriers ne changent pas.
8. Corrige les commentaires devenus faux (« le besoin du client n'est jamais montré avant la prise »).

## Tests exigés
Table fermée entière ; valeurs hostiles ; besoin seul ; besoin + faits ; entreprise opposée = besoin oui, faits non ; aucun mot du message dans le HTML avant la prise ; lecture réelle (`lecture.ts`) avec le champ transmis. Prouve qu'ils rougissent quand la garde est retirée. Lance les tests du dossier `demandes`, `tests/unit/ci`, tsc, eslint et prettier sur les fichiers touchés. Capture mobile 360 px de la carte si possible.

Verdict : branche `verdict/appel-besoin`, fichier `VERDICT.md` (tête citée, ce qui est joué et non joué).
