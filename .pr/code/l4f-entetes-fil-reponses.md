# L4f — En-têtes de fil et nom d'expéditeur des réponses écrites à la main (worker)

## Ce que ça change

- `src/lib/email/client.ts` : `sendEmail` accepte `messageId`, `inReplyTo`, `references`, `fromName` **facultatifs**, transmis à nodemailer seulement s'ils sont fournis (`fromName` passe par `enveloppeExpedition`, qui l'assainit déjà).
- `src/lib/email/entetes-fil.ts` (neuf) : interrupteur `REPONSES_ENTETES_FIL` (exactement `true`), `Message-ID` calculé `<reponse-<replyId>@axion-ia.com>`, composition des en-têtes, nom « Williams · Axion-IA.com ».
- `src/server/queue/workers/email-worker.ts` : l'adaptateur `submission-reply` gagne `enTetesFil` (dernier `internetMessageId` non nul de `submission_inbound_replies` pour la fiche ; absent = ni `In-Reply-To` ni `References`). Appelé **seulement** si l'interrupteur est allumé, après la contre-vérification du verrou et avant l'envoi tenté ; une erreur de lecture est avalée (l'envoi part comme avant). `candidature-reponse` n'a pas la méthode : rien ne change pour lui.
- `.github/workflows/coolify-drapeau.yml` : clé ajoutée à la liste fermée, cible imposée `worker`.
- `docs/guides-reseau-interrupteurs.md` : l'interrupteur est documenté.
- Aucune migration, aucun autre gabarit touché, ordre verrou → relecture → envoi inchangé.

## Risque

Faible : interrupteur **éteint** par défaut = envoi identique (test F1 : mêmes clés passées à `sendEmail`, aucune lecture du fil). Contrat app/worker (AGENTS.md, « DEUX conteneurs ») : seul le worker lit l'interrupteur ; pas de colonne ni de forme de job nouvelle.

## À vérifier (non vérifié ici)

- Le transport est du **SMTP** (nodemailer → ZeptoMail), pas l'API HTTP. Le relais peut réécrire le `Message-ID` : une sonde manuelle (lot L4e) doit le prouver **avant d'allumer**. Je n'ai pas pu le confirmer dans la doc en ligne.
- Entrée à noter dans le registre des interrupteurs de Will (`_INTERRUPTEURS-2026-12-05/REGISTRE-INTERRUPTEURS.md`, hors dépôt) : `REPONSES_ENTETES_FIL`, worker, éteint.
- Tests écrits mais non exécutés sur ce PC (pas d'installation) : la CI jugera typecheck, lint et tests.

## Retour arrière

Laisser l'interrupteur éteint (ou le poser à `false`) ; le code inactif peut rester.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
