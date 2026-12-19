## docs(plan) : échanges dans la console, plan final et critique (dont « la réponse est-elle bien arrivée ? »)

**Documents seulement.** Aucun code, aucun schéma, aucune migration. Trois fichiers :

- `docs/plans/ECHANGES-CONSOLE-PLAN-FINAL-2026-12-11.md` : **le plan qui fait foi**. Il remplace
  le plan global (`plan/echanges-console-2026-12-11`) et tranche les désaccords entre les cinq
  notes d'expert.
- `docs/plans/ECHANGES-CONSOLE-CRITIQUE-2026-12-11.md` : la relecture à charge : 53 manques,
  classés « bloquant », « à traiter dans un lot » ou « plus tard ». Chaque bloquant est déjà repris
  dans un lot du plan.
- ce corps de PR.

### En deux mots, pour Will

Aujourd'hui, quand vous répondez depuis la console, la console sait si la réponse est **partie**.
Elle ne vous dit pas clairement si elle a été **refusée**, elle affiche « Rejeté » pour une simple
boîte pleine, et elle vous laisse réécrire à une adresse qui n'existe plus. Le plan corrige cela :

- chaque réponse affiche un état honnête : **Partie**, **Aucun refus signalé**, **Reçue** (la
  personne a répondu), **Retardée**, **Non remise**, **Échec**, **Envoi incertain** ;
- un message Telegram, sans nom ni adresse, si une réponse n'arrive pas ;
- un bouton pour renvoyer, envoyer à une autre adresse, ou appeler (si le numéro est connu) ;
- un test automatique chaque matin qui vérifie toute la chaîne d'envoi ;
- un e-mail de réponse plus sobre, plus proche d'une lettre personnelle, pour éviter les
  indésirables.

**Ce que personne ne peut garantir**, et le plan le dit tel quel : si la réponse arrive dans les
indésirables de la personne, ni nous ni aucun expéditeur ne le savons. La seule preuve certaine
est qu'elle réponde.

### La question à trancher (une seule)

**Garde-t-on le texte entier des réponses reçues ?** Recommandation : **oui**, chiffré, en texte
seul, sans pièces jointes, gardé tant que la fiche existe, avec une **revue** (pas une purge) des
échanges de plus de 3 ans. C'est compatible avec vos ordres « ne rien effacer automatiquement ».
Détail et raisons : § 4 du plan.

### Découpage

16 lots numérotés (L1a à L7), chacun une petite PR, avec fichiers, tests, risques, migration
éventuelle (deux, toutes deux additives et relues par Opus + auditeur), relecteur, interrupteur,
et un ordre de mise en ligne qui respecte le contrat entre l'application et le worker
(`AGENTS.md`, « DEUX conteneurs » et « D8b »).

### Faits nouveaux établis par cette synthèse (preuves dans les fichiers)

- Le webhook ZeptoMail marque « Rejeté » une boîte pleine, et **toutes** les réponses des 72 h
  au lieu de la dernière (`src/app/api/zeptomail/webhook/route.ts:315-322`).
- Une réponse manuelle ne consulte pas le blocage des adresses mortes ; la surveillance des envois
  ne regarde pas les réponses manuelles.
- « Réessayer » sur un envoi incertain peut envoyer deux fois (`reply-actions.ts:697-709`).
- Les effaceurs art. 17 cités par le plan global ne sont plus appelés depuis le 11/11 (mise à
  l'écart) : le plan final s'aligne.
- DNS mesuré le 11/12 : SPF (Zoho + ZeptoMail, `~all`), DMARC `p=reject` à 100 %, domaine de
  rebond ZeptoMail aligné. Sélecteur DKIM de ZeptoMail à confirmer.

### Remarques

- Aucune donnée personnelle de la personne du cas du 11/12 dans ces fichiers.
- Aucun `pnpm install` lancé ; `pnpm-lock.yaml` inchangé (branche partie de `origin/main`). Trois
  fichiers Markdown seulement : ni types, ni lint, ni tests à rejouer.
- Rien n'est fusionné ; les branches `plan/…` et `notes/…` restent des pièces d'enquête.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
