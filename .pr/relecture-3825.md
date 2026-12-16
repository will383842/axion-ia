# Relecture PR #3825 (`feat/affectation-suivi`)

Périmètre : `git diff e8103bf04f..origin/feat/affectation-suivi` (6 commits, 26 fichiers). Le socle est relu à part.
Référence : `.pr/conception-page-provisoire.md` (branche `verdict/conception-page-provisoire`), D13 révisée : réservation datée de la **réception**.
PR non modifiée.

## VERDICT : À CORRIGER

### Règles d'argent

1. **Ne compile plus sur le socle corrigé.** `edf731eb` (pas encore dans la base de la PR) renomme `entrepriseDejaCliente` en `entrepriseDejaClienteALaReception`. Les deux appels à `evaluerAffectation` (`affectation-demande-page.ts`, chemins avec et sans SIRET) doivent suivre.
2. **« Déjà cliente » est contrôlée à la mauvaise date.** `entrepriseLibre(siret, maintenant)` regarde la date de l'évaluation, pas celle de la réception. Ce cas compte surtout pour une demande sans SIRET complétée plus tard. Un devis ou une facture émis **après** la réception, grâce à la personne, fait alors tomber l'entreprise en `deja_cliente`, puis en `perdue`, qui est terminale. Il faut contrôler à `recueAt` et exclure les pièces postérieures, comme le socle l'exige.
3. **L'antériorité D13 est contournée.** `entrepriseLibre` compte aussi les « présentations en cours » des autres personnes et la prise en charge de la Société. Une déclaration d'une autre personne faite **après** la réception, mais avant l'identification du SIRET, rend l'entreprise « non libre ». Le motif devient alors `deja_cliente` au lieu de passer par la comparaison `reservationAutreAt` / `recueAt`. Le contrôle art. 3.3 (pièces commerciales) doit être séparé de l'occupation par une autre personne, qui se juge **seulement** par l'horodatage.
4. **Le chemin « avenant non accepté » avec SIRET écrit `aucune` sans passer par `evaluerAffectation`.** Deux conséquences :
   - une demande `gardee` y est déclassée, ce que le socle interdit désormais (« gardée reste gardée ») ;
   - une demande `provisoire` passe à `aucune` alors que sa présentation reste `reservee`.

   Il faut toujours passer par la règle pure, et fermer la présentation quand le résultat n'est plus vivant.
5. **Aucune tâche planifiée pour l'échéance de la priorité.** `perdue` (priorité de 4 h ouvrées dépassée sans geste) n'est posée qu'à l'ouverture de l'espace de la personne ou de la console : 50 lignes au plus, à chaque GET. Entre-temps, la présentation `reservee` occupe le SIREN pendant ses 60 jours. Elle fait céder les demandes et les déclarations des autres, et une demande `provisoire` d'une autre personne passe à `perdue`, qui est **terminale**. Il faut soit un passage planifié idempotent, soit tenir compte de `finPriorite` dans `presentationOccupe` pour l'origine « demande de page ».
6. **Un SIRET saisi par la personne vaut réservation, sans aucun contrôle.** Il n'est confronté ni au nom ni à la ville de la demande. Il est pourtant daté de la réception. Une personne peut donc, des jours plus tard, saisir le SIRET d'une entreprise qu'une autre personne a déclarée entre-temps, et la lui prendre rétroactivement. C'est le risque que D13 d'origine écartait. Le SIRET saisi par la personne doit passer `a_trancher` (confirmation en console), ou au minimum être rapproché de la dénomination et de la ville de la demande.
7. **Les égalités et les cas « à trancher » n'ont aucune issue.** La liste « À trancher » de la console ne propose que le formulaire SIRET. Aucune action n'attribue ni ne libère l'entreprise : `horodatage_egal` et `controle_impossible` restent bloqués indéfiniment.
8. **Relances.** Un geste « joint » noté par la personne n'arrête pas les relances J+2 et J+7 envoyées à l'entreprise : `relances.ts` ne lit que `rappelAxionIssue`. Or la notice (PR 13) promet l'arrêt dès qu'une suite est notée. Il faut brancher le geste sur `relancesArreteesAt` (motif `joint`).

### Concurrence et idempotence

9. **Une même demande peut créer deux présentations.** `d` (`presentationId`, `affectation`), `gestes` et `dejaCliente` sont lus **hors** de la transaction. `avecRelanceSerialisation` ne rejoue que la transaction. Scénario :
   - la réception et un geste évaluent la même demande en même temps ;
   - A crée la présentation ;
   - B échoue en sérialisation, puis se rejoue avec `d.presentationId = null` périmé ;
   - B crée une **deuxième** présentation `reservee` sur le même SIREN, et la première reste orpheline.

   Il faut relire la demande **dans** la transaction, après le verrou, et tester `presentationId` à nouveau.

### Cloisonnement

10. **La vue console mêle les gestes de toutes les demandes.** Dans `lireVueSuiviConsole`, `siens = gestes.flatMap(...)` n'est **pas filtré** par `g.demandeId === d.id`. Deux effets :
    - l'alerte « aucune suite » de chaque ligne est calculée sur les gestes de tout le monde ;
    - la note affichée est la dernière note de n'importe quelle personne, attribuée à une autre.

    Le test ne couvre qu'une seule demande.

### Données personnelles

11. **Les notes de suivi ne sont jamais effacées ni exportées.** `team_member_suivis.note` est un texte libre de 280 caractères qui peut contenir des coordonnées. Aucun code ne l'efface : ni à la fin du contrat, ni par `effacerCollaborateurDefinitivement`, ni par `eraseSubmissionsForEmail` côté entreprise. Aucun export ne l'inclut non plus. La notice (PR 13) affirme pourtant « il les efface, avec ses notes, à la fin de celui-ci ». La table n'a pas de clé étrangère : la purge doit être explicite.
12. **`affectationEmpreinteEmail` n'est jamais écrite par la PR.** Le socle sait l'effacer (`edf731eb`), mais la PR ne la pose pas. Il faut soit l'écrire à l'affectation, comme le prévoit le socle, soit l'abandonner explicitement.

### Interrupteurs éteints

13. Interrupteurs éteints : sans effet. C'est vérifié :
    - `affectation_auto_page` est testé dans `evaluerEtAppliquerAffectation` et dans le repli `/contact` ;
    - `suivi_demande_page` est testé dans les lectures et dans l'action.

    En revanche, une fois `affectation_auto_page` allumé, le repli `/contact?depuis=equipe-<slug>` passe par `enregistrerDemandePage`. Il active donc **aussi** l'information du collaborateur, avec ses coordonnées : c'est un second effet sous une clé qui ne le dit pas. Il faut le documenter, ou le gater sur la clé d'information.

### Ce que le socle `edf731eb` oblige à adapter

- **Le renommage** de l'entrée de la règle pure (point 1), et un appel daté de `recueAt` (points 2 et 3).
- **« Gardée reste gardée »** : le court-circuit `avenant non accepté` doit disparaître (point 4). La même règle vaut pour `controle_impossible` : une demande `gardee` ne doit plus partir en `a_trancher`. Il faut donc passer à la règle pure la valeur `null` réellement lue, au lieu de la forcer.
- **`accordRetireAt` et `preavisOuvert`** (`etatPublic`) : la PR n'appelle pas `etatPublic`. En revanche, `collaborateurAffectable` doit aussi refuser une **nouvelle** affectation pendant un préavis ouvert, ou après retrait de l'accord à la page provisoire. Sinon, une page retirée au titre de D9 continue de recevoir des réservations par le repli `/contact`. Ce point est à vérifier, et à verrouiller par un test.
- **`affectationEmpreinteEmail`** (point 12).

### Bon

- Le verrou SIREN, la transaction Serializable et la réservation datée de `recueAt` sont en place.
- `perdue` est terminale, et une présentation close passe à `terminee` ou `deja_connue`, jamais supprimée.
- L'espace de la personne est cloisonné par `apporteurId` (lien et jeton relus, dossier signé, limite de débit). Le test d'isolation A/B est étendu.
- La console est gardée avant toute lecture. Le nom de l'autre occupant n'est jamais révélé.
- La correction de `sourceContactDepuis` (`-email`) est juste.
- Les textes de la PR 13 sont dormants : ils ne sont importés nulle part.
