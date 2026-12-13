# L4b — Webhook juste, état de livraison honnête, alerte Telegram sans donnée personnelle

## Ce que ça change

- **Webhook ZeptoMail, réponses écrites à la main (`SubmissionReply`)**, nouveau module `src/server/email/livraison-reponse.ts` :
  - rebond **mou** : l'état reste `sent`, seul `livraison_evenement = 'rebond-mou'` est noté (avant : « Rejeté ») ; un second rebond mou plus de 24 h après le premier alerte une fois (« retardée ») ;
  - rebond **dur** : `bounced` sur la **dernière** réponse partie dans la fenêtre de 72 h seulement (avant : toutes), même règle que `rebondirReponseCandidature` ; rejeu du même rebond = aucune écriture, aucune seconde alerte ;
  - **plainte** : `complained` sur la dernière réponse partie dans les 30 jours (avant : jamais écrit) ;
  - le motif du serveur est masqué (`redactEmail`) avant écriture en base ;
  - **P2022 toléré** (colonnes L4a absentes, fenêtre app/worker) : repli sur l'écriture de `deliveryStatus` seule ; le rebond mou, qui n'écrit que les colonnes de livraison, ne fait alors rien.
- **Alerte console `email_rebond_dur`** : l'adresse est masquée et l'objet retiré (critique C14).
- **`src/lib/email/etat-livraison.ts`** (pur) : seule source des libellés (table du plan § 3.2) : « Partie », « Aucun refus signalé » (72 h, suivi vivant), « Reçue » (sur preuve seulement, branchée en L5), « Retardée », « Non remise : l'adresse n'existe pas / refusée par la messagerie », « Signalée comme indésirable », « Échec », « Envoi incertain ». Suivi des refus muet depuis plus de 7 jours : avertissement.
- **`ReplyHistory.tsx`** : libellés via `etatLivraison`, plus aucun texte sous 14 px, vocabulaire simple ; relit sans les colonnes L4a si P2022.
- **Notifications** : catégorie `REPONSE_NON_REMISE` (types, format, routing), salon « Clients », sévérité `warn`, charge **sans aucune donnée personnelle** (identifiant de demande, libellé de catalogue, nature, deux dates).

## Écart au plan, à valider

Le plan dit « `REPLI_CLIENTS` ». Une catégorie de `REPLI_CLIENTS` devient une `CategorieClient`, donc reçoit le **message complet** (nom, coordonnées) et le **doublon privé + e-mail** (`format-clients.ts`, `doublon-client.ts`) : contraire au « aucune donnée personnelle ». `REPONSE_NON_REMISE` est donc routée vers le salon « Clients » mais **n'est pas** une `CategorieClient` : gabarit allégé, et sa propre route de repli (salon « Messages ») dans `routing.ts` (`REPLI_REPONSE_NON_REMISE`). Deux tests existants (liste du groupe « clients », invariant client = groupe clients) sont mis à jour pour dire cette exception.

## Idempotence de l'alerte

Une alerte par réponse et par nature : la **transition d'état** (`sent` → `bounced`/`complained`, écriture gardée par `deliveryStatus`) ne se produit qu'une fois ; `alerte_livraison_le` est posée dans la même écriture. Pour le rebond mou durable, l'alerte est réclamée par `updateMany where alerte_livraison_le IS NULL`. Clé du hub : `reponse-non-remise:<replyId>:<nature>`.

## Risque

- Faible. Aucune migration, aucun interrupteur, aucun nouveau secret. Les colonnes viennent de L4a (déjà en production).
- Pas de réécriture rétroactive : seules les nouvelles lignes suivent la nouvelle règle (critique C52). Les anciennes lignes `bounced` sans motif s'affichent « refusée par la messagerie » (jamais « l'adresse n'existe pas » sans preuve).
- Le worker n'est pas touché (L4d). Fenêtre « DEUX conteneurs » : l'app ne lit que des colonnes déjà migrées, et tolère P2022.

## Retour arrière

Revert de la PR : aucun état à défaire (les colonnes restent, inutilisées).

## Tests

`etat-livraison.spec.ts` (table entière, bornes 72 h / 7 jours, changement d'heure), `livraison-reponses.spec.ts` (mou ≠ rejeté, dernière réponse seule, rejeu sans seconde alerte, plainte, P2022, charge sans adresse), `reponse-non-remise.spec.ts` (routage, texte), `ReplyHistory.rebond.spec.tsx`, specs du webhook adaptées.

Non exécutés en local (poste à mémoire faible : ni `pnpm install`, ni build) : typecheck, lint et tests sont jugés par la CI.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
