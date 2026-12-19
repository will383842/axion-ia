# Corrections du contrat 2.11 et de l'avenant n° 2

Branche `claude/contrat-2-11-corrections` depuis `origin/main`, PR en brouillon vers `main`, verdict dans `verdict/contrat-2-11-corrections:VERDICT.md` (tête, tests lancés, liste des textes avant/après).
Fichiers : `src/features/apporteurs-reseau/contrat-v2-11.ts` (tableau REMPLACEMENTS), `avenant/texte-avenant-2-11.ts`, `avenant/resume-changements.ts` (seulement la partie 2.11), leurs tests et `docs/contrat-apporteur-clauses.md`.
Interdits : textes 2.6, 2.8, 2.9, 2.10 FIGÉS au caractère près (leurs empreintes de test ne bougent pas) ; `VERSION_AVENANT_CIBLE` reste « 2.8 » ; aucun interrupteur allumé ; aucune migration ; aucun envoi ; `src/content/legal.ts` inchangé. Titres et textes de PR neutres. Les empreintes de test 2.11 se recalculent.
Si une phrase « actuelle » ne se trouve pas telle quelle, ne devine pas : écris-le dans le verdict.

## Contrat 2.11
1. 4.5 ter : remplacer « une commission versée par erreur est corrigée selon l'article 5.7 » par « une commission versée à ce titre fait l'objet d'une reprise par avoir d'autofacture, selon les modalités de l'article 4.5, dans les vingt-quatre mois de son versement, par exception à la dernière phrase de l'article 5.7 ». Remplacer « depuis sa page (article 22 ter) » par « depuis sa page ou son lien personnel ».
2. 3.3 bis (e) : « la propre entreprise de l'Apporteur, au sens de l'article 4.5 ter, ou son employeur ».
3. 11.1 bis : « sont traitées selon l'article 12.1 » devient « sont traitées selon les articles 12.1 et 12.1 bis ».
4. 21 : « Les articles 3.1, 3.2, 3.3, 3.4, 3.4 bis, 3.5, 3.6, 3.7, 4, 5 ».
5. Annexe 2, 2.5 : « au titre de l'article 12.3 » devient « au titre des articles 12.1 bis et 12.3 ».
6. 4.5 bis : « (déclaration non sincère) » devient « (déclaration non sincère, ou réservation faite ou provoquée sans l'accord de l'entreprise) ».
7. 3.2, après « effectue lui-même. » : « Si l'entretien a néanmoins lieu avec l'entreprise, il est réputé réservé le jour où il a lieu. »
8. 7.2 : « dans la limite de cinq ans après la fin du contrat » devient « dans la limite de cinq ans à compter du dernier versement de commission relatif à l'entreprise concernée ou, à défaut, de la fin de la réservation ou de l'attribution ».
9. 11.2 : ajouter « La mise en demeure mentionne expressément la présente clause. » là où la mise en demeure est décrite.
10. 4.4 : ajouter « sous réserve de l'article 4.5 ter » là où le droit à commission est posé.

## Avenant n° 2
1. Préambule, à la fin : « Le présent avenant est réservé aux apporteurs liés par la version 2.8 ou 2.9 du contrat. » Et dans le code : `remplirTexteAvenant2_11` lève une erreur si la version signée n'est ni 2.8 ni 2.9 ; test.
2. Article 1, à la fin : « Les déclarations enregistrées avant cette date, et les commandes et commissions qui s'y rattachent, restent régies par la version antérieure, sauf pour les rendez-vous réservés à compter de la date d'effet (article 3 du présent avenant et article 13.5 de la version 2.11). » puis « L'avenant « Demandes reçues par votre page : option d'appel », s'il a été accepté, reste en vigueur. »
3. Article 2 (et même fond dans le résumé 2.11) :
 - « Les 6 mois partent du jour de la réservation et non plus de celui du rendez-vous tenu : ils peuvent donc finir plus tôt (article 3.4 ; moins favorable). » remplace « Les 6 mois partent du jour de la réservation. »
 - « propre société » devient « propre entreprise (même numéro SIREN) ».
 - nouveau point : « Une réservation faite ou provoquée sans l'accord de l'entreprise peut aussi entraîner une suspension des nouvelles déclarations, quinze jours au plus, et une résiliation (articles 3.7 et 11.2 ; moins favorable). » Vérifie la durée dans l'article 3.7.
 - nouveau point : « Si vous aviez signé la version 2.8 : le contrat prévoit désormais votre page à votre prénom, avec votre photo, dans l'équipe du site, si vous cochez la case prévue ; vous pouvez en demander le retrait à tout moment (article 22 ter). »
 - « Si la Société met fin au Contrat, » devient « Si la Société met fin au Contrat avec préavis (article 11.1), » et le point finit par « Cette poursuite ne s'applique pas à une résiliation pour manquement (article 11.2 ; moins favorable). »
 - 10 messages par jour : ajouter « sans dépasser le délai d'un mois de l'article 7.2 ». Message à 10 jours : ajouter « si aucun rendez-vous n'est encore réservé ».
4. Article 3.1 : « réservé à compter de la date d'effet » (et `MARQUEUR_CLAUSE_TRANSITOIRE_2_11`).
5. Article 5 : « vous cochez trois cases distinctes, et une quatrième si vous le souhaitez : » ; 1 et 2 inchangées ; 3. « J'accepte spécialement l'article 14 (tribunal compétent) » ; 4 (facultative). « Je confirme l'article 22 ter (ma page à mon prénom et ma photo sur le site) ; je peux en demander le retrait à tout moment ». Puis : « Ne pas cocher la quatrième case est sans conséquence : l'article 22 ter ne s'applique alors pas à vous. Si vous aviez déjà accepté cette clause, votre accord reste valable jusqu'à votre demande de retrait. »
 Dans le code, sans rien activer : exporte la liste de ces cases (clé, libellé, obligatoire) à côté du texte, avec un test qui vérifie que chaque libellé figure dans l'avenant. Ne modifie pas le parcours d'acceptation 2.8. Dis dans le verdict ce qu'il faudra brancher (page, action, fichier de preuve).

Tests ciblés : `avenant-2-11`, `contrat-2-11-*`, `depot`, acceptation 4.5, empreintes 2.8/2.9 ; tsc, eslint, prettier.
