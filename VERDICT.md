# Verdict : croisement des données personnelles (demandes venues d'une page de collaborateur)

- Tête relue : `origin/main` `5980728211d66dbc893838953eb4d6ccd198e75e` (20/12/2026), qui contient #4213 et #4233.
- PR ouvertes lues pour information : #4230 (`3c4df81d3`), #4231 (`257470347`), #4235 (`4968989e7`).
- Lecture seule : aucun code modifié, aucun test lancé (relecture de code uniquement).
- Suivi : formulaire de la page, enregistrement, e-mails (collaborateur, entreprise, copie interne), journaux, Sentry, Telegram, file d'e-mails, espace du collaborateur (demandes, carte d'appel, export), console, purges, reprise et résiliation, cloisonnement entre collaborateurs.
- Chantiers en cours non recomptés : retrait des liens directs vers Axion-IA.com des pages de collaborateurs ; coordonnées retirées des e-mails et masquées à la reprise.

## Verdict : BON AVEC RÉSERVES (un point bloquant, déjà connu et toujours ouvert)

Ce qui tient sur `origin/main` :

- **E-mails au collaborateur** : aucun ne porte le nom du contact, son e-mail, son téléphone, son message ni sa ville. Seul le nom de l'entreprise y figure (`informer.ts:225-228`, gabarits `demande-appel-*` et `garde-*`). Le gabarit `apporteur-demande-via-page` n'est pas conservé en clair dans la copie d'envoi.
- **Masque dans l'espace** : posé côté serveur, dans `lecture.ts`, `acces-collaborateur.ts` et `construire-appel.ts`. Tout régime est masqué dès la reprise ou la fin de la demande (`masque-coordonnees.ts:30`). Un régime inconnu est toujours masqué. Les coordonnées ne sont que masquées, jamais effacées.
- **Cloisonnement** : toutes les lectures et actions de l'espace filtrent sur l'apporteur tiré du lien vérifié, jamais sur un champ envoyé par le navigateur. Aucun collaborateur ne peut voir ni toucher la demande d'un autre.
- **Résiliation** : le lien est révoqué et l'espace se ferme à la prise d'effet.
- **Copie à Axion-IA.com** : partie dans tous les cas, quel que soit le motif.
- **Journaux du circuit** : ils n'écrivent que des codes ou des motifs.
- **Telegram** : salons internes uniquement, jamais vers un collaborateur.
- **E-mails à l'entreprise** : aucun ne dit que l'on vérifie le collaborateur.

## Constats

### Bloque l'allumage

1. **L'export des données d'une entreprise (droit d'accès) omet toutes ses demandes du régime d'appel.**
   - Où : `src/server/equipe/demandes/export-client.ts:107`. Le filtre porte `regime: "appel"`, alors que la valeur écrite est `"appel_v4"`.
   - Déjà relevé par le croisement « parcours ». Il n'est corrigé ni sur `main` ni dans #4230, #4231 ou #4235.
   - Scénario : une entreprise a écrit par la page d'un collaborateur sous le régime d'appel, puis demande ses données. La réponse ne contient ni la demande ni le journal d'appel qui la concerne. La réponse est incomplète.
   - Correctif : utiliser la constante du régime (`REGIME_APPEL`), puis ajouter un test avec la valeur réellement écrite.

### Plus tard

2. **Une partie de la copie interne reste en clair et hors de portée d'un effacement.**
   - Où : `src/server/email/copie-envoi.ts:80-95` et `src/lib/email/gabarits-copie-sans-coordonnees.ts:9-11`. Données portées : `src/server/equipe/demandes/copie-interne.ts:110-121`.
   - Le gabarit `alerte-demande-client` contient le nom, l'e-mail, le téléphone, la ville et le message.
   - Le contenu rendu de cette copie est conservé dans la copie d'envoi. Le rapprochement d'un effacement se fait par l'adresse du destinataire (`src/lib/rgpd-erase.ts:725`), ici la boîte interne. La personne concernée ne peut donc jamais atteindre ce contenu, ce qui est exactement le cas prévu pour `apporteur-demande-via-page`.
   - Ce point est cohérent avec la règle « aucune purge ». En revanche, l'export d'accès ne le couvre pas, et l'écart avec le gabarit du collaborateur n'est pas tranché.
   - Correctif, au choix de Will :
     - ajouter `alerte-demande-client` à l'ensemble des gabarits « sans coordonnées » (l'objet est gardé, le contenu reste dans la demande, chiffré) ;
     - ou documenter que la copie interne est conservée, et la citer dans l'export d'accès.

3. **Une adresse e-mail est écrite en clair dans le journal et dans une alerte système.**
   - Où : `src/server/email/alerte-retenue-depart.ts:19` et `:37-40`.
   - Scénario : l'adresse d'une entreprise a déjà rebondi définitivement. L'accusé de réception est retenu, et l'adresse apparaît en clair dans le journal du worker et dans le texte de l'alerte.
   - La règle du dépôt est de masquer les adresses dans les journaux (`suppression.ts:75-78`).
   - Même famille de défaut, sur un chemin plus rare : `src/server/queue/queues.ts:1175-1181` et `:1484-1486` (gabarit mis en validation, base indisponible).
   - Correctif : masquer l'adresse dans le journal et dans le texte de l'alerte ; l'empreinte suffit au rapprochement.

4. **L'erreur brute de l'enregistrement d'une demande part à Sentry.**
   - Où : `src/features/unified-contact/traiter.ts:662`.
   - Une erreur de validation de la base peut reprendre les valeurs écrites : message, ville, nom de l'entreprise. Le filtre de Sentry ne masque que des motifs (adresse, téléphone, IP, jeton), pas un texte libre.
   - Le journal juste au-dessus (`:659-661`) est propre.
   - Correctif : n'envoyer à Sentry que le code et le nom de l'erreur, comme le fait `copie-interne.ts`.

5. **Après une reprise, le nom de l'entreprise reste visible à l'écran, mais pas dans l'export.**
   - Où : `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:445-447` (`nomMasque` ignore la reprise et la fin, volontairement depuis #4233) et `src/server/equipe/demandes/acces-collaborateur.ts:143-150` (masqué).
   - Rien ne fuit, mais deux règles coexistent. Pour une entreprise individuelle, la dénomination peut être le nom d'une personne.
   - Correctif : décider si le nom de l'entreprise fait partie des « coordonnées retirées à la reprise », puis aligner l'écran et l'export sur une seule fonction.

6. **Une attribution au même collaborateur efface la reprise et démasque de nouveau les coordonnées.**
   - Où : `src/features/apporteurs-reseau/attribution-appel.ts:488-498`.
   - Le geste vient de la console, il est donc volontaire. Mais le démasquage n'est tracé que dans l'attribution, et l'écran de la console ne l'annonce pas.
   - Correctif : afficher dans la confirmation que les coordonnées redeviennent visibles pour ce collaborateur, et le tester.

7. **À l'acceptation d'une offre, les coordonnées du contact sont recopiées hors du masque.**
   - Où : `src/server/equipe/demandes/garde-clic.ts:268-288` (copie chiffrée dans la présentation du collaborateur).
   - Aujourd'hui, l'espace n'en lit que la dénomination (`declaration-entreprise.ts:92-104`) : aucune fuite.
   - Une reprise ultérieure ne touche pas cette copie. Un futur écran qui la lirait contournerait le masque.
   - Correctif : un test de garde qui interdit à l'espace de lire ces champs, ou un passage obligé par `coordonneesMasquees`.

8. **Une acceptation d'offre reste possible en mode « agir comme lui » par deux chemins.**
   - Où : `src/app/apporteur/dossier/[id]/[jeton]/demandes/actions.ts:75-83` et `:179-198`. Le chemin dédié (`garde-actions.ts:91-96`) refuse ce geste dans ce mode.
   - Le geste reste limité aux demandes du collaborateur concerné : ce n'est pas un défaut de cloisonnement.
   - Correctif : même refus dans les deux actions, ou retrait de l'action exportée qu'aucun écran n'utilise.

9. **« J'ai parlé au client » s'écrit encore après une reprise** (ancien régime).
   - Où : `actions.ts:86-95`. Il manque `repriseAt: null`.
   - Déjà relevé par le croisement « parcours ». Il n'est corrigé dans aucune PR ouverte.
   - Les coordonnées restent masquées ; seul un fait tardif est écrit.
   - Correctif : ajouter la condition.

10. **Purges automatiques de données de personnes.**
    - **Apporteurs** : `src/features/apporteurs-reseau/purge-rgpd.ts:129-189`. Éteinte par défaut sur `main` (variable non posée). #4235 la neutralise entièrement : `modePurgeRgpd` rend toujours « rien » et le code d'écriture est retiré. À fusionner, sans quoi poser la variable suffit à purger.
    - **Candidatures** : `src/server/queue/workers/retention-purge-worker.ts:317`. Chaque jour, sans interrupteur, une candidature est supprimée avec ses fichiers 24 mois après le dernier échange. C'est une exception décidée le 11/10/2026, antérieure à la règle du 20/12 « aucune purge de données de personnes ».
    - Correctif : faire confirmer l'exception par Will. Sinon, passer la suppression en masquage, ou la mettre derrière un interrupteur éteint.

11. **Le type de demande choisi dans le formulaire de la page décide du salon Telegram.**
    - Où : `src/features/unified-contact/schema-equipe.ts:18` (toute valeur de l'énumération acceptée).
    - Le détail complet peut alors arriver dans un autre salon interne que « Clients ». Cela reste interne.
    - Correctif : restreindre les types acceptés par le formulaire de la page.

12. **Synchronisation CRM non suivie dans ce croisement.**
    - Où : `traiter.ts:470-502`. Elle est éteinte tant que `CRM_SYNC_ENABLED` n'est pas posé.
    - Avant tout allumage, vérifier ce qu'elle envoie (nom, e-mail, téléphone, ville) et si la source « page de collaborateur » y est neutre.

## PR ouvertes

- **#4230** : le repli vers Axion-IA.com ne rattache rien à un collaborateur parti. `resoudreMembreDepuisSource` échoue fermé, et la source est neutre. Rien de nouveau côté données. Le point 1 n'y est pas corrigé.
- **#4231** : textes et composants des pages ; aucune donnée personnelle nouvelle en circulation.
- **#4235** : neutralise la purge des apporteurs (point 10) et retire l'affectation forcée vers un tiers. Aucune suppression ajoutée dans `src/`.

## Tests lancés

Aucun : relecture de code seule, sur `origin/main` et les têtes des trois PR, par `git show` et lecture des fichiers. Chaque constat cite la ligne lue.
