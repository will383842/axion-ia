# Verdict : relances automatiques aux entreprises (`equipe.relances_entreprise`)

- Tête relue : `main` à `12613b715b60bdf1fda3520dd98557be41ee7e85`
- Nature : audit en lecture seule. Aucun code produit modifié. Cette branche n'ajoute que ce fichier et un test d'audit (`tests/unit/audit/reprise-aucun-rappel-apporteur.spec.ts`).
- **Verdict : BON AVEC RÉSERVES.** Le mécanisme est solide. Trois points sont à corriger avant d'allumer l'interrupteur.

## Réponses courtes

### 1. Le système est-il complet et sans erreur ?

Presque. Ce qui est juste :

- **Double envoi** : protégé. Chaque relance porte un identifiant de job fixe (`relances.ts:272`). Le marqueur n'est posé qu'après une mise en file réussie (`relances.ts:291-295`). Le worker traite un passage à la fois (`apporteur-crons-worker.ts`, `concurrency: 1`).
- **Arrêts** : un rendez-vous, un client joint, un rappel déclaré, une demande close, archivée, répondue ailleurs ou opposée arrêtent les relances (`relances.ts:217-225`). L'opposition est aussi relue au départ par le worker (`verdict-envoi.ts:91-94`).
- **Après une reprise par Axion-IA.com** : la reprise seule ne déclenche rien. La relance ne part que si Axion-IA.com a appelé sans joindre le client (`relances.ts:241`). C'est le comportement voulu.
- **Fin** : deux relances au plus (J+2 puis J+7 ouvrés), puis plus rien (`relances.ts:151`, `249-259`).
- **Texte** : aucun délai de rapport, « Axion-IA.com » en entier, la personne de la page n'est jamais nommée. J'ai rendu les deux e-mails pour le vérifier.
- **Lien d'opposition** : présent en pied de page (gabarit en famille B, test `entreprise-demande-page-relance.spec.tsx` « le pied porte le lien d'opposition »).

Défauts trouvés :

- **Envoi un jour férié** : le passage tourne du lundi au vendredi (`queues.ts:318`, `"0 8 * * 1-5"`). `relances.ts` ne vérifie jamais que le jour est ouvré. Je l'ai reproduit : une demande reçue le mardi 22/12, appelée sans réponse, reçoit sa relance le **vendredi 25/12**. Même chose les 1/1, 1/5, 8/5, 14/7 et les autres fériés tombant en semaine.
- **Demande attribuée ou close par un autre apporteur** : en régime « appel », une demande attribuée par la console (`attribuee`, `forcee`) ou close parce qu'un autre apporteur a réservé l'entreprise (`close_autre`) n'arrête pas les relances. `etat-rappel.ts:117-127` la dit pourtant « terminée, aucune relance du client ». Reproduit : si Axion-IA.com avait appelé sans réponse avant, la relance part, et la seconde annonce « nous clôturerons votre demande » alors que le dossier est entre d'autres mains.
- **Ville du siège dans le pied de page** : l'adresse légale commune à tous les e-mails (`legal-footer.ts`, rendue par `_layout.tsx`) contient la ville du siège. Le corps du message ne la contient pas. C'est la mention légale obligatoire et le gabarit commun est hors de mon périmètre. Will doit trancher si la règle « jamais Grenoble » s'applique aussi au pied légal.
- **Échec de mise en file muet** : quand la mise en file échoue (`relances.ts:277-280`) ou que Redis est absent (`relances.ts:291`), le passage continue sans rien écrire au journal. La relance est bien reprise au passage suivant, mais une panne durable ne se voit que par les autres alarmes (santé de Redis et des e-mails).

### 2. À qui partent ces relances ?

**Seulement à l'entreprise.** De son côté, le collaborateur ou l'apporteur peut recevoir, sur la même demande :

- `apporteur-demande-via-page` : l'annonce de la demande, à sa réception (`informer.ts:239`).
- `garde-collaborateur-rappel` : « l'heure limite approche ». Régime garde seulement, qui n'est jamais attribué aujourd'hui (`garde.ts:736`).
- En régime appel (interrupteur à part) :
  - `demande-appel-offre`, `-coordonnees`, `-rappeler`, `-delai-fini`, `-reservee`, `-reponse`, `-attribuee` (`emetteurs-appel.ts`) ;
  - `apporteur-presentation-non-retenue` (`courrier-examen-defavorable.ts:62`).
- Aucun SMS ni notification push. Les alertes Telegram et `alerte-demande-client` vont à l'équipe interne, jamais au collaborateur.

L'entreprise peut aussi recevoir `demande-appel-client-essai` (régime appel), qui ne nomme l'apporteur que par son prénom.

### 3. Après une reprise, le collaborateur cesse-t-il de recevoir tout rappel ?

**Oui pour les rappels, avec deux trous pour les e-mails déjà en file.**

- Les e-mails de rappel du régime appel refusent la mise en file après une reprise (`emetteurs-appel.ts:152`, `178`, `206`, `438`). Le worker les relit au moment d'envoyer (`motif-retenue-appel.ts`, appelé par `relecture-au-depart.ts:899-911`).
- Le rappel du régime garde exige `repriseAt: null` (`garde.ts:837` et `857`).
- **Trous** :
  - `apporteur-demande-via-page` et `garde-collaborateur-rappel` ne sont pas relus au départ.
  - Un réessai après échec, ou un e-mail garé pour validation, part même si la reprise a eu lieu entre-temps.
  - Hors régime, sans fenêtre de rappel, la demande est reprise juste après la mise en file de l'annonce (`informer.ts:255`) : l'annonce part donc toujours après la reprise. C'est voulu (« Axion-IA.com s'en occupe »), mais avec les coordonnées complètes.
- **Preuve** : le test `tests/unit/audit/reprise-aucun-rappel-apporteur.spec.ts` passe (9/9) :
  - chaque gabarit de rappel est retenu dès que `repriseAt` est posé ;
  - les émetteurs et le passage de la garde filtrent la reprise ;
  - deux `it.fails` décrivent les trous ci-dessus.

  Garde retirée une fois (règle de l'offre et émetteur de l'offre) : 3 tests rougissent. Garde remise : vert.

### 4. Que voit le collaborateur dans son espace après une reprise ?

**Ça dépend du régime, et le cas courant est le mauvais.**

- **Régime appel** : carte « Axion-IA.com s'en occupe », sans coordonnées ni bouton (`construire-appel.ts:143`, masque `masque-coordonnees.ts:33`). Correct.
- **Sans régime** (le parcours courant tant que le régime appel est éteint, `enregistrer.ts:231-233`) : la demande reste affichée comme si elle était encore à lui.
  - Texte « Axion-IA.com rappelle ce client. Vous pouvez toujours le joindre… » (`textes-demandes.ts:26-27`).
  - **Bouton « J'ai parlé au client » actif** (`VueDemandes.tsx:113-135`). Seul « J'ai essayé » disparaît.
  - Nom du contact, **téléphone cliquable**, e-mail et message restent affichés, pour toujours, même une fois la demande terminée (`masque-coordonnees.ts:30`, `VueDemandes.tsx:136-158`).
- **Régime garde acceptée, puis reprise** : coordonnées toujours visibles (`masque-coordonnees.ts:31`). Ce régime est inactif aujourd'hui.

### 5. Coordonnées de l'entreprise dans les e-mails au collaborateur

| E-mail                                                                                                   | Nom entreprise | Nom du contact | Téléphone | E-mail  | Message                                                               |
| -------------------------------------------------------------------------------------------------------- | -------------- | -------------- | --------- | ------- | --------------------------------------------------------------------- |
| `apporteur-demande-via-page`, sans régime, avec coordonnées                                              | oui            | **oui**        | **oui**   | **oui** | **oui** (1000 caractères max)                                         |
| `apporteur-demande-via-page`, régime garde                                                               | oui            | non            | non       | non     | non                                                                   |
| `apporteur-demande-via-page`, sans coordonnées                                                           | non            | non            | non       | non     | non                                                                   |
| `garde-collaborateur-rappel`                                                                             | oui            | non            | non       | non     | non                                                                   |
| `demande-appel-offre`, `-coordonnees`, `-rappeler`, `-delai-fini`, `-reservee`, `-reponse`, `-attribuee` | oui            | non            | non       | non     | non                                                                   |
| `apporteur-presentation-non-retenue`                                                                     | oui            | non            | non       | non     | non (mais un texte libre « faits » écrit par l'équipe, sans contrôle) |
| `apporteur-attribution-confirmee`                                                                        | oui            | non            | non       | non     | non                                                                   |

Notes :

- L'annonce sans régime contient aussi la ville et le SIRET.
- Ses coordonnées voyagent en clair dans la charge du job (`informer.ts:229-235`).

**Seul `apporteur-demande-via-page` (sans régime) viole la règle de Will.** Fichiers à changer :

1. `src/server/equipe/demandes/informer.ts:229-235` : ne plus mettre `contactNom`, `contactEmail`, `contactTelephone` ni `message` dans la charge.
2. `src/lib/email/templates/apporteur-demande-via-page.tsx` : ne plus lire ni afficher ces champs (≈ l. 37-41, 199-203, 232-237). C'est aussi ce qui protège les jobs déjà en file. Revoir les phrases « Ces coordonnées vous sont transmises… » (≈ l. 140) et l'intro (≈ l. 124-132).
3. `src/server/email/apercu/payloads-exemple.ts:443-455` et `src/server/email/apercu/catalogue.ts:688` : exemple et texte d'aperçu.
4. Tests à adapter : `informer.spec.ts`, `informer-garde.spec.ts`, `apporteur-demande-via-page.spec.tsx`, `apporteur-demande-via-page-fenetre.spec.tsx`.

**L'espace retire-t-il les coordonnées après une reprise ?** Seulement en régime appel. Sans régime (le cas courant), non.

À changer :

- `src/lib/equipe/masque-coordonnees.ts:30` : masquer aussi quand `repriseAt` est posé, régime vide ou garde. ⚠️ Cette règle unique sert aussi à l'export art. 15 : le décider pour les deux.
- `VueDemandes.tsx:113-119` : plus de bouton « J'ai parlé au client » après une reprise.
- `textes-demandes.ts:26-27` : texte de la carte.

## Défauts classés

### À corriger avant allumage

1. **Relance envoyée un jour férié en semaine** (`relances.ts:119`, `queues.ts:318`).
   - Scénario reproduit : demande du mardi 22/12, appel sans réponse ; la relance part le vendredi 25/12.
   - Correctif : au début de `passerRelancesDemandesPages`, sortir si `estJourOuvreDemandes(jour de Paris de maintenant)` est faux. Ajouter un test sur le 25/12 et le 1/1.
2. **Relances poursuivies sur une demande attribuée (`attribuee`, `forcee`) ou close par un autre apporteur (`close_autre`)** (`relances.ts:217-231`).
   - Scénario reproduit : appel d'Axion-IA.com sans réponse, puis attribution ; le J+2 part, puis le J+7 « nous clôturerons votre demande ».
   - Correctif : ajouter ces états aux arrêts, avec un motif inscrit dans `LIBELLES_MOTIF_ARRET`. Aligner sur `motifDeFin` (`etat-rappel.ts:115-132`).
3. **Coordonnées de l'entreprise dans l'e-mail au collaborateur, et dans son espace après une reprise** (parcours sans régime ; voir question 5).
   - Aujourd'hui, téléphone, e-mail, nom du contact et message partent par e-mail, puis restent cliquables dans l'espace avec le bouton « J'ai parlé au client » après la reprise.
   - Cela ne bloque pas techniquement les relances, mais c'est contraire à la règle de Will, et la reprise est précisément le moment où l'entreprise reçoit les relances d'Axion-IA.com : le collaborateur peut appeler en parallèle sans le savoir.

### Détail

4. **Ville du siège dans le pied légal commun** (`legal-footer.ts`) : à trancher par Will (mention légale obligatoire, gabarit commun hors périmètre).
5. **Échec de mise en file sans trace** (`relances.ts:277-280`, `291`) : ajouter une ligne de journal neutre (nom d'étape, code d'erreur).
6. **Relance garée pour validation** (seulement si une règle « validation » est posée sur ce gabarit ; par défaut elle part seule) : approuvée plus tard, elle part même si un rendez-vous a été pris entre-temps. Seule l'opposition est relue à l'approbation.
7. **Salutation toujours « Bonjour, »** : `relances.ts:270` ne transmet ni civilité ni prénom alors que le gabarit les accepte.
8. **Annonce au collaborateur et rappel de garde non relus au départ** (`relecture-au-depart.ts:899-911`) : un réessai peut partir après une reprise (décrit par les deux `it.fails` du test d'audit).
9. **Ligne inutile** : `relances.ts:241` teste `rappelPersonneAt`, déjà traité comme arrêt l. 221. Sans effet.

## Tests lancés (résultats réels)

- `pnpm vitest run` sur :
  - `relances.spec.ts`, `etat-rappel.spec.ts`, `etat-rappel-regime-appel.spec.ts` ;
  - `entreprise-demande-page-relance.spec.tsx` ;
  - tout `src/app/apporteur/dossier/[id]/[jeton]/demandes`.

  Résultat : **36 fichiers, 588 tests, tous verts**.

- Test d'audit `tests/unit/audit/reprise-aucun-rappel-apporteur.spec.ts` : **9/9 verts**. Garde retirée (règle de l'offre et émetteur de l'offre) : **3 rouges**, puis remise : vert. Code produit inchangé (`git diff` vide).
- Essais jetables (non poussés) sur `passerRelancesDemandesPages` : un envoi le 25/12 ; un envoi pour `attribuee`, `forcee` et `close_autre` ; un envoi après une reprise suivie d'un appel sans réponse (voulu).
- Rendu réel des deux e-mails (J+2, J+7) : textes conformes. Seul le pied légal porte la ville du siège.
- `eslint` et `prettier` sur le test ajouté : propres. `tsc --noEmit` (projet entier) : **0 erreur**.
