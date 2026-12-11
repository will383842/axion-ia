## docs(plan) : répondre depuis la console, recevoir les réponses, tout le fil sur la fiche

**Conception seulement.** Aucun fichier de code, aucun schéma, aucune migration ne change.
Deux fichiers ajoutés :

- `docs/plans/ECHANGES-CONSOLE-2026-12-11.md` : le plan (parties A à H) ;
- `docs/plans/maquettes/composeur-reponse.html` : maquette statique du nouveau composeur
  (nom fictif, aucune donnée réelle).

### Ce que le plan établit, preuves à l'appui

- **Pourquoi la réponse d'un contact ordinaire n'arrive jamais dans la console.** Le seul
  relevé Zoho qui lit `submissions` ne garde que les fiches **apporteur** et les messages
  arrivés **après une invitation apporteur** (`reponses-entrantes-apporteur.ts:218`, `:225`,
  `:232`). Un message de contact est ignoré et le curseur passe dessus. Les autres relevés
  regardent les candidatures emploi, les formateurs et les `ApporteurReseau`.
- **Ce qui existe déjà et sera repris** : la table `submission_inbound_replies` (unicité
  `zohoMessageId`), le client Zoho, les règles pures (`reponse-entrante.ts`), le gabarit de
  marque `submission-reply.tsx`, le hub de notifications et son verrou `dedupKey`, Tiptap
  (déjà en dépendance, six formulaires de la console).
- **Prospect / client** : la fiche prospect se crée seule (sous **trois** interrupteurs) ; le
  passage à « Client » est automatique **seulement** quand un devis est accepté (clic
  « Accepter » dans la console ou signature des deux parties). La signature DocuSeal seule et
  la facture payée ne le font pas. Le bouton « Convertir en client » ne convertit rien : il
  crée un **prospect**, sans le relier au message.

### Lots proposés

1. Composeur à boutons (gras, italique, lien, liste), aperçu = vrai e-mail, brouillon gardé ;
   pastille Prospect / Client à la place de « Convertir en client ». App seule, sans migration.
2. 2a migration additive (5 colonnes nullables sur `submission_inbound_replies`, **à faire
   relire par Opus + l'auditeur**) → 2b relevé des réponses des contacts (interrupteur
   `CONTACTS_REPONSES_RECUES_ENABLED`, éteint par défaut) + fil sur la fiche → 2c en-têtes
   `Message-ID` / `In-Reply-To` (worker seul).
3. Alerte Telegram `CONTACT_REPLIED`, salon « Clients », **sans donnée personnelle**,
   idempotente.
4. Le fil sur la fiche personne.

### Ce qu'on attend de Will (partie H)

Quatre réponses courtes : garder le texte entier des réponses reçues (proposé : oui, chiffré) ;
nom ou pas dans Telegram (proposé : aucun) ; accord pour allumer l'interrupteur à la fin ;
(facultatif) une facture payée fait-elle passer « Client ».

### Remarques

- La personne de l'exemple est désignée par ses initiales dans les fichiers versionnés.
- Écart de documentation relevé : le commentaire de `SubmissionInboundReply`
  (`schema.prisma:713-715`) annonce une purge à 24 mois qui n'existe plus (purge des
  `submissions` retirée). Correction prévue au lot 2a.
- Aucun `pnpm install` lancé ; `pnpm-lock.yaml` inchangé. Seuls deux fichiers de
  documentation sont ajoutés, donc ni types, ni lint, ni tests à rejouer (Prettier passé sur
  les deux fichiers).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
