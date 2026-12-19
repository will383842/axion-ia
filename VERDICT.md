# Verdict — corrections du contrat 2.11 et de l'avenant n° 2

Tête : `46533e0eb28fb1c08e1fdb3a495b3531dbc1f559` (PR #4195, brouillon). Fichiers : `contrat-v2-11.ts`, `avenant/texte-avenant-2-11.ts`, `avenant/resume-changements.ts`, deux tests, `docs/contrat-apporteur-clauses.md`. Non touchés : textes 2.6 à 2.10, `VERSION_AVENANT_CIBLE` (« 2.8 »), `legal.ts`, interrupteurs, migrations.

## Tests lancés (résultats réels)

- `vitest run src/features/apporteurs-reseau` (avenant + **tests** : 463 fichiers) : 5692 réussis, 6 à faire, 0 échec.
- `tests/unit/ci` en entier + `a11y/structure-document` : 2262 réussis, 11 ignorés, 0 échec.
- `tsc --noEmit` : propre. ESLint et Prettier sur les fichiers touchés : propres.
- Non lancés : `rate-limit.spec`, `limites-connexion-admin.spec`, `delai-interne-sous-le-budget.spec` (hors périmètre, aucun fichier concerné). Contre-épreuve « retirer une garde » : faite seulement par les échecs observés avant mise à jour des attentes (4 tests rouges sur ancres et empreinte) ; la garde de version de `remplirTexteAvenant2_11` est couverte par un test dédié, non retirée à la main.
- Empreintes 2.8, 2.9, 2.10 : inchangées (tests verts). Empreinte 2.11 recalculée : `a0bc7b6ba322b1e5cb98b9618015dc7aa21ecaeeeab936e79f72bc6dc8274bf4` ; avenant : `9b8ad0bc484f0fde712c797d5d2befb13313473bba3183b14717b7d8942b87e4` (calculée avant mise en forme Prettier : voir la remarque en fin).

## Contrat 2.11 : avant → après

1. 4.5 ter : « une commission versée par erreur est corrigée selon l'article 5.7 » → « une commission versée à ce titre fait l'objet d'une reprise par avoir d'autofacture, selon les modalités de l'article 4.5, dans les vingt-quatre mois de son versement, par exception à la dernière phrase de l'article 5.7 » ; « depuis sa page (article 22 ter) » → « depuis sa page ou son lien personnel ».
2. 3.3 bis (e) : « la propre société de l'Apporteur ou son employeur » → « la propre entreprise de l'Apporteur, au sens de l'article 4.5 ter, ou son employeur ».
3. 11.1 bis : « selon l'article 12.1 » → « selon les articles 12.1 et 12.1 bis ».
4. 21 : « Les articles 3.3, 3.5, 4, 5 » (2.9) → « Les articles 3.1, 3.2, 3.3, 3.4, 3.4 bis, 3.5, 3.6, 3.7, 4, 5 ».
5. Annexe 2, 2.5 : « au titre de l'article 12.3 » → « au titre des articles 12.1 bis et 12.3 ».
6. 4.5 bis : « (déclaration non sincère) » → « (déclaration non sincère, ou réservation faite ou provoquée sans l'accord de l'entreprise) ».
7. 3.2 : après « effectue lui-même. » ajout de « Si l'entretien a néanmoins lieu avec l'entreprise, il est réputé réservé le jour où il a lieu. » (placé après la phrase en gras, fermée par « lui-même.** »).
8. 7.2 : « cinq ans après la fin du contrat » → « cinq ans à compter du dernier versement de commission relatif à l'entreprise concernée ou, à défaut, de la fin de la réservation ou de l'attribution ».
9. 11.2 : ajout, juste après « restée sans effet pendant quinze jours. », de « La mise en demeure mentionne expressément la présente clause. »
10. 4.4 : l'article 4.4 ne pose le droit à commission que dans son paragraphe « Sont commissionnées toutes les commandes… » ; j'y ai mis « Sous réserve de l'article 4.5 ter, sont commissionnées… ». À confirmer par Will si un autre endroit était visé.

## Avenant n° 2 : avant → après

- Préambule : ajout de la phrase de réserve 2.8/2.9 ; `remplirTexteAvenant2_11` lève si la version signée n'est ni 2.8 ni 2.9 (test).
- Article 1 : ajout des deux phrases demandées (déclarations antérieures ; avenant « option d'appel »).
- Article 2 : 6 mois (moins favorable) ; « propre entreprise (même numéro SIREN) » ; point suspension quinze jours au plus (durée vérifiée à l'article 3.7 : « quinze jours à compter de sa notification ») ; point page à votre prénom (22 ter) ; « avec préavis (article 11.1) » + fin « résiliation pour manquement » ; « sans dépasser le délai d'un mois de l'article 7.2 » ; message à 10 jours « si aucun rendez-vous n'est encore réservé ». Même fond dans `resume-changements.ts` (2.11 seulement).
- Article 3.1 : « réservé à compter de la date d'effet » ; `MARQUEUR_CLAUSE_TRANSITOIRE_2_11` aligné.
- Article 5 : trois cases + une quatrième facultative, avec le paragraphe sur la quatrième case. Export `CASES_AVENANT_2_11` (clé, libellé, obligatoire) et `VERSIONS_SIGNEES_AVENANT_2_11` ; test : chaque libellé figure dans l'avenant.

## À brancher plus tard (rien n'est activé)

Page d'acceptation de l'avenant (afficher les quatre cases, la quatrième facultative), action serveur d'acceptation (valider les trois obligatoires, enregistrer la quatrième), fichier de preuve (cases cochées, dont la quatrième, avec l'empreinte du texte), puis l'activation de `VERSION_AVENANT_CIBLE` et de l'interrupteur — lot à part. Le parcours 2.8 n'est pas modifié.

## Constat

Aucune phrase « actuelle » introuvable. Réserve : l'empreinte de l'avenant ci-dessus a été relevée avant le passage de Prettier sur le fichier TS ; le contenu du gabarit n'est pas reformaté, mais l'empreinte exacte se lit dans `TEXTE_AVENANT_2_11_SHA256`. Verdict : BON AVEC RÉSERVES (point 10 de la liste à confirmer).
