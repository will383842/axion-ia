## L5c : Telegram à chaque réponse reçue d'une personne + L5b2 : finitions du relevé

### L5c

- Nouvelle catégorie `CONTACT_REPLIED` (`types.ts`, `format.ts`, `routing.ts`) : salon « Clients », repli sur le salon des messages tant que `TELEGRAM_CHAT_ID_CLIENTS` n'est pas posé. Même montage que `REPONSE_NON_REMISE` (L4b) : pas une `CategorieClient`, donc ni gabarit complet ni doublon privé.
- Texte : `Demande : <type>, reçue le jj/mm` · `Prospect` ou `Client` · `Réponse reçue le jj/mm à hh:mm` · lien console. AUCUN nom, initiale, adresse, objet ni extrait (payload sans aucun de ces champs).
- `reponses-entrantes-contact.ts` : un second temps après le passage (`alerterReponsesRecues`) alerte chaque réponse humaine enregistrée avec `notifie_le` NULL, origine « contact », reçue il y a moins de 24 h, hors dossier « Spam ». La ligne est réservée avant l'envoi (une seule alerte même si deux passages se chevauchent) ; si l'envoi échoue la réservation est levée. Le même mécanisme sert de rattrapage des alertes manquées de moins de 24 h.
- Pas d'alerte : réponse automatique, message de plus de 24 h, spam, ligne d'une autre origine (relevé apporteur).
- Derrière `CONTACTS_REPONSES_RECUES_ENABLED` (éteint par défaut) : passage suspendu = aucune lecture ni alerte.

### L5b2

- (a) Fenêtre Zoho tronquée (`!reception.complet`) : le curseur n'avance plus.
- (b) Compteur d'échecs par message (clé `settings` `contacts.reponses-entrantes.echecs`, pas de migration) : après 5 échecs d'un même message il ne retient plus le curseur (compte rendu `abandonnes`). Compteur effacé au succès, oublié après 30 jours.
- (c) `isEncryptedPii` aussi sur l'extrait : sans clé, extrait non gardé.
- (d) `lireRecues` : tri récent → ancien avec `take 200`, puis inversé.

### Tests (rien lancé en local : pas de node_modules, la CI teste)

- Nouveau `reponses-entrantes-contact.alerte.spec.ts` (texte sans donnée personnelle, une alerte pour deux passages, pas d'alerte auto / >24 h / spam / déjà rangé par le relevé apporteur, rattrapage, échec d'envoi, interrupteur éteint).
- `reponses-entrantes-contact.releve.spec.ts` : un test par point (a), (b) ×4, (c) ×2 ; le double de `settings` distingue maintenant les clés.
- `fil-conversation.spec.ts` : point (d) ; `telegram-routing.test.ts` et `telegram-sans-donnees-personnelles.spec.ts` : la nouvelle catégorie.

Sans migration, sans `ci.yml` ni `schema.prisma`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
