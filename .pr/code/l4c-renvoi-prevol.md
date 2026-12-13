# L4c — Pré-vol, renvoi, autre adresse, appeler

## Ce que ça change

- **Pré-vol** : avant d'enregistrer une réponse écrite à la main, la console relit ce que le worker relira au départ (`verdictAvantEnvoi`, ni marketing ni sollicitation). Une adresse déjà en rebond dur ou une personne mise à l'écart : l'envoi est **refusé** avec un motif lisible (`adresse_en_rebond_dur`, `personne_ecartee`), sans créer de ligne ni mettre en file. Une panne de lecture n'interdit rien (le worker reste le dernier filet).
- **Opposition** : simple avertissement dans le fil (une réponse à sa demande part quand même). Une plainte passée donne aussi un avertissement.
- **`retryFailedReplyAction(replyId, { confirmeVerification })`** : une issue inconnue exige `confirmeVerification: true` (la personne a cherché dans ZeptoMail) ; le pré-vol s'applique aussi au rejeu.
- **`renvoyerReponseAction({ replyId, jeton, autreAdresse?, confirmeVerification? })`** : crée une **nouvelle** ligne ; l'ancienne n'est jamais écrite. Autre adresse chiffrée (`encryptPii`) dans `toEmail` ; l'adresse de la demande ne change pas (seul `replyCount` avance). Idempotente : l'identifiant de la nouvelle ligne vient du jeton du formulaire, un double clic se heurte à la clé primaire et ne met rien de plus en file.
- Se renvoie : rebond, échec, ou réponse « retardée » depuis plus de 24 h. Jamais une plainte, une réponse en cours ou remise.
- **Fil** (`ReplyHistory`) : bandeaux, boutons « Renvoyer » et « Renvoyer à une autre adresse », case de confirmation sur l'issue inconnue, lien « Appeler » (`tel:`) seulement si l'appelant donne le numéro (donné seulement au rôle qui passe `peutVoirEmailsDesFiches`).
- **Composeur** : seulement deux libellés de refus ajoutés dans `ReplyComposer.tsx` (changement minimal, pour ne pas gêner la PR L2b).

## Risque

Faible. Aucune migration, aucun interrupteur, worker inchangé. Le seul refus nouveau côté envoi est celui que le worker prononçait déjà après coup.

## Retour arrière

Revert de la PR : aucune donnée à défaire. Les lignes de renvoi déjà créées restent des réponses ordinaires.

## Contrôles

Tests ajoutés : `reply-actions.pre-vol-renvoi.spec.ts`, `libelles-renvoi.spec.ts`, `ReplyHistory.renvoi-appel.spec.tsx`, `BoutonsRenvoiReponse.spec.tsx` ; `ReplyHistory.rebond.spec.tsx` mocke les deux nouveaux modules. Mise en forme passée avec prettier 3.9.6 et le plugin tailwind. Pas de `pnpm install` ni de test lancé en local : c'est la CI qui juge.

## Hors périmètre

`email-worker.ts` (alerte sur échec : L4d), détection de domaines mal orthographiés au formulaire (plus tard).
