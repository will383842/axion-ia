# L5b — Relevé des réponses des contacts + fil sur la fiche du message

## Ce que ça change

- **Le relevé** (`src/features/admin-submissions/reponses-entrantes-contact.ts`, neuf) : un job `contacts-reponses-entrantes` (file `apporteur-crons`, minutes 11/26/41/56, curseur `contacts.reponses-entrantes.curseur`, rattrapage de 30 jours) lit la boîte Zoho (et le dossier « Spam », pour les seuls expéditeurs reconnus) et range la réponse d'une personne sur la fiche de SA demande :
  1. par **en-tête** (`In-Reply-To` / `References` = `<reponse-<id>@axion-ia.com>`, le `Message-ID` du lot L4f), même depuis une autre adresse ;
  2. sinon par **adresse exacte** : la demande la plus récente, non supprimée, non apporteur, **antérieure** au message ;
  3. sinon rien (le message reste dans Zoho, le compte rendu le compte).
- **Texte entier gardé, chiffré** (décision RGPD de Will) : `encryptPii`, 20 000 caractères au plus avant chiffrement, texte seul (jamais le HTML), pièces jointes non copiées. **Sans clé de chiffrement le relevé refuse de garder le corps** (il garde l'extrait) : `encryptPii` rendrait sinon le texte en clair. Aucune suppression automatique. `notifie_le` reste NULL (l'alerte Telegram est le lot L5c).
- **Exclusions** : expéditeurs `@axion-ia.com` (dont `sonde-livraison@`), adresses mises à l'écart (`effacement_demande_le`), messages déjà vus (unicité de `zohoMessageId`), demandes apporteur. Une réponse automatique est écrite `auto`, sans effet.
- **Client Zoho** (`src/server/zoho-mail/client.ts`) : `lireContenu` (route « contenu » d'un message) et `listerMessagesIndesirables` (lecture seule, rien n'est déplacé).
- **Fonctions pures** (`reponse-entrante.ts`) : `texteDepuisHtml`, `separerCitation`, `idReponseDepuisEntetes`, `tronquerCorps`, `estAdresseDeNotreDomaine`, `objetEstUneReponse`, `estTableOuColonneAbsente` (P2021 **et** P2022).
- **Le fil sur la fiche** (`src/features/echanges/fil-conversation.ts`, `src/components/admin/echanges/FilConversation.tsx`, `SubmissionDetailContent.tsx`) : message d'origine, accusé, réponses de la console, e-mails écrits depuis Zoho, réponses reçues, du plus ancien au plus récent, heure de Paris, lecture seule, texte à 16 px (repères ≥ 14 px), partie citée repliée, « Reçue » seulement sur preuve, source illisible annoncée. Montré **seulement quand une réponse de la personne est arrivée** ; le détail des envois (état, renvoyer) reste dans un bloc replié. Le texte reçu n'est déchiffré que pour les rôles qui lisent déjà les e-mails des fiches (`peutVoirEmailsDesFiches`).
- **Relevé des apporteurs** : une seule ligne (critique C18) — il laisse passer un message dont l'en-tête désigne la réponse d'une demande qui n'est pas celle d'un apporteur (`reponse-laissee-aux-contacts.ts`). Éteint, il ne lit rien de plus qu'avant. Décision C28/C48 écrite et testée : une réponse « contact » est un signe de vie pour les lecteurs par empreinte des apporteurs.
- **Interrupteur** `CONTACTS_REPONSES_RECUES_ENABLED` (worker, **éteint par défaut**, seule la valeur exacte `true`) : déclaré dans `coolify-drapeau.yml` (liste fermée + cible `worker`), `docs/guides-reseau-interrupteurs.md`, `.env.example`.

## Risque

- **Moyen, mais éteint par défaut** : tant que l'interrupteur n'est pas `true`, le job se tait sans un appel réseau ni une lecture de base, et le relevé des apporteurs est identique à avant.
- Contrat app ↔ worker (`AGENTS.md`, « DEUX conteneurs ») : le worker peut atterrir avant l'app. `P2021` / `P2022` à l'écriture ou à la lecture : rien d'écrit, **curseur intact**, reprise au passage suivant. L'app tolère aussi les colonnes absentes (le fil retombe sur l'extrait). Nouveau nom de job : un ancien worker le journalise et l'ignore (comme `emails-zoho-envoyes`). Aucune migration, aucun nouveau gabarit, aucun changement de forme de job existant.
- Quota de l'API Zoho inconnu : au plus 50 lectures d'en-têtes pour des « Re : » d'expéditeurs inconnus et 100 lectures de contenu par passage (le reste est repris, curseur retenu).
- Aucun texte, nom, adresse ni objet dans les journaux (test dédié) : des nombres et des noms d'erreurs.

## À faire avant d'allumer (par la session pilote, pas dans cette PR)

1. Vérifier que la migration L5a est passée (`prisma migrate status` dans le conteneur app) **et** que cette PR est en ligne sur l'app ET le worker.
2. Idéalement allumer `REPONSES_ENTETES_FIL` (L4f) avant.
3. Le jeton Zoho a-t-il la portée sur la route « contenu » ? **Non vérifié en production.** Sinon : l'extrait seul, `sansCorps` dans le compte rendu.
4. `PII_ENCRYPTION_KEY` présente sur le worker.
5. Poser `CONTACTS_REPONSES_RECUES_ENABLED=true` sur le worker (`coolify-drapeau.yml`, cible `worker`). Le rattrapage de 30 jours couvre la réponse du 11/12 si c'est fait avant le 10/01/2027.

## Retour arrière

Retirer la variable (ou la passer à autre chose que `true`). Ce qui a été rangé reste (suit la fiche ; « Supprimer définitivement » l'emporte par cascade). Rien dans le code à défaire.

## Contrôles

- Tests ajoutés : rattachement (en-tête d'abord, adresse ensuite, antérieur ignoré, apporteur laissé, notre domaine et sonde exclus, mise à l'écart exclue), interrupteur éteint = aucun appel, `P2021`/`P2022` = curseur intact, `P2002` = silence, idempotence, troncature à 20 000, pas de corps en clair sans clé, contenu refusé (403) = extrait, panne passagère = curseur retenu, plafonds, journaux sans donnée personnelle, `fusionnerFil`, fil rendu (texte seul, repères ≥ 14 px, lecture seule), aiguillage du job, déclaration de l'interrupteur, garde C18.
- Vitest sur les fichiers touchés et les tests voisins du relevé apporteur et de la fiche : verts. `tsc` sur les fichiers touchés : sans erreur. Prettier : conforme. Je n'ai pas touché `pnpm-lock.yaml`.

## Après relecture Opus

- Le fil lit l'état d'envoi des réponses de la console : une réponse en attente, en échec ou rejetée n'est jamais « Reçue », est dite « Non partie ou refusée », et le détail des envois (renvoyer) s'ouvre tout seul.
- Sans le droit de lire les e-mails des fiches : la source « envoyés depuis Zoho » n'est pas lue (ni objet ni lien) et les réponses reçues s'intitulent « Réponse de la personne ».
- Curseur : au plafond d'en-têtes il n'avance que jusqu'au premier message non lu ; en-têtes illisibles, mise à l'écart ou invitations illisibles = erreur, rien d'écrit, curseur retenu.
- Dossier Spam : la ligne est rangée `+spam`, marquée « classé indésirable par Zoho » dans le fil, et ne remet pas la demande « à traiter ».
- Relevé apporteurs : un message laissé aux contacts arrête quand même les relances d'attente (réponse humaine).

## Hors périmètre

- « Silence prolongé » (plan, ligne 237 : « Pas de réponse : l'appeler ? » après 5 jours ouvrés) : reporté au lot L6.

Alerte Telegram (L5c), fiche personne (L6), export art. 15 et revue à 3 ans (L7), marquage « autre expéditeur » exclu de l'export (L7 : la ligne porte déjà l'empreinte de l'expéditeur réel).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
