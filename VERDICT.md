# Verdict : croisement du parcours complet d'une demande

- Tête relue : `origin/main` `6b6fe0bbc89fc1a5b2da18204c019652b20d2c58` (20/12/2026). PR ouvertes lues pour information : #4213, #4216, #4220, #4223.
- Lecture seule : aucun code modifié.
- Parcours suivi : page du collaborateur, formulaire, enregistrement, accusé à l'entreprise, annonce au collaborateur, copie à Axion-IA.com, régimes (sans régime, garde, appel v4), offre, option, appel, rappel, reprise, relances de l'entreprise, console (demandes, à relancer, fiche), espace apporteur, commission.

## Verdict : À CORRIGER

Six points bloquent l'allumage de la réception ou des relances (1 à 6). Un septième (7) est déjà corrigé par #4213, qui doit donc être fusionnée avant. Les deux chantiers en cours (liens directs, coordonnées) ne sont pas recomptés comme nouveaux. Les points 8 et 9 en relèvent, mais ils bloquent l'allumage tant que ces chantiers ne sont pas fusionnés.

## Constats

### Bloquent l'allumage

1. **Les textes présentent Axion-IA.com comme l'interlocuteur, pas le collaborateur.**
   - Où :
     - `src/components/forms/FormulaireEcrireA.tsx:309` (« Envoyer à Axion-IA.com ») ;
     - `src/app/[locale]/equipe/[slug]/contact/page.tsx:127` et `:213-216` ;
     - `src/lib/equipe/promesse-reponse.ts:49-77` ;
     - `src/lib/equipe/ecrire-a.ts:38` ;
     - `src/components/forms/EcranEnvoyeEcrireA.tsx:41-44` ;
     - accusé `src/lib/email/templates/contact-confirmed.tsx:120-121`, `:132` (« Répondez à cet e-mail ») et `:147` (bouton vers la page Contact) ;
     - messages d'erreur `src/features/unified-contact/traiter.ts:667` et `actions-equipe.ts:16`.
   - Scénario : l'entreprise lit qu'elle écrit à Axion-IA.com, et l'accusé l'invite à répondre à Axion-IA.com. Or la décision veut qu'elle ne contacte que le collaborateur, Axion-IA.com recevant une copie.
   - Ce point porte sur les textes, pas sur les liens : il est distinct du chantier « liens directs ».
   - Correctif : réécrire ces textes au nom du collaborateur. Mentionner sobrement la copie à Axion-IA.com. L'accusé ne propose plus d'écrire à Axion-IA.com.

2. **Un délai de rapport est affiché sur chaque page de collaborateur.**
   - Où : `src/components/equipe/ServicesEtDirection.tsx:23` (« Rapport chiffré sous N jours ouvrés »), rendu par `ProfilCollaborateur.tsx:210`. Même texte dans `src/content/equipe/williams.ts:255`.
   - Correctif : retirer le délai (« Ensuite : rapport chiffré ») et la constante si elle n'a plus d'usage.

3. **« Ne plus relancer » (console) n'arrête pas les relances par e-mail.**
   - Où : `src/server/equipe/demandes/relances.ts:147-160` (filtre) et `:218-225` (arrêts). `campagneExclueAt` n'y est jamais lu.
   - Pourtant `gestes-equipe.ts:647-655` le pose et annonce « Cette demande ne sera plus relancée ».
   - Même trou quand une opposition notée au journal d'appel n'a pu être enregistrée que par ce champ (`appel-equipe.ts:484-492`).
   - Scénario : l'équipe coupe les relances. Les relances J+2 et J+7 partent quand même.
   - Correctif : ajouter `campagneExclueAt: null` au filtre, ou un motif d'arrêt dédié. Ajouter un test.

4. **Une demande attribuée ou close dans le régime appel reste relancée.**
   - Où : `relances.ts:218-225`. Aucun arrêt pour `appelEtat` ∈ {`attribuee`, `forcee`, `close_autre`}, ni pour une présentation liée.
   - Scénario : l'équipe n'a pas joint le client, puis confie la demande à un collaborateur. L'entreprise reçoit quand même la relance « Souhaitez-vous que nous clôturions votre demande ? ».
   - #4213 et #4223 ne corrigent que l'affichage.
   - Correctif : un motif d'arrêt « attribuée », tiré de la même règle que `motifDeFin` (`etat-rappel.ts`).

5. **L'export des données d'une personne (droit d'accès) omet toutes les demandes du régime appel.**
   - Où : `src/server/equipe/demandes/export-client.ts:107` filtre `regime: "appel"`, alors que la valeur écrite est `"appel_v4"` (`emetteurs-appel.ts:31`).
   - Correctif : utiliser la constante du régime, et tester avec la valeur réellement écrite.

6. **Le rattrapage des e-mails envoie une offre pour une demande en doublon que personne ne peut prendre.**
   - Où :
     - `rattrapage-emails-appel.ts:112-119` : le filtre de l'offre n'exige pas `promesseClientAt` ;
     - `emetteurs-appel.ts:149-152` : `emettreOffre` ne le contrôle pas ;
     - `motif-retenue-appel.ts:54-63` : `reglesOffre` non plus.
   - Scénario : la même entreprise écrit deux fois. La seconde demande reçoit une heure limite sans promesse client (`garde.ts:641`), et `informer.ts:117` n'envoie rien. Dix minutes plus tard, le rattrapage voit l'e-mail « absent » et envoie une seconde offre au collaborateur. « Je prends » lui répond alors « non prenable ».
   - Correctif : exiger `promesseClientAt` non vide aux trois endroits. Ajouter un test du doublon.

7. **Déjà corrigé par #4213 : sur `main`, une offre peut naître sans que son e-mail parte.**
   - Où : `src/server/email/relecture-au-depart.ts:741-770, 849-855`.
   - Deux causes :
     - l'interrupteur relu au départ n'est pas celui qui fait naître l'offre ;
     - un collaborateur en préavis reçoit des offres dont les e-mails sont retenus.
   - Correctif : fusionner #4213 avant l'allumage.

### Chantiers en cours : trous à couvrir avant l'allumage

8. **Hors régime, les coordonnées de l'entreprise partent par e-mail au collaborateur** (chantier en cours).
   - Où : `src/server/equipe/demandes/informer.ts:226-236` (nom, e-mail, téléphone, message) et `src/lib/email/templates/apporteur-demande-via-page.tsx:199-237`.
   - Le régime appel ne naît que si `equipe.informer_collaborateur` est allumé (`decision.ts:55`). Allumer l'appel ouvre donc aussi ce parcours à tous les collaborateurs hors régime : pas d'avenant, ou interrupteur `equipe.appel_reception` éteint.
   - La lecture du régime aggrave ce point : `garde.ts:214-226` rend `null` sur toute erreur. Le `.catch(() => true)` de `enregistrer.ts:236` n'est donc jamais atteint, et le commentaire « échec fermé » (`enregistrer.ts:228-230`) ne se vérifie pas. Une panne de lecture fait passer un signataire de l'avenant dans ce parcours, avec ses coordonnées.
   - Correctif :
     - ne mettre ces quatre champs dans la charge sous aucun régime ;
     - `regimeDemande` doit distinguer « illisible » de « sans régime » ; sur « illisible », aucune transmission, Axion-IA.com reprend la demande ;
     - ajouter un test sur la charge.

9. **Les coordonnées ne sont pas masquées à la reprise pour les demandes sans régime** (chantier en cours).
   - Où : `src/lib/equipe/masque-coordonnees.ts:30-31`. Sans régime, la réponse est toujours « non masqué », même avec `repriseAt` posé ou après une attribution forcée à un autre collaborateur.
   - Cela touche l'espace (`lecture.ts`) et l'export (`acces-collaborateur.ts`).
   - Correctif : `repriseAt` posé ⇒ masqué, quel que soit le régime.

### Plus tard

10. **La copie à Axion-IA.com est incomplète.**
    - Où : `copie-interne.ts:110-121`, ainsi que la notification interne (`traiter.ts:542-587`).
    - Il y manque : le souhait de rappel, la date de rappel promise à l'entreprise (`traiter.ts:460-464`), le SIRET et le motif de transmission.
    - Scénario : si l'enregistrement échoue (`traiter.ts:423`), l'entreprise a reçu une date de rappel, et Axion-IA.com n'a aucune ligne dans la file de rappel.
    - Correctif : compléter la copie. À faire avant l'allumage si l'on tient la règle « tout en double ».

11. **Une offre que son titulaire ne peut plus traiter attend l'heure limite avant d'être reprise.**
    - Où : `informer.ts:125-128` et le geste de prise (`appel-gestes.ts`). Il n'existe pas d'équivalent de l'étape 2 de `reprise.ts:94-119` pour l'appel.
    - Scénario : l'e-mail d'offre rebondit, ou le collaborateur est retiré le matin. L'entreprise attend jusqu'au soir.
    - Correctif : dans `passerEcheancesAppel`, reprendre aussitôt une offre non prise dont l'e-mail n'est pas remis ou dont le titulaire n'est plus habilité.

12. **Un contact noté par un collaborateur qui n'est plus habilité passe sans contrôle quand la demande n'a pas de SIRET.**
    - Où : `appel-gestes.ts:653-669`.
    - Scénario : la demande sort de l'échéance et ne revient jamais à Axion-IA.com.
    - Correctif : contrôler l'habilitation dans tous les cas. Sans habilitation, la demande passe « à contrôler ».

13. **La saisie d'un appel par l'équipe ne suit pas le cadre des transactions sensibles.**
    - Où : `appel-equipe.ts:442-453` et `:563-576`. Transaction par défaut, `maintenant` lu avant, verrou partiel, aucun contrôle du régime.
    - Scénario : l'équipe note « joint » alors qu'une option du collaborateur est ouverte. L'entreprise a alors deux interlocuteurs.
    - Correctif : reprendre le cadre de `gestes-equipe.ts`. Refuser la saisie tant qu'une offre ou une option est ouverte, ou exiger d'abord la reprise.

14. **« J'ai parlé au client » (ancien régime) est accepté après la reprise.**
    - Où : `src/app/apporteur/dossier/[id]/[jeton]/demandes/actions.ts:86-94`. Il manque `repriseAt: null`, contrairement à l'action voisine (`:140-141`).
    - Correctif : ajouter la condition.

15. **Course entre la lecture et l'envoi d'une relance.**
    - Où : `relances.ts:258-296`. Au départ, le worker relit l'opposition mais pas l'état de la demande (clôture, visio, rappel, exclusion). Le marqueur `relance1At` / `relance2At` est posé sans condition.
    - Correctif : relire l'état de la demande au départ, et poser le marqueur sous condition.

16. **La console et la file d'appels ne disent pas la même chose.**
    - La pastille « non rappelée » (`console.ts:856-866`, `:440`) compte aussi les demandes closes, attribuées ou en option chez le collaborateur.
    - La colonne « Rappel » affiche « à faire » pour une demande déjà rappelée (`console.ts:192`).
    - `etat-rappel.ts:101` ignore le motif d'arrêt `retenu` et affiche une relance prévue.
    - `file-rappel.ts:140-151` annonce une relance même interrupteur éteint.
    - `resume-du-jour.ts:214-228` nomme des demandes que son total exclut.
    - Correctif : une seule règle (`etatRappel`) pour la pastille, la colonne, la file et le résumé.

17. **« À relancer » peut lister une demande déjà attribuée par la console.**
    - Où : `a-relancer.ts:186-196`. Le point est latent tant que l'interrupteur de date est vide.
    - Correctif : exclure les présentations liées et les états attribuée, forcée, close ou contact.

18. **Le report de la relance après l'échéance ne s'applique pas.**
    - Où : `relances.ts:95-110`. Avec `appelEtat = echue`, aucune heure de fin n'est trouvée.
    - Correctif : prendre `repriseAt` comme heure de fin.

19. **Le collaborateur est informé d'une demande que la vérification anti-robot n'a pas validée.**
    - Où : `traiter.ts:231-232` et `:400-422` (le résultat n'est pas transmis à l'enregistrement). Il n'y a pas non plus de plafond par page.
    - Correctif : copie à Axion-IA.com seulement dans ce cas, et un plafond journalier par page.

20. **Aucun anti-doublon hors régime.**
    - Où : `traiter.ts:328` et `enregistrer.ts:247`.
    - Scénario : un renvoi après une réponse perdue produit deux demandes et deux annonces.
    - Correctif : une clé d'idempotence côté formulaire, ou un rapprochement court par page et par adresse.

21. **Le contrôle « même entreprise » ne compare que le SIREN.**
    - Où : `enregistrer.ts:81-100`. `recoupement-apporteur.ts` existe mais n'est pas appelé.
    - Correctif : recouper aussi l'e-mail et le téléphone avant d'informer.

22. **L'accusé à l'entreprise et l'écran de réussite peuvent se contredire.**
    - Où :
      - `traiter.ts:455` fixe `avecCoordonnees: false` en dur, donc la branche de `reussite-client.ts:29-30` est morte ;
      - `traiter.ts:457` et `:614-615` disent « <Prénom> est informé(e) de votre souhait » même quand le collaborateur reçoit la variante sans rappel.
    - Correctif : faire remonter ce qui a réellement été transmis.

23. **La promesse affichée sur la page ne vérifie pas que le dossier du collaborateur est actif.**
    - Où : `promesse.ts:15-35` et `actions-equipe.ts:46-63`.
    - Scénario : une page encore publiée d'un dossier inactif promet un recontact qui n'arrivera pas.
    - Correctif : lire `collaborateurSollicitable`.

24. **Rattachement par la page Contact générique** (`traiter.ts:382-398`, `copie-interne.ts:50-66`).
    - Le rattachement à un collaborateur vient d'un paramètre déclaré, que le serveur ne vérifie pas.
    - Correctif : marquer ce rattachement « déclaré, non vérifié » et ne jamais s'en servir pour une attribution.

25. **Régime garde (inactif : aucun écrivain de `garde_v3`).**
    - Le clic « Je prends » (`garde-clic.ts:118, 140, 221, 296`) et la caducité (`garde.ts:970-1010`) ne suivent pas le cadre des transactions sensibles.
    - Correctif : aligner sur `appel-gestes` et `echeance-appel` avant tout écrivain.

26. **À arbitrer.**
    - Deux textes parlent d'effacer des données : `contact-confirmed.tsx:175` et `apporteur-demande-via-page.tsx:140`. Ils sont à confronter à la règle « aucune purge de données de personnes ».
    - Il faut aussi préciser ce que « reprise » arrête pour les relances. Pour les demandes sans régime, la relance suit volontairement l'appel d'Axion-IA.com, qui vient après la reprise.

## Vérifié correct

- **Rattachement depuis la page du collaborateur.** Il est décidé par le serveur. La page doit être publiée et l'interrupteur de contact allumé.
- **Décision d'informer** (`decision.ts`). Elle se ferme sur l'interrupteur, la page provisoire, le dossier inactif, le même SIREN, la pause, l'opposition et l'absence de SIRET.
- **Régime appel : cadre des transactions sensibles.** `appel-gestes`, `echeance-appel`, `rattrapage-emails-appel.decider`, `gestes-equipe` et `examen-appel` le respectent : Serializable avec relance, verrou d'abord, lectures par `tx`, e-mails après.
- **Journal d'appel.** Tous les textes passent par `preparerParoleAppel`.
- **Rien de nouveau après une reprise.** La relecture au départ retient les e-mails après une reprise et ceux d'un collaborateur retiré.
- **Doubles envois.** Ils sont évités par des clés stables.
- **Commission.**
  - Le même SIREN est bloqué à tous les points d'entrée vus.
  - L'attribution forcée en console ne crée pas de commission.
  - Il n'y a aucun contrat sans SIREN : la signature est refusée.
- **Mentions.**
  - « Axion-IA.com » est écrit en entier dans les textes du parcours.
  - « Grenoble » n'apparaît que dans les mentions légales.
  - Aucune phrase ne dit à l'entreprise qu'on vérifie l'apporteur.
  - « Aucun gain garanti » n'apparaît nulle part.
- **Statistiques par apporteur.** Il n'y en a aucune. Aucune suppression de données n'a été trouvée dans le parcours.

## Tests lancés

Aucun : relecture statique seulement. Les constats 1, 2, 3, 5, 6 et 8 ont été vérifiés deux fois, en relisant les lignes citées.
