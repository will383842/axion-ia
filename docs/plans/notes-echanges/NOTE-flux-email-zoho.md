# Note d'expert : chaîne e-mail et Zoho pour les échanges avec les personnes qui écrivent par le site

Lecture seule de `main` au 2026-12-11 (`bd41aa96a`). Aucune ligne de code, aucune migration. Preuves au format `fichier:ligne`.
Ce qui n'a pas pu être vérifié (production, Coolify, API Zoho en vrai) est marqué **[à vérifier]**.

## 1. Ce qui existe déjà (à réutiliser, pas à refaire)

**Envoi.** La console répond déjà à une demande du site : `src/features/admin-submissions/reply-actions.ts:130-144` crée une `SubmissionReply` (adresse chiffrée, objet, HTML et texte) puis enfile le gabarit `submission-reply` (`:164`). Le worker l'envoie sous verrou Redis (#2057) : `src/server/queue/workers/email-worker.ts:1169-1224`.

- Expéditeur et « Répondre à » ont une seule source, `src/lib/email/enveloppe.ts:12` (`ADRESSE_CONTACT = contact@axion-ia.com`) et `:49-52`. Reply-To vaut toujours `contact@` (`src/lib/email/client.ts:264`) : **les réponses reviennent donc bien dans la boîte Zoho relevée**. C'est la condition de tout le reste ; ne pas la changer.
- Transport : SMTP ZeptoMail (`client.ts:5`). `sendEmail` n'accepte aucun en-tête libre : seul `List-Unsubscribe` est posé (`client.ts:239-248`). **Aucun `In-Reply-To` ni `References` ne part aujourd'hui.**
- `SubmissionReply.providerMessageId` garde `info.messageId` rendu par nodemailer (`prisma/schema.prisma:638-639`).

**Réception.** Un seul client Zoho, en lecture seule : `src/server/zoho-mail/client.ts`. OAuth par jeton de rafraîchissement (`:172-204`), boîte de réception listée par pages de 200, au plus 10 pages (`:120-121`), et en-têtes d'un message (`:320-327`). Il **ne lit jamais le corps complet ni les pièces jointes** (`:12-13`) : seulement le `summary` que Zoho calcule (`:71-72`).
Trois relevés lisent la même boîte, chacun avec son curseur, toutes les 15 min :

| Relevé                                                   | Fichier                                                                 | Rattache                                                                        | File / interrupteur                                                                                                 |
| -------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Apporteurs                                               | `src/features/commercial-application/reponses-entrantes-apporteur.ts`   | message arrivé **après une invitation** (`:229-236`) → `SubmissionInboundReply` | `apporteur-crons`, job `apporteur-reponses-entrantes-cron` (`src/server/queue/queues.ts:1943-1945`), toujours actif |
| Messages d'apporteurs                                    | `src/features/apporteurs-reseau/messages-recus.ts:43`                   | tout message d'une adresse `ApporteurReseau`                                    | appelé dans le relevé apporteurs (`reponses-entrantes-apporteur.ts:445`)                                            |
| Candidats emploi (+ formateurs)                          | `src/features/admin-job-applications/reponses-entrantes-candidature.ts` | message arrivé après un envoi vers le dossier (`:242-245`)                      | `formation-crons`, éteint sauf `CANDIDATS_REPONSES_RECUES_ENABLED=true` (`:92-95`)                                  |
| E-mails écrits à la main dans Zoho (dossier « Envoyés ») | `src/features/admin-emails/zoho-envoyes/passage.ts`                     | destinataire déjà connu (`personnes-connues.ts`) → `EmailZohoEnvoye`            | `apporteur-crons`, éteint sauf `ZOHO_ENVOYES_SYNC=true`                                                             |

Fonctions pures communes (`src/lib/commercial-application/reponse-entrante.ts`) : `estReponseAutomatique` (`:72`, RFC 3834 + `Precedence` + objet), `adresseExpediteur` (`:90`), `objetEnregistre` (`:106`), `extraitCourt` qui coupe la citation (`:119-133`), `estTableAbsente` (`:143`), `lienZoho` (`:155`).

**Le trou exact pour le besoin (2).** La table `SubmissionInboundReply` existe déjà sur `Submission` (`schema.prisma:577`, `:716-739`), mais **elle ne reçoit que les réponses à une invitation d'apporteur**. Un message de contact ordinaire, comme celui de Mme Richon, n'a ni invitation ni fiche apporteur. Si elle répond aujourd'hui à une réponse de la console, **sa réponse arrive dans Zoho et n'apparaît nulle part dans la console**. Will doit la lire dans Zoho tant que l'extension n'est pas en ligne.

## 2. Ce qu'il faut étendre, précisément

**2.1 Un rattachement « contact » dans le passage existant, pas un quatrième relevé.**

- Le brancher dans `passerReponsesEntrantes`, à côté de `enregistrerMessagesApporteurs` (`reponses-entrantes-apporteur.ts:445`). On garde ainsi **une seule lecture de liste** et le même curseur. Ce montage a un précédent : les formateurs sont branchés dans le relevé des candidats (`reponses-entrantes-candidature.ts:631-645`).
- Un relevé séparé est possible (le relevé des candidats a été fait ainsi), mais il coûte un appel de liste de plus toutes les 15 min et un curseur de plus.
- ⚠️ **Piège du curseur commun.** Une erreur du nouveau rattachement retient le curseur de **tout** le relevé apporteurs (`:446-450`). C'est acceptable : le passage suivant relit tout sans doublon grâce à l'index unique. Mais il faut **compter** l'erreur, jamais la lever.
- ⚠️ **Premier passage.** Le relevé apporteurs a déjà un curseur. Le nouveau rattachement ne verra donc que la fenêtre courante moins 2 h (`CHEVAUCHEMENT_MS`, `:81`) et **ratera la réponse de Mme Richon si elle arrive avant la mise en ligne**. Deux solutions : donner au rattachement un curseur propre avec un rattrapage de 14 jours (modèle `RATTRAPAGE_INITIAL_MS`, `:87`), ou lancer une fois, à la main, un passage de rattrapage borné.

**2.2 Règle de rattachement (par ordre de fiabilité).**

1. **En-têtes `In-Reply-To` / `References`.** On compare à un `Message-ID` que nous avons nous-mêmes posé sur une `SubmissionReply`. Ce lien est sûr, même si la personne écrit depuis une autre adresse. Les en-têtes sont déjà lus quand l'expéditeur est reconnu, et `normaliserEntetes` garde tous les en-têtes (`reponse-entrante.ts:30-41`). Il suffit d'y lire `in-reply-to` et `references`, **sans appel API de plus**.
   - Mais l'expéditeur inconnu n'a pas ses en-têtes lus (`client.ts:10-11`). Pour lui, il faut un appel `lireEntetes` de plus par message non reconnu dont l'objet commence par `Re:` ou `RE :`. Il faut borner ce nombre par passage.
2. **Empreinte de l'expéditeur** (`hashEmailForLookup(adresse)` = `Submission.contactEmailHash`, index `schema.prisma:601`). La comparaison se fait à l'empreinte, jamais à l'adresse en clair (`contactEmail` est chiffré, l'index `:596` ne sert à rien). Garder la règle « arrivé **après** la première demande de la personne » (modèle `premiereFiche`, `reponses-entrantes-apporteur.ts:215-220`). Sinon un e-mail antérieur au formulaire est pris pour une réponse.
3. **Objet seul** : jamais suffisant pour rattacher (« Re: Votre demande » est commun à tout le monde). Il sert seulement de repli à `estReponseAutomatique`.

**2.3 Rendre le fil possible à l'envoi (prérequis du point 1).**

- Ajouter à `SendEmailParams` (`client.ts:200-233`) un `messageId` et des `headers` `In-Reply-To` / `References`. Le worker (`email-worker.ts:1215-1221`) poserait un `Message-ID` **décidé par nous**, par exemple `<reponse-<replyId>@axion-ia.com>`, et le noterait dans `providerMessageId`.
- Sur la 2e réponse et les suivantes, poser `In-Reply-To` = l'identifiant du dernier message reçu de la personne (`internetMessageId` déjà stocké, `schema.prisma:733`) et `References` = la chaîne. La messagerie de la personne affiche alors tout le fil.
- **[à vérifier]** que ZeptoMail SMTP conserve un `Message-ID` fourni par l'expéditeur. Test : un envoi vers une boîte de test, puis lecture des en-têtes reçus. S'il le réécrit, le rattachement (1) doit comparer à l'identifiant réécrit, que le webhook ZeptoMail ou le rebond peuvent donner.
- ⛔ Le verrou d'envoi #2057 (`email-worker.ts:1130-1160`) et l'interdiction de retour arrière (AGENTS.md) s'appliquent : on ajoute des en-têtes, on ne touche pas à l'ordre verrou → relecture → envoi.

**2.4 Stockage.** Réutiliser `SubmissionInboundReply`, déjà relié, effacé par l'art. 17 (`src/lib/rgpd-erase.ts`), exporté par l'art. 15 (`src/app/api/gdpr-export/route.ts`). Ajouter des colonnes **nullable** (règle app↔worker d'AGENTS.md) :

- `origine` (`invitation` | `contact`) ;
- `rattachement` (`fil` | `adresse` | `a_verifier`) ;
- `inReplyTo` ;
- `piecesJointes` (nombre, ou indicateur oui/non).

⚠️ Deux lecteurs existants comptent **toute** réponse humaine de la personne :

- `archivage-sans-nouvelles.ts:160-167` (n'archive pas une personne qui a répondu depuis moins de 30 jours) ;
- `relance-invitation-etat.ts:143-146`.

Par empreinte, une réponse « contact » d'une personne qui est **aussi** candidate apporteur suspendra son archivage. C'est probablement souhaitable, mais **c'est un changement de comportement à décider, pas un effet de bord**. Sinon, filtrer ces deux lecteurs sur `origine`.
`reponses-recues.ts:30-31` lit déjà par `fromEmailHash` : la fiche apporteur affichera aussi ces messages.

**2.5 Fiche de la personne (point 5).** Une demande générique est reliée à sa fiche prospect par `Submission.ficheClientId` (`schema.prisma:584`, écrit seulement par `src/features/dossier-client/fiche-demande.ts`, interrupteur `DOSSIER_FICHE_DEMANDE`, `:37`). Le fil complet de la fiche = l'union de quatre sources :

- `SubmissionReply` (envoyé par la console) ;
- `EmailZohoEnvoye` (écrit à la main dans Zoho, seulement si `ZOHO_ENVOYES_SYNC=true`) ;
- `SubmissionInboundReply` (reçu) ;
- `EmailLog` (envois automatiques).

Le tout trié par date et dédoublonné par `internetMessageId`. Les réponses de la console partent par ZeptoMail et ne passent pas par le dossier « Envoyés » de Zoho : pas de double compte entre `SubmissionReply` et `EmailZohoEnvoye` **[à vérifier si Will met contact@ en copie cachée]**.
⚠️ Une demande **sans** fiche existe : type `autre`, chatbot, ou interrupteur coupé (`fiche-demande.ts:9-15`). Le fil doit aussi vivre sur la demande, sinon la réponse de ces personnes est invisible.

## 3. Ce que Will demande et que la chaîne actuelle refuse volontairement

**« Fil complet » ≠ ce que l'on stocke.** Par choix de minimisation, on ne garde que l'objet et un **extrait de 300 caractères maximum, chiffré** (`reponse-entrante.ts:24`, `schema.prisma:713-715`).
Le corps entier demanderait la route Zoho « contenu du message », qui n'est pas appelée aujourd'hui (`client.ts:12-13`). Sa portée `ZohoMail.messages.READ` est déjà accordée (`:18`) **[à vérifier sur le jeton de prod]**.
C'est une **décision RGPD de Will** (durée de conservation, chiffrement de tout le corps, export et effacement), pas un détail technique. Proposition par défaut :

- l'extrait sur la fiche ;
- le bouton « Ouvrir dans Zoho » (`lienZoho`, déjà présent) ;
- le corps entier seulement après décision.

**Pièces jointes.** Jamais lues (`client.ts:12-13`). En V1 : afficher « pièce jointe : à ouvrir dans Zoho ». Le champ de liste qui l'indique est **[à vérifier]** : il n'est pas lu par `listerDossier` (`client.ts:289-303`).
Rapatrier les fichiers demanderait la route `attachmentinfo` de Zoho, un passage par le compartiment R2 privé, un contrôle du fichier et l'effacement art. 17, comme `SubmissionAttachment` (`schema.prisma`, bloc 1b ter). C'est un lot à part.

## 4. Telegram sans donnée personnelle (point 4)

Créer une catégorie neuve, par exemple `CONTACT_REPLIED`, sur le modèle de `CANDIDAT_REPLIED` (`src/server/notifications/format.ts:766-782`) :

- contenu : type de demande, date de réception, lien console ;
- **ni nom, ni objet, ni extrait**.

⛔ **Ne pas copier `APPORTEUR_REPLIED`** : son message porte le prénom et l'initiale (`format.ts:748`) et sa charge le nom déchiffré (`reponses-entrantes-apporteur.ts:272-282`). C'est déjà une donnée personnelle sur Telegram.

Il faut l'ajouter à `ROUTING` (`routing.ts:89-90`) et au groupe Telegram : le compilateur l'exige (`Record<NotificationCategory,…>`). Groupe probable : `clients` ou `messages`.
⚠️ Il ne faut pas l'ajouter à `CATEGORIES_SANS_ALERTE` (`routing.ts:167-180`), qui **coupe** l'envoi : `CANDIDAT_REPLIED` y figure, et c'est pour cela qu'elle ne sonne pas.

**Une seule alerte par message.** Si l'expéditeur est aussi apporteur, `APPORTEUR_REPLIED` part déjà (salon qui sonne, rallumé le 2026-12-09, `routing.ts:178-179`). Il faut reprendre la règle « une seule alerte » du relevé des candidats (`reponses-entrantes-candidature.ts:42-49`, `:446-461`).
Pas d'alerte non plus pour une réponse automatique ou un message de plus de 24 h (`RECENT_MS`, `:103`).

## 5. Cas limites et pièges

- **Autre adresse que celle du formulaire** (adresse perso ou pro, alias) :
  - rattachée seulement par `In-Reply-To` (§ 2.2-1) ;
  - sans en-tête, elle est **inconnue** : rien n'est rattaché, elle reste dans Zoho ;
  - ne jamais deviner par le nom ou l'objet. Si l'on veut la montrer, la ranger « à vérifier » sans effet, comme les adresses relais des candidats (`reponses-entrantes-candidature.ts:258-298`, `:540-629`).
- **Message sans fil** (nouvel e-mail, même adresse) : rattaché par empreinte à la **dernière** demande non supprimée de la personne, noté `rattachement = adresse`. Si elle a plusieurs demandes, les mettre sur la fiche (via `ficheClientId`) plutôt que de choisir une demande au hasard.
- **Réponses automatiques** (« je suis absent ») : enregistrées avec `auto`, sans alerte, sans « à traiter ». La détection existe (`reponse-entrante.ts:72-88`). ⚠️ Elle ne se fie pas à `X-Auto-Response-Suppress` (`:81-83`), et c'est voulu.
- **Boucles** : aucun envoi automatique ne doit répondre à un message relevé. Le relevé **affiche**, il n'envoie rien. Ne jamais ajouter d'accusé de réception automatique à une réponse.
- **Messages de notre propre domaine** : exclure tout expéditeur `@axion-ia.com` (contact@, news@, copies, essais). Une demande de test saisie avec `contact@` ferait sinon rattacher toute la boîte à une fiche.
- **Rebonds** (`mailer-daemon`, DSN) : leur expéditeur n'a pas d'empreinte connue, donc ils sont ignorés. Leur objet est déjà reconnu (`reponse-entrante.ts:60`). Les rebonds d'envoi sont traités par le webhook ZeptoMail (`src/server/email/bounce-service.ts`), pas ici.
- **Doublons** : la clé unique `zohoMessageId` (`schema.prisma:731`) et la gestion de `P2002` (modèle `reponses-entrantes-apporteur.ts:389-393`) rendent le recouvrement de 2 h sans risque. Un même message peut légitimement aller dans **deux tables** (apporteur et contact) : c'est acceptable, à condition de ne lancer qu'une alerte.
- **Fenêtre app↔worker** (AGENTS.md, D8b) :
  - la migration est jouée par l'**app**, et le worker peut tourner avant elle : traiter P2021 avec `estTableAbsente` et garder le curseur ;
  - colonnes nullable ;
  - catégorie Telegram livrée **avec ou avant** le worker qui l'émet ;
  - pas de nouveau nom de gabarit (sinon il faut `gabaritRepli`).
- **Volume** : la liste du relevé apporteurs est plafonnée à 2 000 messages par passage (`client.ts:120-121`, `tronque`). On reste loin du plafond, mais chaque relevé de plus multiplie les appels à Zoho. Le quota de l'API Zoho n'est écrit nulle part dans le dépôt **[à vérifier]**.
  - Un jeton refusé renvoie un 200 contenant une erreur, déjà géré (`client.ts:191-197`).
  - Les identifiants Zoho dépassent 2^53 : passer toujours par `analyserJson` (`client.ts:146-156`), jamais par `res.json()`.
- **Interrupteurs** : un nouvel interrupteur côté worker, coupé par défaut, comme les autres (`CANDIDATS_REPONSES_RECUES_ENABLED`, `ZOHO_ENVOYES_SYNC`). L'état réel des variables `ZOHO_MAIL_*` sur le worker de production n'a pas été vérifié **[à vérifier, Coolify]**. Si elles manquent, rien n'est relevé et le relevé le dit une seule fois (`reponses-entrantes-apporteur.ts:302-313`).
- **Boîte à utiliser** : `contact@`, la seule boîte relevée (`enveloppe.ts:12`).
  - Ne pas répondre depuis un alias non relevé : la réponse de la personne y partirait.
  - Un `ADMIN_REPLY_FROM` différent de `contact@` sur le worker casserait tout le circuit sans erreur visible (`enveloppe.ts:49`, `email-worker.ts:1169`) **[à vérifier, Coolify]**.

## 6. Modèle d'e-mail de marque (point 3) et composeur (point 6)

**Le gabarit commun n'est pas conforme à la charte.** `src/lib/email/templates/_layout.tsx` utilise :

- `#c24a1b` (`:442`) ;
- `#f6f1e8` (`:448`) ;
- `#d1561f` (`:468`) ;
- `#cf5527` (`:528`).

La charte § 13.2 interdit nommément ces quatre couleurs (`docs/charte/CHARTE-AXION-IA-COM.md:4154`) et demande `#b23f16` et `#faf8f3`. Corriger `_layout.tsx` touche **tous** les e-mails. Il faut donc :

- une PR dédiée ;
- l'aperçu de la console (`src/server/email/apercu/catalogue.ts`) ;
- un test de parité des couleurs, sur le modèle de `src/lib/brand/couleurs-marque.ts`.

**Le mot « markdown » apparaît trois fois dans l'interface du composeur** : `src/components/admin/contacts/ReplyComposer.tsx:4` (commentaire), `:317` et `:338` (texte affiché).

Le rendu passe par `bodyMarkdown` (`reply-actions.ts:110`, `submission-reply.tsx:20-21`). On peut garder le nom technique interne : seuls les libellés affichés changent, par exemple « **gras** » et « lien » en boutons, ou « Mise en forme : gras, italique, lien ».

## 7. Ordre conseillé des PR (chaîne e-mail seulement)

Les étapes 1, 4 et 5 sont indépendantes des autres et peuvent partir dès maintenant.

1. **Composeur** : libellés sans « markdown ».
2. **Envoi** : `Message-ID` choisi par nous, `In-Reply-To` et `References` (+ test ZeptoMail).
3. **Migration** : colonnes nullable sur `SubmissionInboundReply`, plus la catégorie Telegram et son routage.
4. **Rattachement « contact »** dans le relevé apporteurs, coupé par défaut, avec un curseur et un rattrapage propres.
5. **Fil sur la fiche et sur la demande.**
6. **Gabarit** `_layout.tsx` aux couleurs de la charte.
