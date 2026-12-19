# Tâche : dernières corrections de texte du contrat 2.11 et de l'avenant n° 2 (PR 4195)

Travailler sur la branche EXISTANTE `claude/contrat-2-11-corrections` (ne pas ouvrir d'autre PR, la laisser en BROUILLON). Dossier : `src/features/apporteurs-reseau/`. Phrases à poser MOT POUR MOT. Si une phrase contredit le texte voisin, ne pas improviser : le signaler dans le verdict. Textes 2.6, 2.8, 2.9, 2.10 et `demandes-page-v1` intouchables.

## `contrat-v2-11.ts`
1. 13.5, après le (c) : « ; (d) l'article 12.1 bis s'applique aussi aux réservations provisoires et aux attributions nées de déclarations enregistrées avant la prise d'effet » (adapter la seule ponctuation finale).
2. 13.5 (a) : « est régi par l'article 3.2 de la présente version » → « est régi, avec l'attribution qui en naît, par les articles 3.2, 3.4, 3.7 et 4.5 bis de la présente version ».
3. 3.2, Lissage : « les suivants partent les jours suivants, dans l'ordre des déclarations. » → « les suivants partent les jours suivants, dans l'ordre des déclarations, sans dépasser le délai d'un mois de l'article 7.2. »
4. 4.5 ter, à la fin du paragraphe : « Pour l'application de l'article 12.4, la commission ainsi versée est comprise dans la limite prévue à cet article. »
5. 7.2 : après « de la fin de la réservation ou de l'attribution » ajouter « ou, si aucune n'est née, de l'enregistrement de la déclaration ».

## `avenant/texte-avenant-2-11.ts`
6. Art. 1, après « (article 3 du présent avenant et article 13.5 de la version 2.11) » : « et sous réserve de l'article 12.1 bis de la version 2.11, qui s'applique aussi à ces déclarations ».
7. Art. 1, à la fin : « L'avenant « Demandes reçues par votre page », si vous l'avez accepté et qu'il n'a pas été remplacé, reste aussi en vigueur. »
8. Art. 3.1 : « (article 3.2 de la version 2.11) » → « (articles 3.2, 3.4, 3.7 et 4.5 bis de la version 2.11) ».
9. Art. 2, remplacer la puce « Ne vaut pas réservation… » par : « Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait, même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (article 3.2 ; moins favorable). » Vérifier que l'article 3.2 du contrat 2.11 ASSEMBLÉ dit bien cela ; citer sa phrase dans le verdict.
10. Art. 2, propre entreprise : après « même depuis votre page » conserver la référence, puis ajouter la phrase « Une commission déjà versée à ce titre est reprise, dans les vingt-quatre mois de son versement (moins favorable). »
11. Art. 2, réservation sans accord : « sinon aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (articles 3.7 et 4.5 bis ; moins favorable) ».

## `avenant/resume-changements.ts` (version « 2.11 »)
12. Mêmes ajouts que 9, 10 et 11, sans numéro d'article (« moins favorable » entre parenthèses).
13. « Elle peut aussi entraîner une suspension » → « Une réservation faite ou provoquée sans l'accord de l'entreprise peut aussi entraîner une suspension ».

## Tests et documentation
- Adapter les tests qui citent les anciennes phrases, ajouter un test par phrase nouvelle, dans le contrat ASSEMBLÉ.
- Écrire EN DUR l'empreinte de l'avenant n° 2 (`TEXTE_AVENANT_2_11_SHA256`) et refiger celle du contrat 2.11 ; prouver que supprimer une phrase fait rougir.
- `docs/contrat-apporteur-clauses.md` : aligner si besoin.
- Lancer les tests du dossier `apporteurs-reseau`, le typage, ESLint et Prettier des fichiers touchés.

Verdict : branche `verdict/contrat-2-11-corrections-2`, `VERDICT.md` avec tête, tests réellement lancés, les deux empreintes, et le texte assemblé complet des articles 3.2, 4.5 bis, 4.5 ter, 7.2, 12.1 bis, 12.4 et 13.5.
