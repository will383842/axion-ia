# L4c — Pré-vol, renvoi, autre adresse, appeler

## Ce que ça change

- **Pré-vol** : avant d'enregistrer une réponse écrite à la main, la console relit le verdict d'envoi (`verdictAvantEnvoi`, ni marketing ni sollicitation). Une adresse déjà en rebond dur ou une personne mise à l'écart : l'envoi est **refusé** avec un motif lisible (`adresse_en_rebond_dur`, `personne_ecartee`), sans créer de ligne ni mettre en file. Une panne de lecture n'interdit rien (repli ouvert, comme pour les autres envois).
- **Opposition** : simple avertissement dans le fil (une réponse à sa demande part quand même). Une plainte passée donne aussi un avertissement.
- **`retryFailedReplyAction(replyId, { confirmeVerification })`** : une issue inconnue exige `confirmeVerification: true` (la personne a cherché dans ZeptoMail) ; le pré-vol s'applique aussi au rejeu.
- **`renvoyerReponseAction({ replyId, jeton, autreAdresse?, confirmeVerification? })`** : crée une **nouvelle** ligne ; l'ancienne n'est jamais écrite. Autre adresse chiffrée (`encryptPii`) dans `toEmail` ; l'adresse de la demande ne change pas (seul `replyCount` avance). Idempotente : l'identifiant de la nouvelle ligne vient du jeton du formulaire, un double clic se heurte à la clé primaire et ne met rien de plus en file.
- Se renvoie : rebond, échec, ou réponse « retardée » depuis plus de 24 h. Jamais une plainte, une réponse en cours ou remise.
- **Fil** (`ReplyHistory`) : bandeaux, boutons « Renvoyer » et « Renvoyer à une autre adresse », case de confirmation sur l'issue inconnue, lien « Appeler » (`tel:`) seulement si l'appelant donne le numéro (donné seulement au rôle qui passe `peutVoirEmailsDesFiches`).
- **Autre adresse** : réservée à `peutVoirEmailsDesFiches`, refus de `axion-ia.com` et `erased.local`, jeton d'opposition de l'HTML et du texte réécrit pour la bonne adresse, une ligne au journal d'activité sans adresse ; le délai de 24 h se compte depuis le premier envoi ; le même jeton avec une autre adresse est un autre geste, et un geste resté en échec n'est jamais rendu comme un succès.
- **Composeur** : seulement deux libellés de refus ajoutés dans `ReplyComposer.tsx` (changement minimal, pour ne pas gêner la PR L2b).

## Risque

Faible. Aucune migration, aucun interrupteur, worker inchangé. Attention : le worker ne relit PAS le rebond dur pour une réponse écrite à la main (il relit seulement la mise à l'écart) ; le pré-vol est donc le seul garde sur ce point.

## Retour arrière

Revert de la PR : aucune donnée à défaire. Les lignes de renvoi déjà créées restent des réponses ordinaires.

## Contrôles

Tests ajoutés : `reply-actions.pre-vol-renvoi.spec.ts`, `libelles-renvoi.spec.ts`, `ReplyHistory.renvoi-appel.spec.tsx`, `BoutonsRenvoiReponse.spec.tsx` ; `ReplyHistory.rebond.spec.tsx` mocke les deux nouveaux modules. Mise en forme passée avec prettier 3.9.6 et le plugin tailwind. Pas de `pnpm install` ni de test lancé en local : c'est la CI qui juge.

## Hors périmètre

`email-worker.ts` (alerte sur échec : L4d), détection de domaines mal orthographiés au formulaire (plus tard).
