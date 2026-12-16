# L7 — RGPD des échanges par e-mail

## Ce que ça change

- **Export art. 15** (`src/app/api/gdpr-export/route.ts`, aide `src/lib/rgpd-echanges.ts`) : `reponsesRecues` rend maintenant le **texte entier déchiffré** (`corps_chiffre`), l'extrait et le nombre de pièces jointes ; nouvelle rubrique `reponsesEnvoyees` (objet, texte, dates, état, note interne ; jamais le HTML). Lecture par l'empreinte de l'expéditeur **et** par les fiches de la personne. Un texte illisible (clé absente, chiffré abîmé) donne `texte: null` et un avertissement dans l'export : jamais un échec, jamais de chiffré rendu.
- **Notice de confidentialité** (`src/content/legal.ts`, FR et EN) : rubrique « Vos échanges par e-mail avec Axion-IA.com » (ancre `echanges-par-e-mail`) : finalité, base légale (art. 6.1.b), texte chiffré, « revue au plus tard 3 ans après le dernier échange », « rien n'est supprimé automatiquement » (pas de durée promise sans purge).
- **Revue à 3 ans** (`src/server/rgpd/revue-echanges-trois-ans.ts`) : liste en lecture seule les demandes dont le dernier échange a plus de 3 ans (id, type, date, nombre). **Aucune suppression, aucune écriture.**
- **Registre** : le registre n'est pas dans le dépôt (importé dans la console). La fiche à ajouter est rédigée dans `docs/rgpd/echanges-par-email-conservation.md`.
- Tests : `rgpd-echanges.spec.ts`, `revue-echanges-trois-ans.spec.ts`, `la-notice-dit-vrai-sur-les-echanges.spec.ts`.

## À savoir avant de fusionner

- **Dépend de L5b** : tant que le relevé n'écrit pas `corps_chiffre`, la notice annonce un texte entier que le code ne garde pas encore. À fusionner **après** L5b en production.
- **Hors lot** : le branchement de la revue sur une alerte mensuelle de la console (catalogue d'alertes + évaluateur de 5 500 lignes) n'est pas fait ; la fonction est prête à être appelée. Lot suivant, relecture Opus.
- La note interne des réponses envoyées est exportée (appréciation sur la personne, comme les `notes` déjà exportées) : à confirmer par l'auditeur.

## Risque

Faible : lecture seule, aucune migration, aucun changement du worker d'e-mails. Un export plus riche : les textes déchiffrés ne sortent que dans la réponse à la personne authentifiée par jeton à usage unique.

## Retour arrière

Revert de la PR ; rien à défaire en base.

## Contrôles

CI : `pnpm typecheck`, `pnpm lint`, tests ci-dessus, `une-duree-annoncee-a-sa-purge.spec.ts`. Non lancés en local (PC contraint).

## Hors périmètre

Effacement art. 17 (règle du 11/11 : mise à l'écart, cascade) et migrations : inchangés.
