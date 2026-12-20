# Verdict de relecture — PR #4203 (avenant « option d'appel », `option-appel-v1`)

- **Tête relue** : `904000acb1c42d73f8d044c3e9d14284b6e43db9` (`claude/appel-avenant`), comparée à `claude/appel-assemblage`.
- **Verdict : BON AVEC RÉSERVES.** Aucun constat bloquant tant que `equipe.avenant_appel` et `equipe.appel_reception` restent éteints. Les constats « important » ci-dessous sont à régler **avant d'allumer** l'un ou l'autre.

## Ce qui est juste (vérifié)

- **Texte figé** : le modèle `texte-option-appel-modele.ts` est identique, octet pour octet, au texte de référence (même SHA-256 `0793caea…2a43`, même longueur). Le remplissage refuse un champ inconnu, vide ou qui réintroduit `{{` ; la clôture (signataire, date, empreinte) n'est remplie qu'au clic.
- **Preuve** : empreinte du texte proposé recontrôlée à l'acceptation, empreinte du texte lu exigée, deux cases exigées, non cochées dans la page, IP hachée, navigateur résumé, texte rempli et son empreinte gardés dans la preuve.
- **Date d'effet** : uniquement après un envoi **réussi** (`sent` + `sent_at` au journal des e-mails), strictement avant la réception de la demande ; date recopiée une seule fois dans la preuve. Pas d'effet sur une simple mise en file.
- **Fin** : `retire_at` ne borne que les demandes reçues après ; le régime est écrit sur la demande à sa réception et n'est pas relu ensuite : une demande reçue pendant que l'avenant valait garde son régime. Contrat résilié : arrêt ; préavis : l'avenant continue.
- **Versions admises** : 2.8, 2.9, 2.11 (avenant de contrat en vigueur compris) ; 2.10, 2.6 et inconnue refusées.
- **Étanchéité des versions** : les lectures de `demandes-page-v1` (`avenantPageAccepte`, `enregistrer.ts`) filtrent leur version ; `avenantAppelEnVigueur` ne lit que `option-appel-v1`, par le client de transaction, et rend « non » sur toute erreur.
- **Concurrence** : acceptation, refus, retrait et fin sont des écritures conditionnées par le statut et la version ; une seule passe (test Postgres de course vert).
- **Cloisonnement** : la décision passe par le lien de l'apporteur (`lireDossierParLien`) puis par `dossier.id` ; « Voir en tant que » ne signe ni ne refuse (hors dossier d'essai posé par l'équipe, comme les autres avenants) ; droits de la console : proposer et finir = super administrateur, retirer et renvoyer = « contresigner » ; traces sans nom, e-mail ni motif ; interrupteur éteint = page 404, actions refusées, fiche inchangée. Le test d'isolation A/B couvre la page et les deux actions.

## Constats

### Bloquant

Aucun.

### Important (avant allumage)

1. **Fin « à l'initiative de la Société » pour un seul apporteur — non conforme à l'article 15.4.**
   `src/features/apporteurs-reseau/avenant-page/proposition-appel.ts:426-444` et `src/components/admin/apporteurs/fiche/BlocAvenantAppel.tsx:146`.
   Scénario : depuis la fiche d'un apporteur, un super administrateur choisit « La Société met fin » ; la ligne de cet apporteur seul passe en `retire` avec effet à trente jours. Le texte ne permet à la Société de cesser que **pour tous les apporteurs en même temps**.
   Correctif : ne garder sur la fiche que la fin demandée par l'apporteur ; la fin décidée par la Société devient un geste unique et global (toutes les lignes acceptées, même date d'effet, préavis écrit de trente jours), ou est retirée de ce lot.

2. **Pendant le préavis d'une fin, la ligne n'est plus « active » : une nouvelle proposition reste possible alors que l'avenant vaut encore.**
   `src/features/apporteurs-reseau/avenant-page/depot.ts:95-106` (`lireAvenantPageActif`), `proposition-appel.ts:202-212`, et le chemin de proposition de `demandes-page-v1`.
   Scénario : fin enregistrée avec `retire_at` dans trente jours ; la ligne est `retire`, l'index unique partiel ne la compte plus ; la console peut proposer `demandes-page-v1` (ou un nouvel `option-appel-v1`), et deux avenants peuvent valoir en même temps pour les mêmes demandes (`enregistrer.ts` rattache alors aussi la fenêtre de dix jours).
   Correctif : traiter comme active une ligne `retire` dont `retire_at` est postérieure à l'instant du geste, dans `lireAvenantPageActif` et dans les deux chemins de proposition ; test Postgres associé.

3. **Article 15.2 sans chemin : un signataire de `demandes-page-v1` ne peut jamais recevoir l'option d'appel.**
   `proposition-appel.ts:203-211` (message « se traite à la main »), `depot.ts:29-44` (`accepte` de `demandes-page-v1` sans sortie) et l'index unique partiel (une ligne active par apporteur, toutes versions).
   Scénario : l'apporteur a accepté `demandes-page-v1` ; « Proposer » rend « se traite à la main », mais aucune voie manuelle n'existe hors écriture directe en base. Le texte (art. 15.2, point 17 du résumé) prévoit pourtant ce remplacement pour les nouvelles demandes.
   Correctif : décision à prendre avant allumage ; une voie propre doit garder les droits nés sous `demandes-page-v1` pour les demandes reçues avant (lecture par `avenantPageId` rangé sur la demande, et `avenantPageAccepte` bornée par la date de notification de l'option d'appel), et ne touche pas à l'index sans migration dédiée.

4. **La version du contrat citée dans le texte n'est pas recontrôlée à l'acceptation.**
   `src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts:159-167`.
   Scénario : proposition remplie avec « version 2.8 » et l'empreinte du 2.8 ; l'apporteur signe ensuite l'avenant de contrat 2.11 ; il accepte un texte qui cite un contrat qui n'est plus celui en vigueur (la seule vérification est « version admise »).
   Correctif : ranger dans la ligne (ou recalculer à l'acceptation) la version et l'empreinte du contrat utilisées au remplissage ; si elles diffèrent de celles du moment, refuser avec `non_eligible` et faire reproposer.

5. **La preuve de notification ne distingue pas l'e-mail qui porte la copie de l'avenant d'appel.**
   `src/features/apporteurs-reseau/avenant-page/notification-appel.ts:48-63`.
   Scénario : la notification réutilise le nom de gabarit `apporteur-avenant-enregistre` ; un worker qui ne connaît pas encore la variante rend l'e-mail de l'avenant 2.8, la ligne du journal passe `sent`, et l'avenant d'appel prend effet sur un message qui ne contient pas sa copie (art. 15.1 et 16.2). La PR le note comme condition d'allumage, mais rien dans le code ne le garde.
   Correctif : faire écrire par le worker une marque propre à la variante sur la ligne du journal (ou vérifier la version du worker avant l'allumage) et ne retenir comme notification que les lignes qui portent cette marque.

6. **Articles 15.4 et 15.5 : les propositions non prises ne s'éteignent pas.**
   `proposition-appel.ts:420-471` et `garde.ts:160-198` : la fin ne borne que les demandes reçues après.
   Scénario : l'apporteur met fin à l'avenant (ou le contrat prend fin) alors qu'une demande lui est proposée sous `appel_v4` et non prise ; elle reste prenable, alors que le texte dit qu'elle s'éteint.
   Correctif : à la date d'effet de la fin (et à la fin du contrat), clore les propositions non prises de l'apporteur par le geste de fin d'offre existant, ou les refuser à la prise dès `retire_at <= maintenant` ; options, réservations et attributions déjà nées inchangées.

### Mineur

7. `proposition-appel.ts:278-279` : sans empreinte archivée, le texte contractuel reçoit « empreinte non disponible » au lieu d'une empreinte (même choix que `proposition.ts:108`). Et `proposition-appel.ts:268-276` : version tirée d'un avenant de contrat sans `texteContratSha256` → empreinte du contrat d'origine à côté du nouveau numéro de version. Correctif : refuser la proposition (`dossierIncomplet`) dans ces deux cas, ou faire valider la mention par Will.
8. `acceptation-appel.ts:97` : le refus en « Voir en tant que » est journalisé avec l'acte `avenant_page`, comme l'autre avenant ; on ne distingue pas les deux au journal d'audit. Correctif : acte propre (`avenant_appel`) ou version dans la trace.
9. `acceptation-appel.ts:199` : si la première mise en file échoue, rien ne la relance ni n'alerte ; seule la console le montre. Correctif : alerte « Technique » sur `echec`, ou rattrapage par le passage existant des e-mails en échec.
10. `proposition-appel.ts:400-406` : deux renvois simultanés partent tous les deux (clé à la milliseconde). Sans effet sur la date (la plus ancienne compte) ; correctif possible : clé arrondie à la minute.
11. `proposition-appel.ts:167` et `avenant-appel/page.tsx:141` : écriture (`constaterNotificationAppel`) pendant le rendu d'une page ; idempotente, acceptable, à garder en tête.
12. Tests : le filtre de version de `avenantPageAccepte` (`depot.ts:121`) n'est verrouillé que par le test Postgres (les tests unitaires restent verts sans lui) ; pas de test de course « acceptation contre retrait ».

## Tests réellement lancés (sur la tête relue, base Postgres 16 et Redis jetables)

- `vitest run` des tests de la PR et voisins (`avenant-page/__tests__`, page `avenant-appel`, `BlocAvenantAppel`, e-mail, `interrupteurs`, `avenant-appel-en-vigueur`, `enregistrer`, `garde*`) : **16 fichiers, 250 tests verts**.
- Intégration Postgres réel : `avenant-appel-postgres.spec.ts` (7) et `isolation-entre-apporteurs.spec.ts` (407) : **414 verts**.
- `tests/unit/ci` en entier + `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : **251 fichiers verts, 1 ignoré ; 2 294 tests verts, 11 ignorés**.
- `tsc --noEmit` : aucune erreur. ESLint et Prettier (3.9.6) sur les fichiers touchés : propres.
- Gardes retirées une à une (puis remises) :
  - filtre de version dans `avenantPageAccepte` → tests unitaires verts (constat 12), test Postgres « étanchéité » **rouge** ;
  - filtre de version dans `enregistrer.ts` → `enregistrer.spec.ts` **rouge** ;
  - refus en « Voir en tant que » → tests de l'acceptation **rouges** ;
  - « strictement après la notification » remplacé par « au plus tard » → `avenant-appel-en-vigueur.spec.ts` **rouge**.
- Non lancé : le test d'interface `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts` (Playwright, il faut le site construit).
