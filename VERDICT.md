À CORRIGER

# Relecture Opus de la PR #3987 : contrat et RGPD

- **Tête relue** : `cf5a48927f9c46b63c3691a06f3a14031f2bfb8b` (branche `claude/contrat-conservation-3-ans-retrait-rien-recu-1797520112`, base `701d84751`)
- **Date** : 2026-12-19, routine « S3 relecture Opus 3987 »
- **PR non modifiée** : ni commit sur la branche, ni passage en « prête », ni fusion.

## Ce qui est vérifié et tient

| Contrôle | Résultat |
| --- | --- |
| Texte 2.8 inchangé | `contrat-v2.ts` identique à la base. Empreinte calculée `d8884a8145c20fefe432dfffe860d0b7016a118800b126ade4623755b889663c`, égale à celle figée dans `avenant/console-texte.ts:50` et `avenant/__tests__/console.spec.ts:157`. |
| Texte 2.9 inchangé | `contrat-v2-9.ts` identique à la base et à `origin/main` (même sha1 de fichier). Empreinte calculée du texte : `379d3331b5d247ea5f97c129312d3af06c07d848032cab854eca5f291b1f93f7`. Aucun test ne la fige (voir constat 6). |
| Texte 2.11 | Empreinte calculée `bce583753d396cfd6e583887d6ffb798b88ac2bce65fcab25d0dc5d0199b4d32`, égale à celle figée par le test. |
| Interrupteur `APPORTEURS_CONTRAT_2_11` | Éteint : lu seulement par `contrat2_11Actif` (valeur exacte « true »). Absent des fichiers `.env*`, du `Dockerfile` et des workflows. Le texte 2.11 n'est lu que par l'avenant n° 2, le résumé et les tests. |
| Ancres de remplacement | Les 19 ancres de `REMPLACEMENTS` sont présentes **une fois** dans le texte 2.9 de base, dont les deux nouvelles (« aussi longtemps qu'elle poursuit cette activité, sans échéance… » et « **4.6 — Parrainage.** »). La construction lève sinon. |
| Rien d'envoyé ni de signable en ligne | `VERSION_AVENANT_CIBLE` vaut « 2.8 » (`console-texte.ts:27`) ; `VERSIONS_TEXTE_COMPLET_AFFICHABLE` = `["2.8"]` ; aucune console, aucun envoi ni aucune page ne lit `TEXTE_AVENANT_2_11`. La page d'avenant lit `resumeCeQuiChange(avenant.versionCible)`, et aucun avenant 2.11 ne peut être créé. Aucune migration, `legal.ts` non touché. |
| Offre de priorité | Plus aucune mention (« priorit… ») dans l'avenant, le résumé ni le test de l'avenant. |
| 4.5 ter et article 3 | Cohérent avec 3.3 bis (e) (« la propre société de l'Apporteur ou son employeur », refus qui « n'est pas un manquement ») : même formule « n'est pas un manquement ». Placé avant 4.6, absent de 2.8 et 2.9 (test). |
| 4.5 ter et articles 2.6, 4, 12.1 bis | Aucun conflit : 12.1 bis renvoie à « articles 4, 5 et 12.3 », donc 4.5 ter s'applique aussi aux commandes maintenues après la fin du Contrat ; 2.6 (personne de l'Apporteur, préposés) n'est pas contredit. |
| Avenant article 2 et résumé | La ligne 4.5 ter est la même dans l'avenant et dans `RESUME_CE_QUI_CHANGE["2.11"]`. |
| Retrait de l'e-mail « Rien reçu ? » | Fiche `demandes-garde.md`, export (commentaire seul) et test du registre cohérents ; rien n'écrit plus les deux colonnes. |

**Tests lancés** (Vitest, sur la tête relue) : `contrat-2-11-texte`, tout `avenant/`, `avenant-page/`, `contrat-2-9-clause-page-equipe`, `contrat-2-10-article-22-ter-v2`, `page-equipe-textes-et-regles`, `rgpd-registre-garde`, `la-notice-personnes-presentees-cite-l-adresse`, `la-notice-dit-vrai-sur-les-demandes-des-pages` : **19 fichiers, 244 réussis, 1 « à écrire » (attendu), 0 échec.**

Passage élargi (`src/features/apporteurs-reseau`, `gdpr-export`, `src/server/equipe/demandes`) : **559 fichiers, 7 057 réussis, 3 sautés, 7 « à écrire », 0 échec.**

## Constats, du plus grave au moins grave

### 1. À corriger avant l'activation : l'article 12.1 bis renvoie à un article 16 qui ne permet pas à la Société de résilier

`texte-avenant-2-11.ts`, article 7 :

> « Lorsque la Société résilie le Contrat au titre de l'article 11.1 ou de l'article 16, … »

L'article 16 (« Cession ») est identique en 2.8, 2.9 et 2.11. Il ne donne aucun droit de résiliation à la Société ; il en donne un à l'**Apporteur** : « L'Apporteur peut, dans les trente jours de la notification de la cession, résilier le contrat sans préavis. » Le renvoi est donc vide, et un juge pourrait le lire comme visant la fin du contrat après cession, sans savoir laquelle. Le renvoi à 16 n'est pas non plus cohérent avec 12.5, qui cite « articles 2.6 et 16 » pour la seule considération de la personne.

**Reformulation proposée** (selon l'intention, à trancher par Will) :

- si 12.1 bis doit aussi couvrir la résiliation de l'Apporteur après une cession : « Lorsque le Contrat prend fin par la résiliation de la Société au titre de l'article 11.1, ou par celle de l'Apporteur au titre de l'article 16 à la suite d'une cession, … » ;
- sinon : « Lorsque la Société résilie le Contrat au titre de l'article 11.1, … ».

### 2. Réserve importante : la durée de trois ans n'est écrite ni dans la notice publique, ni dans le registre, ni dans l'export

Le contrat 2.11 (7.2 al. 2) et l'avenant (article 2) promettent :

> « pendant trois ans à compter de leur réception ou du dernier contact venu de la personne. À l'issue de ce délai, ou plus tôt à la demande de la personne, elles sont mises à l'écart […] dans la limite de cinq ans après la fin du contrat. »

Dans le dépôt, à la tête relue :

- **Notice publique** (`src/content/legal.ts`, rubrique « Personnes présentées par un apporteur d'affaires », ancre `personnes-presentees-par-un-apporteur`) : « Conservation : elles sont conservées tant qu'elles restent exactes et que vous exercez la fonction pour laquelle elles ont été recueillies, et jusqu'à votre opposition ou votre demande d'effacement ; elles ne sont pas supprimées automatiquement ». Aucune durée chiffrée, ce qui correspond au « sans échéance » de la 2.9 et non à la 2.11.
- **Registre** : la seule fiche versionnée touchée (`docs/rgpd/demandes-garde.md`) dit « Demande : comme les demandes » et ne parle pas des personnes présentées. Le registre de la console (`conformite-rgpd`) est en base : non vérifiable ici.
- **Export** (`src/app/api/gdpr-export/route.ts`, `src/lib/rgpd-reseau-apporteur.ts`) : l'entrée `presenteePar` ne dit rien de la durée. Pour comparaison, `reponsesRecues` porte la sienne (« revue au plus tard 3 ans après le dernier échange »).

La notice finale est annoncée dans `axion-plans-prive` (`contrat-apporteurs/notice-rgpd-personnes-presentees-et-demandes-2026-12-17.md`), hors de portée de cette relecture. Tant que la 2.11 est éteinte, la notice en ligne correspond au contrat en vigueur (2.9) : rien n'est faux aujourd'hui. Mais 7.2 exige que le message d'information indique « sa durée », et le contrat 2.11 limite la conservation « aux durées qu'elle porte à la connaissance de la personne ».

**Proposé** : (a) dans le lot d'activation, remplacer la phrase de `legal.ts` par « Conservation : trois ans à compter de la réception de vos coordonnées ou de votre dernier contact avec nous ; à l'issue de ce délai, ou plus tôt à votre demande, elles sont retirées de nos outils de prospection et conservées seulement le temps nécessaire à la preuve de la rémunération de l'apporteur, au plus cinq ans après la fin de son contrat. Elles ne sont pas supprimées automatiquement. » ; (b) ajouter la même durée dans le commentaire `presenteePar` de l'export et dans la fiche du registre ; (c) dès cette PR, un test qui empêche d'allumer `APPORTEURS_CONTRAT_2_11` tant que la rubrique `personnes-presentees-par-un-apporteur` ne contient pas « trois ans » (ou au minimum un `it.todo` explicite dans `contrat-2-11-texte.spec.ts`).

### 3. Réserve : 12.1 bis n'est pas dans le texte 2.11 joint et signé

L'avenant (article 1) remplace le Contrat par « la version 2.11 jointe », dont l'empreinte est figée et signée. L'article 7 de l'avenant ajoute 12.1 bis et la mention « Sous réserve de l'article 12.1 bis, » en tête de 12.1, mais `REMPLACEMENTS` ne les insère pas dans `CONTRAT_V2_11_MARKDOWN`. Le contrat signé ne contient donc pas l'article qu'il dit contenir, et son 12.1 garde : « un rendez-vous qui a lieu après cette date est sans effet, même s'il a été pris avant elle ». Ce n'est pas nul en droit (l'avenant modifie le Contrat), mais un apporteur qui lit son contrat 2.11 ne voit ni 12.1 bis ni la réserve.

**Proposé** : ajouter deux remplacements dans `contrat-v2-11.ts` : « **12.1** Les réservations provisoires » → « **12.1** Sous réserve de l'article 12.1 bis, les réservations provisoires », et l'insertion de « **12.1 bis** … » avant « **12.2** ». L'article 7 de l'avenant ne garderait alors que l'engagement unilatéral pour les apporteurs qui refusent. Cela change l'empreinte 2.11 : à décider par Will.

### 4. Réserve : le résumé (`RESUME_CE_QUI_CHANGE["2.11"]`) n'a ni la conservation ni 12.1 bis

L'article 2 de l'avenant a reçu deux lignes (« Les données des personnes que vous présentez sont conservées trois ans… » et « Que vous acceptiez l'avenant ou non, l'article 12.1 bis… »). Le résumé affiché par la page d'avenant (`resume-changements.ts`) ne les a pas : il garde trois lignes. La description de la PR dit pourtant « Résumé de l'avenant (article 2) : deux lignes, conservation et 12.1 bis ». Ce résumé est ce que l'apporteur lit avant de cocher « J'ai lu le résumé des changements ».

**Proposé** : ajouter à `RESUME_CE_QUI_CHANGE["2.11"]`, avant la dernière ligne : « Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart. » et « Si Axion-IA.com met fin à votre contrat, vos réservations et attributions en cours continuent jusqu'à leur terme, que vous acceptiez cet avenant ou non. »

### 5. Réserve de rédaction : la ligne de l'article 2 sur 12.1 bis est inexacte pour qui refuse

Avenant, article 2 :

> « Que vous acceptiez l'avenant ou non, l'article 12.1 bis du Contrat vous protège, par un engagement unilatéral de la Société (article 7). »

Pour un apporteur qui refuse, son Contrat (2.8 ou 2.9) n'a pas d'article 12.1 bis : c'est l'engagement unilatéral qui le protège, pas « l'article 12.1 bis du Contrat ». Par ailleurs, l'engagement doit être « notifié le même jour à tous les apporteurs dans les conditions de l'article 20 » : aucun texte de cet engagement n'existe dans le dépôt. C'est correct tant que rien n'est envoyé, mais le lot d'activation devra le rédiger et l'envoyer le jour même.

**Proposé** : « Si la Société met fin au Contrat, vos réservations et attributions en cours se poursuivent jusqu'à leur terme : c'est l'article 12.1 bis si vous acceptez, et un engagement unilatéral de la Société si vous refusez (article 7). »

### 6. Remarques mineures

- **4.5 ter et « sa propre entreprise »** : 4.5 ter la définit par « le même numéro SIREN que lui », alors que 3.3 bis (e) dit « la propre société de l'Apporteur ou son employeur », sans définition. Un apporteur micro-entrepreneur qui dirige aussi une SARL (autre SIREN) ne peut pas la déclarer (3.3 bis), mais une commande de cette SARL faite depuis sa page reste commissionnée (4.5 ter). Pareil pour la commande de son employeur. Si c'est voulu, rien à faire. Sinon : « …ou par sa propre entreprise, c'est-à-dire une entreprise portant le même numéro SIREN que lui, ou par une société qu'il contrôle au sens de l'article L.233-3 du code de commerce… ». À trancher par Will ; ne pas élargir sans décision.
- **4.5 ter sans reprise** : 4.5 bis prévoit la reprise d'une commission versée à tort, 4.5 ter non (« n'a aucune autre conséquence »). Une commission versée par erreur sur une telle commande se corrige par 5.7 (« erreur matérielle »). C'est suffisant, mais on peut l'écrire : « …n'a aucune autre conséquence pour l'Apporteur ; une commission versée par erreur est corrigée selon l'article 5.7. »
- **Renvoi à la page** : « depuis sa page » gagnerait un renvoi : « depuis sa page (article 22 ter) ».
- **Empreinte 2.9 non figée** : aucun test ne fige l'empreinte du texte 2.9 (`379d3331…`), alors que la 2.11 est construite dessus et que des contrats 2.9 sont signés. Une ligne de test suffirait.
- **Antérieur à la PR** : dans le texte 2.11, 11.1 bis (« les rendez-vous qui ont lieu pendant le préavis valident l'attribution ») et 12.1 (« un rendez-vous qui a lieu après cette date est sans effet ») parlent encore de la règle du rendez-vous **tenu**, alors que 3.2 parle désormais de la **réservation**. Hors du périmètre de cette PR, à reprendre avec le constat 3.
- **Commentaire de l'export** (`route.ts:300-301`) : la ligne fait plus de 100 caractères après la modification ; Prettier ne rompt pas les commentaires, ce n'est que de la forme.

## Ce qui reste à Will

1. Trancher le renvoi à l'article 16 (constat 1) : c'est le seul point qui rend une clause boiteuse.
2. Décider si 12.1 bis entre dans le texte 2.11 lui-même (constat 3 ; change l'empreinte 2.11).
3. Faire publier la notice finale avec la durée de trois ans avant d'allumer `APPORTEURS_CONTRAT_2_11` (constat 2).
