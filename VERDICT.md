BON AVEC RÉSERVES — tête relue `001dbad53b5f922ecc9e8bcff947efd555e7ee2a` (branche `claude/appel-avant-allumage`, PR #4213), angle B (contrat, données, sécurité)

Comparaison : `git diff origin/claude/appel-assemblage origin/claude/appel-avant-allumage` (assemblage = `67786bf22a`), 41 fichiers, 1 024 ajouts, 123 retraits. Aucun fichier du produit modifié, aucune PR ouverte.

Rien ne bloque la fusion : avec tous les interrupteurs éteints, le site se comporte comme l'assemblage, aucune migration, et le nouveau gabarit ne part que derrière `equipe.console_appels`. Quatre points sont à régler **avant l'allumage**.

## 1. Interrupteurs tous éteints

- `garde.ts` (`lireRegimeAppel`, `poserAppel`) : la réception exige maintenant `equipe.garde_demandes` ET `equipe.appel_reception`. Tout éteint : régime `null`, comme avant.
- `relecture-au-depart.ts` : un e-mail A1 à A8 ou C2 n'est plus retenu si une offre est déjà posée (`offreDejaPosee`). Tout éteint depuis toujours, aucune ligne `appel_v4` n'existe, donc aucun écart visible. Le préavis ne retient plus les e-mails d'appel (article 15.5) ; le seul e-mail qui pourrait en profiter interrupteurs éteints (A9) est déjà bloqué à l'émission par `equipe.appel_reception` (`emetteurs-appel.ts:377`).
- Fiche de la console : la vue reste `null` interrupteur éteint, sauf avenant accepté. « Proposer » et « Retirer » sont cachés et refusés côté serveur ; la fin demandée reste possible (voulu).
- **Écart en plus de la fin** : le **renvoi de l'exemplaire** n'est plus gardé par l'interrupteur (`proposition-appel.ts:439`). C'est écrit dans la note d'allumage et ne concerne que qui a déjà un avenant accepté. C'est quand même une deuxième exception à la règle « seule la fin reste possible » : à confirmer par Will (voir mineur 5).
- Espace de l'apporteur (`lecture.ts`, `construire-appel.ts`) : `offreEteinte` n'est calculé que s'il y a des cartes « appel ». Tout éteint : aucun changement.

## 2. Défauts classés

### Bloquant avant fusion

Aucun.

### Avant allumage

**A1. La note d'allumage promet plus que le code quand on éteint `equipe.appel_reception`.**
`docs/runbooks/allumer-la-reception-appel.md:22` (et le commentaire de `relecture-au-depart.ts`, `motifReceptionHorsService`) : « Une offre déjà posée garde ses e-mails si l'un des deux est éteint ensuite. »
Ce n'est vrai qu'au contrôle au départ. À l'émission, plusieurs envois ne regardent que `equipe.appel_reception` :

- les messages des gestes : `messages-gestes-appel.ts:43`, utilisés aux lignes 191, 220, 245, 292, 301 et 326 ;
- l'attribution A9 : `emetteurs-appel.ts:377` ;
- le rattrapage regarde les deux interrupteurs : `rattrapage-emails-appel.ts:485-487`.

Scénario : une offre est posée et prise, puis on éteint `equipe.appel_reception`. L'apporteur ne reçoit plus « coordonnées », « rappeler » ni « réservée » ; un e-mail perdu n'est plus rattrapé. Un exploitant qui suit la note croit que ces e-mails partent.

Correctif, au choix :

- écrire dans la note qu'éteindre `equipe.appel_reception` arrête aussi ces envois, même pour une offre posée, et qu'éteindre `equipe.garde_demandes` arrête le rattrapage ;
- ou aligner les émetteurs sur la même règle (en service OU offre déjà posée).

**A2. Le motif « entreprise déjà suivie » est écrit à tort si la réception passe hors service à la pose.**
`garde.ts:589` et `garde.ts:593` : si la relecture sans cache voit la réception hors service, la demande est reprise avec `MOTIF_OCCUPEE_A_LA_RECEPTION`. La console affiche alors « Entreprise déjà suivie : demande rendue à l'équipe » (`console.ts:633`), et `qui-appelle-ligne.ts:38` rend « axion_deja_suivie ».
Ce défaut existait pour `equipe.appel_reception` ; ce lot l'étend à `equipe.garde_demandes`.
Scénario : `equipe.garde_demandes` est éteint dans les 30 s du cache, entre le choix du régime et la pose. La demande est marquée « déjà suivie » sans qu'aucune entreprise ne soit suivie. C'est une information fausse pour l'équipe, pas une perte de client : la demande revient à l'équipe.
Correctif : quand la cause est « réception hors service », utiliser `MOTIF_APPEL_SANS_OFFRE` (ou un motif propre), jamais `MOTIF_OCCUPEE_A_LA_RECEPTION`.

**A3. Deux tests Postgres de la réception d'appel sont rouges, à l'identique sur l'assemblage.**

- `tests/integration/apporteurs/rattrapage-emails-appel-postgres.spec.ts` : 19 rouges sur 45. Le montage n'allume que `equipe.garde_demandes` (ligne 56), alors que le rattrapage exige aussi `equipe.appel_reception`.
- `tests/integration/apporteurs/appel-emetteurs-postgres.spec.ts:409` : 1 rouge. `emettreAttribuee` rend `ignore` faute de `equipe.appel_reception`. Ce fichier est modifié par le lot sans être corrigé.

Ce défaut n'est pas créé par #4213. Mais aucune preuve en base réelle ne couvre les envois en combinaisons partielles, c'est-à-dire ce qui change à l'allumage.
Correctif : allumer les deux interrupteurs dans le montage de ces deux fichiers, et ajouter un cas « `equipe.appel_reception` éteint après la pose ».

**A4. La relecture du contrat DANS la transaction n'est éprouvée que sur doublure.**
`option-appel-parcours.spec.ts` (cas « n°4 bis ») simule `$queryRaw` et `$transaction`. Aucun test en base réelle ne couvre :

- le verrou `FOR UPDATE ... ::uuid` ;
- un avenant de contrat enregistré pendant l'acceptation ;
- deux acceptations simultanées.

Une sonde jouée à la main sur la base de test montre que le cast `::uuid` est accepté et que la valeur levée dans `$transaction` ressort telle quelle, donc le refus `contrat_change` est bien rendu.
Correctif : ajouter ces trois cas à `avenant-appel-postgres.spec.ts`. Pour deux clics simultanés, on attend une seule acceptation, une seule notification, et un `ok` pour les deux.

### Mineurs

1. `acceptation-appel.ts:236` : le commentaire dit qu'« un avenant enregistré entre le contrôle et l'écriture est donc vu ». S'il est validé après le premier ordre de la transaction, il n'est pas vu : en Serializable, l'acceptation est simplement placée avant lui. Le résultat est cohérent, mais le commentaire promet trop. Correctif : écrire « vu s'il est validé avant le verrou ; sinon l'acceptation le précède ».
2. `reception-en-service.ts:48` : `offreDejaPosee` compte `repriseAt`, donc une demande reprise SANS offre (réception hors service, entreprise occupée) passe pour « offre posée ». Ce sont les règles de chaque gabarit qui retiennent alors les e-mails (`motif-retenue-appel.ts`), pas l'interrupteur. Rien ne part à tort aujourd'hui, mais c'est fragile si un gabarit sans règle sur la reprise est ajouté. Correctif : ne compter que `appelEtat` ou `gardeJusquAt`, ou documenter le cas.
3. `FormulaireGesteAppel.tsx:54` : le bouton ne se désactive pas pendant l'envoi. Un double clic sur « Enregistrer la fin demandée » affiche « Fin enregistrée » puis « Aucun avenant d'appel accepté à finir. » en alerte. Les données restent justes (requête conditionnée par le statut), mais le dernier message affiché est un refus trompeur. Correctif : `useFormStatus` pour désactiver le bouton pendant l'envoi.
4. `BlocAvenantAppel.tsx:2` : le commentaire « HTML sans JavaScript » n'est plus vrai, les formulaires passent par une fonction client et ne s'envoient qu'une fois la page hydratée. Correctif : mettre le commentaire à jour.
5. Renvoi de l'exemplaire possible interrupteur éteint : il envoie `apporteur-avenant-appel-enregistre`, et cet envoi peut faire prendre effet un avenant accepté mais pas encore notifié (`avenantAppelEnVigueur` lit la date de notification). C'est cohérent avec l'article 15.1, mais à confirmer explicitement par Will, puisque la consigne ne garde que la fin.
6. `interrupteurs.ts:351` : le commentaire dit « annoncée par l'écran et la commande ». La phrase n'est affichée que par la commande. L'écran a seulement le libellé allongé de `equipe.appel_reception`, rien sur `equipe.garde_demandes`. Correctif : ajouter la phrase au libellé de `equipe.garde_demandes`, ou corriger le commentaire.

## 3. Points vérifiés sans défaut

- **Transactions (acceptation)** :
  - verrou de la ligne en première requête, apporteur et avenants de contrat relus avec `tx` (`lireAvenantsEnregistres(…, db)`), heure prise dans la fonction relancée ;
  - écriture `changerStatutPage(…, { db: tx })` ;
  - alerte et notification APRÈS la validation ;
  - `contratChange` n'est pas pris pour un conflit, donc pas relancé ;
  - un clic en double est rattrapé par `rattraperCourse` (la ligne relue est `accepte`, donc `ok`, sans seconde notification) ;
  - une panne de mise en file alerte et laisse le renvoi.
- **Droits** : chaque action de la console appelle `session(niveau)` avant tout effet. Proposer et finir demandent `super_admin` ; retirer et renvoyer demandent `contresigner`. Les messages de refus sont des constantes (`MESSAGES_AVENANT_APPEL`, `TEXTES_GESTE_APPEL`), et `messagePourEcran` remplace tout message qui parle d'empreinte. Aucun identifiant, aucune empreinte, aucune donnée d'un autre dossier n'est exposé. L'espace de l'apporteur ne lit que son propre identifiant.
- **Nouvel e-mail `apporteur-examen-appel-non-retenu`** :
  - destiné à l'apporteur seul, rien à l'entreprise ;
  - texte « appel non retenu » : les faits relus, le droit de contester par écrit, la réponse sous trente jours ; aucune mention de vérification de l'apporteur ;
  - inscrit au registre des gabarits, à la famille, au catalogue, à l'opposition (`GABARITS_VERS_L_APPORTEUR`) et au cliquet G7 ;
  - envoi derrière `equipe.console_appels` (`server/actions/equipe/examen-appel.ts`) ;
  - émis sans `gabaritRepli`, volontairement (le texte générique serait faux).
    Versions différentes en vol : un worker du lot S3 qui ne connaît pas le nom reporte le job jusqu'à 90 min, puis échoue franchement. `dejaEnvoye` ignore les envois en échec, donc le rejeu de `rejouerCourriersExamen` (fenêtre de 3 jours) le renvoie une fois le worker à jour. Un worker plus ancien que S3 échoue sans rejeu garanti : la note impose donc à raison app et worker à jour avant le premier interrupteur.
- **Alertes (`alertes-appel.ts`)** : l'exclusion « close ailleurs » ne remplace aucune clé du filtre de chaque étape (pas d'`AND` dans u1 à u3). Le `OR … null` couvre `notIn`, qui sinon écarterait les valeurs nulles. u4 n'est pas touchée. Les modules importés n'ont pas de `server-only` (le worker les charge).
- **Note d'allumage** : vérifiée contre le code sur ces points :
  - l'ordre d'allumage ;
  - la règle des deux interrupteurs ;
  - « aucune migration » (aucun fichier `prisma/` dans le lot) ;
  - aucun repli pour les deux gabarits ;
  - « pas de retour arrière » : `lireAvenantPage` sur `main` ne filtre pas la version, l'affirmation est donc juste.
    Seule réserve : A1.

## 4. Ce qui a été joué

Environnement : `pnpm install --frozen-lockfile`, `pnpm prisma generate`, Postgres 16 local jetable (`prisma migrate deploy` complet), Redis local sans sauvegarde.

| Commande                                                                                                                                                                                                             | Résultat réel                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `vitest run` : reception-en-service, relecture-au-depart.appel, console-actions-appel-retour, option-appel-parcours, interrupteur-cli, courrier-examen-defavorable, construire-appel-offre-eteinte, BlocAvenantAppel | 8 fichiers, 274 tests verts                                              |
| `vitest run` alertes-appel.spec.ts avec Redis                                                                                                                                                                        | 25 verts                                                                 |
| `vitest --config vitest.integration.config.ts` : avenant-appel-postgres                                                                                                                                              | 14 verts                                                                 |
| idem : appel-reception-postgres                                                                                                                                                                                      | 28 verts                                                                 |
| idem : reception-appel-postgres                                                                                                                                                                                      | 7 verts                                                                  |
| idem : alertes-appel-postgres                                                                                                                                                                                        | 6 verts                                                                  |
| idem : appel-emetteurs-postgres                                                                                                                                                                                      | 17 verts, 1 rouge (ligne 409) ; même rouge sur l'assemblage `67786bf22a` |
| idem : rattrapage-emails-appel-postgres                                                                                                                                                                              | 26 verts, 19 rouges ; mêmes 19 rouges sur l'assemblage                   |
| Sonde jetable (hors dépôt) : `FOR UPDATE … ::uuid` + valeur levée dans `$transaction` Serializable                                                                                                                   | cast accepté, valeur rendue telle quelle                                 |

Non joué (angle A ou hors de portée de cette relecture) : tsc, ESLint, Prettier, `tests/unit/ci`, `tests/unit/e2e-harness`, cliquets d'e-mails complets, `pnpm bundle:check`, parcours Playwright 30. Les gardes n'ont pas été retirées une à une pour voir rougir leurs tests.
