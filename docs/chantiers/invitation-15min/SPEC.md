# E-mail d'invitation à créer sa page — envoi 15 minutes après la contresignature

Rédigé le 2026-12-09 (rédacteur : Sonnet). Aucun code dans ce document : des textes, et une spécification pour la session `axion-ia-59` (tâche BullMQ différée, relecture Opus).

Les références `fichier:ligne` portent sur `will383842/axion-ia`, branche `main`, état du 2026-12-09.

---

## 1. Texte exact de l'e-mail d'invitation (15 minutes après la contresignature)

Règles tenues : vouvoiement, aucun point d'exclamation, « Axion-IA.com » toujours en entier, « collaborateur / collaboratrice » côté destinataire, aucune promesse chiffrée.

**Objet**

> Votre page sur Axion-IA.com : on la prépare ensemble ?

**Texte d'aperçu (pré-en-tête)**

> Votre contrat est signé. Voici de quoi créer votre page, à votre rythme.

**Titre**

> Bienvenue : créez votre page

**Corps**

> Bonjour {prénom},
>
> Votre contrat est signé des deux côtés, et nous sommes heureux de vous compter parmi les collaborateurs et collaboratrices d'Axion-IA.com.
>
> Si vous le souhaitez, vous pouvez dès maintenant créer votre page sur le site : votre photo, votre parcours, les secteurs que vous connaissez, et deux boutons pour que les dirigeants écrivent à Axion-IA.com ou réservent un appel. Une page, c'est plus de visibilité auprès des dirigeants, donc plus d'occasions de recevoir des demandes, et de là, plus de commissions. Nous ne promettons aucun résultat, mais une personne que l'on voit et que l'on comprend est plus facile à contacter.
>
> Comptez une vingtaine de minutes. Vous pouvez enregistrer vos réponses et reprendre plus tard. Avant toute mise en ligne, vous voyez votre page telle qu'elle sera publiée, et vous pouvez la corriger. Vous pourrez la retirer à tout moment.

**Bouton** (lien : `<espace>/ma-page`)

> Créer ma page

**Après le bouton**

> Pour voir à quoi ressemble une page : Voir un exemple de page

**Bloc « Optimisez votre photo »**

> **Optimisez votre photo**
>
> Une belle photo fait beaucoup pour une page. Si la vôtre est un peu ancienne ou prise à la hâte, vous pouvez l'améliorer gratuitement avec ChatGPT : envoyez-lui votre photo, puis collez ce texte.
>
> « Améliore cette photo de profil professionnelle : garde mon visage et mes traits STRICTEMENT identiques, ne change ni mes traits ni mon âge ; tenue professionnelle indispensable (veste ou chemise), fond neutre et lumineux, cadrage buste, lumière douce, rendu naturel. »
>
> Vérifiez que le résultat vous ressemble vraiment, puis déposez-le dans votre page. Si vous préférez garder votre photo d'origine, c'est tout aussi bien.

**Fin**

> Cette page est facultative : ne pas la demander n'a aucune conséquence, ni sur votre contrat, ni sur vos commissions. Si vous n'en voulez pas, dites-le en un clic depuis le même écran (« Je ne souhaite pas de page ») : nous ne vous en reparlerons plus.
>
> Au plaisir de vous lire,
> Williams (signature « fondateur-court », comme aujourd'hui)

Notes pour l'intégrateur :

- Le texte d'aujourd'hui est `COPY_PAGE_INVITATION.invitation` (`src/lib/email/templates/apporteur-page-invitation.tsx:29-41`). Le texte ci-dessus le remplace pour le seul rang 0. Les rappels (`rappel1`, `rappel2`, l. 42-63) ne changent pas.
- Le bloc photo est un bloc supplémentaire, propre au rang 0 : il ne figure pas dans les rappels (un seul message le porte).
- Le prénom vient de `salutation` (l. 147) : « Bonjour {prénom}, » sans genre. Les mots « collaborateurs et collaboratrices » portent l'inclusivité sans deviner le genre de la personne.
- Le prompt ChatGPT est à rendre **verbatim**, dans un bloc de citation facile à copier (idéalement une zone sélectionnable en un clic, sinon un paragraphe isolé sans mise en forme intérieure).
- Aucun des mots interdits (« page web », « SEO », « GEO », « indépendant », « apporteur d'affaires ») n'apparaît côté destinataire. Le code appelle encore la personne « apporteur » en interne : cela ne doit pas remonter dans les textes.

---

## 2. E-mail d'accord (page en ligne / accord donné)

Deux gabarits existent dans le code actuel ; ils couvrent les deux moments.

| Moment | Gabarit | Texte actuel |
| --- | --- | --- |
| Accord à renouveler (la personne a répondu, l'accord a changé de version) | `apporteur-page-invitation`, variante `accord_v2` | `src/lib/email/templates/apporteur-page-invitation.tsx:64-75` |
| Page publiée | `apporteur-page-en-ligne` (« #6 ») | `src/lib/email/templates/apporteur-page-en-ligne.tsx:30-58` |

Le texte actuel est déjà dans le bon esprit (sobre, vouvoiement, retrait possible à tout moment, aucun compte à rebours). Je le reprends et le réchauffe d'un cran, sans toucher au fond ni aux phrases d'information sur les demandes (`demandesSansAvenant` / `demandesAvecAvenant`, l. 51-54), qui ont une portée contractuelle et restent **telles quelles**.

### 2a. Page publiée (« Votre page est en ligne »)

**Objet** (inchangé) : `Votre page est en ligne sur axion-ia.com`

**Titre** : Votre page est en ligne

**Corps**

> Bonjour {prénom},
>
> Votre page est en ligne. La voici : {adresse}
>
> *(si des corrections de forme ont été faites avant la mise en ligne)* Avant la mise en ligne, nous avons fait quelques corrections de forme sur votre page, sans en changer le sens. Si quelque chose ne vous convient pas, signalez-le : nous corrigeons.
>
> Une erreur, un mot à changer ? Signaler une correction — depuis votre espace.
>
> Vous pouvez retirer votre page à tout moment, sans motif : Retirer ma page. Elle est alors retirée du site sans délai.
>
> Le lien de votre page et son QR code sont dans votre espace, rubrique « Ma page ». Vous pouvez les utiliser si vous le souhaitez, sur votre carte de visite, dans votre signature d'e-mail ou auprès des dirigeants que vous rencontrez.
>
> *(selon le cas, phrase « demandes reçues » inchangée : `demandesSansAvenant` ou `demandesAvecAvenant`)*
>
> Les moteurs de recherche découvrent une page nouvelle en général en quelques jours ; nous ne pouvons pas garantir quand elle y apparaîtra.
>
> Merci de votre confiance, et bienvenue parmi nous.

**Bouton** : Voir ma page

Différence avec le texte actuel : « sur votre carte de visite, dans votre signature d'e-mail ou auprès des dirigeants que vous rencontrez » (suite de `qr`, l. 50) et « et bienvenue parmi nous » (suite de `merci`, l. 57). Le reste est identique.

### 2b. Accord à renouveler (« Un nouvel accord pour votre page »)

**Objet** (inchangé) : `Votre page sur le site : un nouvel accord, si vous le souhaitez`

**Corps**

> Bonjour {prénom},
>
> Merci pour les réponses de votre page. Avant de la mettre en ligne, nous avons fait évoluer les pages et l'accord qui les accompagne : votre page est présentée dans la rubrique « Collaborateurs », votre photo porte un petit logo Axion-IA.com, et votre page peut être présentée sur les réseaux sociaux d'Axion-IA.com.
>
> Nous ne publions rien sans votre nouvel accord. Vos réponses sont gardées. Quelques questions nouvelles complètent la page ; vous la voyez ensuite telle qu'elle sera publiée, avant de l'envoyer.
>
> Cette page reste facultative. Si vous ne la souhaitez plus, dites-le en un clic depuis le même écran.

**Bouton** : Revoir ma page

Différence avec l'actuel : « Merci pour les réponses de votre page » remplace « Vous nous avez envoyé les réponses de votre page, merci » (même sens, plus direct). Le fond, y compris les trois nouveautés de l'accord, est inchangé.

---

## 3. Spécification du déclencheur — pour `axion-ia-59`

### 3.1 Ce que fait le code aujourd'hui (J+2)

- **Contresignature** : la branche `decision === "contresigner"` de `src/features/apporteurs-reseau/verification.ts:584` écrit `statut = "signe"` et `signeParSocieteAt` (réservation anti-double-clic l. 613-632 ; écriture finale l. 680-692), envoie le contrat signé (l. 800), l'alerte Telegram (l. 803-814), puis la demande d'avis (l. 815-822).
- **Invitation J+2** : aucune invitation n'est posée à la contresignature. C'est le passage quotidien qui la crée : `src/features/apporteurs-reseau/passage-quotidien.ts:462-468` appelle `passerInvitationsAutomatiques` (`src/features/apporteurs-reseau/page-equipe-invitation.ts:196-259`), qui retient les contrats dont `signeParSocieteAt` est entre la date d'allumage et « maintenant moins 48 h » (constante `DELAI_CONTRESIGNATURE_MS`, l. 151 ; filtre l. 207-214).
- **Idempotence actuelle** : (a) une ligne de rang 0 dans `team_page_invitations` (`passerInvitationsAutomatiques` saute qui en a déjà une : l. 220-224, 226-231 ; écriture l. 238-247 via `noterInvitationRang`, l. 156-189) ; (b) `jobId` unique en base (`prisma/schema.prisma:20316`) et clé de job `apporteur-page-invitation-<id>-r<rang>-<AAAAMMJJ>` (`jobIdInvitationPage`, `page-equipe-invitation.ts:100-111`).
- **Rappels** : `passerRappelsInvitation` (`page-equipe-invitation.ts:261-345`) : J+5 puis J+12 comptés depuis `enfileeAt` de la ligne de rang 0 (l. 261-264, 292-302), seulement si l'invitation de rang 0 est `sent` dans `EmailLog` (l. 305-310). Interrupteur `equipe.rappels` (l. 277).
- **Envoi différé** : `envoyerInvitationPage` accepte déjà `delaiMs` (l. 114-144) ; il part jusqu'à `enqueueEmail` avec `delayMs` (`src/features/apporteurs-reseau/envois.ts:481-503` → `src/server/queue/queues.ts:1495`).
- **Interrupteur** : `equipe.invitation_auto` avec date d'allumage (`src/server/equipe/interrupteurs.ts:15`, lu par `invitationAutoActive`, `page-equipe-invitation.ts:147-149`). Éteint au moindre doute ; aucune invitation rétroactive avant la date d'allumage (l. 200-203, 211).

### 3.2 Événement à écouter

**La contresignature actée**, c'est-à-dire la sortie réussie de la branche `contresigner` de `appliquerDecision` dans `verification.ts`, juste après le bloc « demande d'avis » (l. 815-822). Ne **pas** l'attacher à `renvoyerContratSigne` (un renvoi n'est pas une signature ; même règle que `src/server/reviews/a-la-contresignature.ts:1-14`).

Modèle à suivre : `demanderAvisApresContresignature` (`src/server/reviews/a-la-contresignature.ts:25-62`), appelé dans un `try/catch` qui n'échoue jamais (échec doux, `signalerErreurReseau`). Créer un service jumeau, par exemple `programmerInvitationPageApresContresignature(apporteurId, maintenant)`, appelé au même endroit, avec le même contrat d'échec doux : la contresignature n'est jamais gênée.

### 3.3 Délai

- **15 minutes** (`15 * 60 * 1000` ms), passé comme `delaiMs` à `envoyerInvitationPage` (déjà prévu, `page-equipe-invitation.ts:118`, 141).
- Ce délai remplace `DELAI_CONTRESIGNATURE_MS` (48 h) pour le rang 0. Le plus simple : le nouveau service enfile l'invitation ; l'étape quotidienne `passerInvitationsAutomatiques` reste en filet (rattrapage si l'enfilage a échoué) mais sans délai de 48 h, pour ne pas laisser un contrat signé hier sans invitation. À arbitrer par la relecture : soit réduire le filtre à `signeParSocieteAt <= maintenant - 15 min`, soit garder le filet à 48 h comme dernier recours.
- Le `delaiMs` existant sert aujourd'hui à étaler les envois en rafale (6 min × rang, l. 153, 232-235). Pour le déclencheur à l'unité, utiliser 15 min nets ; en cas de contresignatures simultanées, ajouter l'étalement existant (6 min par rang) n'est pas nécessaire : le débit commun reste couvert par la file.

### 3.4 Idempotence : une seule invitation

Trois verrous, à garder tous les trois :

1. **Ligne de rang 0 à l'enfilage.** Écrire la ligne `team_page_invitations` (rang 0, `source: "auto"`, `parId: "systeme"`) au moment d'enfiler, comme le fait l'étape quotidienne (l. 238-247), pas au départ. C'est ce qui empêche l'étape quotidienne (l. 220-224) de renvoyer une seconde invitation.
2. **`jobId` stable.** Le `jobId` actuel contient le jour (`jobIdInvitationPage`, l. 100-111). Un déclencheur à 23 h 55 suivi de l'étape quotidienne le lendemain produirait deux `jobId` différents. Pour le rang 0, utiliser un `jobId` **sans date** (par exemple `apporteur-page-invitation-<id>-r0-contresignature`), de sorte que la clé unique (`schema.prisma:20316`) et la clé de job BullMQ rejettent le doublon.
3. **Une seule contresignature** : la réservation (`contresignatureReserveeJusqua`, `verification.ts:613-632`) garantit déjà un seul passage dans la branche. Ne pas déclencher depuis `renvoyerContratSigne`.

`noterInvitationRang` ignore déjà l'erreur d'unicité `P2002` (l. 181-187) : un second appel est donc sans effet.

### 3.5 Annulation (page déjà créée ou refus)

Les règles d'éligibilité existent déjà et doivent s'appliquer **deux fois** : à l'enfilage et **au départ du message** (15 minutes plus tard) :

- `eligibiliteInvitationPage` (`page-equipe-invitation.ts:64-71`) : exclut un contrat non signé, résilié ou effacé, un retrait (`retraitDe`), un préavis (`lireResiliationEnCours`), un **refus** (`refusActif`, `src/features/apporteurs-reseau/page-equipe-refus.ts:11`), une **page déjà demandée** (fiche `TeamMember` liée non retirée, l. 67-68) et un **brouillon** commencé (`TeamPageBrouillon`, l. 50-61, 69 ; créé par `page-equipe-brouillon.ts:195`).
- Le filet de départ actuel du worker ne relit **que** l'opposition, les rebonds et le désabonnement (`src/server/queue/workers/email-worker.ts:105-130`, `motifDeRetenueAuDepart`). Il ne relit pas l'éligibilité de page. Dans une fenêtre de 15 minutes le risque est faible, mais la consigne est « annulation si la personne a déjà créé sa page ou refusé » : il faut donc l'un des deux moyens suivants, au choix de la relecture :
  - **(recommandé) Relecture au départ** : pour le gabarit `apporteur-page-invitation` avec `variante: "invitation"` et `rappel: 0`, rappeler `eligibiliteInvitationPage(apporteurId)` dans `motifDeRetenueAuDepart` ; si inéligible, retenir sans compter d'essai et journaliser le motif (`MotifSansInvitation`, `page-equipe-invitation-motifs`). Même motif de filet que celui déjà prévu pour les relances J+2 / J+7 (commentaire de `email-worker.ts:109-117`).
  - **Retrait du job différé** : aux endroits où naissent un brouillon (`page-equipe-brouillon.ts:195`), une demande de page, ou un refus (`enregistrerRefus`, `page-equipe-refus.ts:25`), retirer le job BullMQ par son `jobId` s'il est encore différé. Plus fragile : il ne couvre pas un job déjà actif, ni un second worker.
- Dans tous les cas, **garder la ligne de rang 0** même si l'envoi est annulé : le comportement actuel écrit la ligne « même pour une opposition » (commentaire `page-equipe-invitation.ts:194`). Conséquence à acter : une personne dont l'invitation a été annulée parce qu'elle avait déjà commencé sa page ne reçoit pas de rappel (les rappels exigent un rang 0 `sent` dans `EmailLog`, l. 305-310), ce qui est le comportement voulu.
- Si l'enfilage lui-même est refusé (`eligibiliteInvitationPage` rend un motif), **n'écrire aucune ligne** (comportement actuel : « une exclusion n'écrit rien », l. 195-196) : l'étape quotidienne peut ré-essayer plus tard.

### 3.6 Rappels J+5 et J+12 : inchangés

Aucune modification de `passerRappelsInvitation`. Ils se comptent depuis `enfileeAt` du rang 0 (l. 296). Comme `enfileeAt` sera l'instant de la contresignature (et non « contresignature + 48 h » comme aujourd'hui), les rappels partiront à J+5 et J+12 **de la contresignature** : deux jours plus tôt qu'avant. Si Will veut conserver exactement J+5 et J+12 depuis l'**envoi**, renseigner `enfileeAt = maintenant + 15 min` ; la différence est d'un quart d'heure, sans conséquence. Aucun autre fichier à changer pour les rappels.

### 3.7 Fichiers à modifier

| Fichier | Changement |
| --- | --- |
| `src/features/apporteurs-reseau/verification.ts` (l. 815-822) | Appel du nouveau service, dans un `try/catch` comme la demande d'avis. |
| `src/features/apporteurs-reseau/page-equipe-invitation.ts` | Nouveau service d'enfilage différé (15 min) ; `jobId` sans date pour le rang 0 (`jobIdInvitationPage`, l. 100-111) ; constante du délai à côté de `DELAI_CONTRESIGNATURE_MS` (l. 151) ; filet quotidien `passerInvitationsAutomatiques` (l. 196-259) : réduire ou supprimer le délai de 48 h. |
| `src/features/apporteurs-reseau/passage-quotidien.ts` (l. 462-468 et commentaire de l'étape) | Mettre le libellé à jour (« 15 minutes après la contresignature », plus « 2 jours »). |
| `src/server/queue/workers/email-worker.ts` (l. 105-130) | Relecture de l'éligibilité au départ pour `apporteur-page-invitation` rang 0 (option recommandée en 3.5). |
| `src/lib/email/templates/apporteur-page-invitation.tsx` (l. 29-41) | Nouveau texte du rang 0 et bloc « Optimisez votre photo » (section 1). Test : `src/lib/email/templates/__tests__/apporteur-page-invitation.spec.tsx`. |
| `src/lib/email/templates/apporteur-page-en-ligne.tsx` (l. 50, 57) | Ajouts de la section 2a. |
| Tests : `src/features/apporteurs-reseau/__tests__/invitations-automatiques.spec.ts`, `page-equipe-invitation.spec.ts`, `rappels-invitation-page.spec.ts`, `contresigner-sans-invitation-equipe.spec.ts` | À mettre à jour : délai, `jobId`, annulation, un seul envoi. |
| Phrase du contrat signé | `verification.ts:493` pose `pageEquipeProposee: true` (phrase vers l'espace) seulement si l'invitation automatique est **éteinte** (`!(await invitationAutoActive())`) ; texte dans `src/lib/email/templates/apporteur-demarrage.tsx:227, 692`. À vérifier : si l'invitation arrive 15 minutes après, cette phrase reste cohérente (l'invitation automatique allumée ne l'affiche déjà pas). Aucun changement attendu. |

### 3.8 Contrainte de déploiement (app / worker)

À respecter selon la règle symétrique de `AGENTS.md` (« D8b ») : l'app et le worker n'atterrissent pas en même temps, dans un sens ou dans l'autre, pendant jusqu'à une heure.

- Aucune forme de job nouvelle : le gabarit, la variante et la charge `{ prenom, variante, rappel, lienExemple }` restent ceux d'aujourd'hui. Le nouveau texte vit dans le gabarit (côté worker) : un ancien worker enverrait l'ancien texte, sans casse.
- Aucune nouvelle colonne ni énumération : `team_page_invitations` existe déjà.
- La relecture d'éligibilité au départ (3.5) est une modification du worker seul : un worker ancien ne la fait pas et envoie quand même (risque limité à la fenêtre de 15 min). Pas de dépendance à ordonner.
- Le délai de 15 minutes est une nouvelle **valeur** de `delayMs` ; l'ancien worker la lit déjà (c'est une option BullMQ standard, `queues.ts:1495`).

### 3.9 Points à trancher à la relecture (Opus)

1. Garder ou non le filet quotidien à 48 h si l'enfilage à la contresignature échoue (recommandé : oui, ramené à un simple rattrapage).
2. Relecture au départ ou retrait du job différé pour l'annulation (recommandé : relecture au départ).
3. Date d'allumage `equipe.invitation_auto` : le nouveau déclencheur doit lire **le même interrupteur**, avec la même règle « aucune invitation rétroactive » (contrat contresigné avant la date d'allumage : rien).
