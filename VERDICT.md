# Relecture de la PR #4145 — alertes internes du régime appel (U1 à U4)

**Verdict : À CORRIGER** (petits correctifs, aucun risque pour l'échéance).
**Tête relue : `c12fe0d0`** (branche `claude/appel-alertes`, base `claude/appel-echeance`).
Commits relus : `d29bae7c` et `c12fe0d0` seulement. Relecture seule : rien n'a été corrigé.

## Ce qui est bon

- **Une panne des alertes n'arrête rien.** Dans `apporteur-crons-worker.ts:473-484`, l'appel est dans son propre `try/catch`, placé après l'échéance. Dans `alertes-appel.ts`, la lecture, chaque ligne et le passage entier sont entourés de `try/catch`. Un écart de schéma (P2021 ou P2022) sort sans bruit. Le journal ne porte que le nom de l'erreur.
- **`dedup.ts` et `alerte-telegram.ts` ne changent pas pour les appelants existants.** `dedup.ts` est identique à `origin/main`. Dans `alerte-telegram.ts`, le seul ajout utile est l'option `refuserSansGarde` (`alerte-telegram.ts:116` et `:126`). Elle est facultative, et sans elle le code est le même. Les autres écarts avec `main` viennent du retard de la base (voir « Conflit »), pas de la PR.
- **Rien ne part sans demande `appel_v4`.** Le filtre `regime: appel_v4` est dans `OUVERTE` (`alertes-appel.ts:103-108`). Sans ligne, on sort avant toute écriture (`:354`).
- **Aucune donnée personnelle** dans les messages (étape, lien console, « Entreprise déjà suivie »), dans le journal et dans l'e-mail de repli (`nom` et `collaborateur` vides). L'identifiant de demande n'est pas une donnée personnelle.
- **Heure de Paris, week-end, changement d'heure.** J'ai comparé « 120 minutes ouvrées écoulées » et « heure due » sur environ 80 000 cas (20/10/2026 au 08/01/2027, Noël et 1er janvier compris). Les deux calculs concordent, sauf l'arrondi de la seconde (moins de 30 s). Cas vérifiés : vendredi 17 h 30 donne lundi 9 h 30 ; jeudi 24/12 18 h donne lundi 28/12 10 h ; les deux changements d'heure sont sans effet. La clé « envoyé » dure 7 jours et l'horizon est de 5 jours : pas de renvoi après expiration.
- **Requêtes bornées** : 4 lectures de 100 lignes au plus, sur des index existants (`repriseAt`, `appelEtat + appelJusquAt`). Le repli relit `EmailLog` par `jobId` (indexé), et l'e-mail est écrit en base avant la mise en file. Aucun gros import : `alertes-appel` est chargé en `import()` dans le passage, et ses dépendances sont déjà dans le worker (je n'ai pas mesuré la mémoire).
- **Plafond de 15** : seuls l'envoi réussi et l'échec comptent. `deja_envoye`, `en_cours` et `sans_garde` ne comptent pas, donc les alertes déjà parties ne bloquent pas les suivantes.

## Bloquants

1. **Les demandes « de test » ne reçoivent aucune alerte** — `alertes-appel.ts:365` et `:369` (`soumissionsDeTest`). La base mise à jour (`680089a3`, `garde-test.ts` en tête de fichier) dit l'inverse : le repérage de test repose sur ce que saisit le client, il « ne dispense JAMAIS » de l'alerte. Un vrai client qui écrit « test » dans son nom ne serait jamais signalé. Correctif : retirer `soumissionsDeTest` de ce fichier (et la lecture déchiffrée du nom et de l'e-mail qui va avec), ne garder que le test sur `deletedAt`. Adapter le test `alertes-appel.spec.ts:365-373`.
2. **Conflit avec la base mise à jour : trois fichiers**, à résoudre avant la fusion (voir plus bas).

## Réserves (à traiter dans cette PR ou juste après)

1. **Famine possible quand Telegram est en panne** — `alertes-appel.ts:326-343` : un échec ou un « non configuré » rend `true`, donc compte dans les 15 à chaque passage. Les 15 plus anciennes alertes occupent le plafond pendant toute la panne (jusqu'à 5 jours), alors que leur repli est déjà parti. Les suivantes n'ont ni Telegram ni e-mail. Correctif : ne pas compter un échec dont le repli est déjà parti (ou dont `echecs >= SEUIL`), ou garder une marge réservée aux alertes jamais tentées.
2. **Délai dépassé = « échec », alors que l'envoi peut aboutir ensuite** — `envoyerBorne`, `:243-260`. La promesse d'envoi continue après les 10 s. On peut écrire un événement d'échec, voire envoyer le repli, pour une alerte pourtant partie sur Telegram. Au pire : un e-mail en trop, jamais une alerte perdue. À garder tel quel si on l'accepte, mais à écrire dans le commentaire d'en-tête.
3. **Redis indisponible pendant un passage** : deux passages dans la même fenêtre de 5 minutes peuvent envoyer deux fois (`:312`). C'est le doublon admis par `alerterUrgent`. Un passage lancé plus de 5 minutes après l'heure due n'envoie rien tant que Redis est coupé : l'alerte part dès que Redis revient (jamais perdue, mais retardée). À noter : le passage lui-même vient de BullMQ, donc une coupure totale de Redis l'empêche de tourner ; ce cas ne concerne que les erreurs Redis isolées.
4. **Coût inutile par passage** : `dejaSuivie` (`:315`, requête sur le champ JSON de `teamMemberEvent`, seul l'index `action + createdAt` aide) est appelée avant de savoir si l'alerte est déjà partie. Sur un lot de 100 lignes déjà alertées, cela fait une requête par ligne toutes les 5 minutes. Correctif : n'appeler `dejaSuivie` qu'après réservation, ou la rendre paresseuse.
5. **Une ligne sans suite occupe une place de lecture** : `take: 100` trie du plus ancien au plus récent, et les lignes déjà alertées restent « ouvertes » jusqu'à la fin de l'horizon. Au-delà de 100 lignes ouvertes par étape, les plus récentes ne sont pas lues. Peu probable, mais à surveiller.
6. **U3 mesure avec le calendrier standard** (`etat-rappel.ts`), alors que la base introduit `calendrierDemandes` (lundi de Pentecôte travaillé, 24/12 et 31/12 fermés dès midi). C'est cohérent avec `etat-rappel.ts` aujourd'hui ; si cet état passe au nouveau calendrier, U3 devra suivre. U3 couvre aussi `appel_sans_offre` (nouveau motif de la base), qu'aucune autre alerte ne couvre : c'est voulu à confirmer.
7. **Double alerte possible pour U3** si une ligne `appel_v4` porte un motif `echeance`, `email_non_remis` ou `sans_fenetre` : `alertes-reprise.ts` envoie alors « non recontactée » avec une autre clé. La garde ajoutée (`alertes-reprise.ts:109`) ne vise que `appel_echu`. Je n'ai pas trouvé de chemin qui produise cette combinaison, mais rien ne l'interdit. Correctif simple : dans U3, ne lire que `repriseMotif: { in: ["appel_echu", "appel_sans_offre"] }`.
8. **Les tests simulent la base** (une base en mémoire) : les filtres Prisma (chemins JSON, `in`, bornes de dates) n'ont pas été joués contre Postgres.

## Conflit avec la base mise à jour (`680089a3`) — quoi garder

Fusion d'essai : 3 fichiers en conflit, aucun autre.

| Fichier | À garder |
|---|---|
| `alerte-telegram.ts` | **La PR** pour le type `StatutUrgent` (`"sans_garde"`), l'option `refuserSansGarde` et sa ligne de retour. **La base** pour tous les textes d'alerte (« fenêtre de suivi interne », « Heure limite passée sans clic ») : la PR a seulement un ancêtre plus ancien, ces textes ne viennent pas d'elle. |
| `alertes-reprise.ts` | **Les deux** : `export const MOTIFS_ALERTES` et le commentaire sur `appel_echu` (PR) et la nouvelle formulation « fenêtre interne » (base). Garder aussi la ligne `if (l.repriseMotif === "appel_echu") continue;`. |
| `apporteur-crons-worker.ts` | **La base** pour tout le bloc de l'échéance (`try/catch`, compteurs, `captureWorkerError`, `erreurNeutre`). **La PR** pour le bloc `passerAlertesAppel`, à poser **après** ce bloc, dans son propre `try/catch`. |

Après fusion, rejouer `alertes-appel.spec.ts`, `alertes-appel-motifs.spec.ts`, `alerte-urgente-fiable.spec.ts` et `alerte-telegram.spec.ts`. Le test de la base sur les textes d'alerte (`alerte-telegram.spec.ts`, +14 lignes côté base) doit passer avec les textes de la base.

## Tests réellement joués (tête `c12fe0d0`)

Redis réel : `redis-server` sur le port 6390. `prisma generate` fait, `NODE_OPTIONS=--max-old-space-size=13000`.

- `alertes-appel.spec.ts` : 17 sur 17 réussis (dont : deux passages simultanés, arrêt entre « en cours » et l'envoi, Redis coupé, 3 échecs puis un seul e-mail, Telegram non configuré, délai dépassé, plafond de 15).
- `alertes-appel-motifs.spec.ts` : 3 sur 3.
- `alerte-urgente-fiable.spec.ts` : 14 sur 14.
- `alerte-telegram.spec.ts` : 25 sur 25.
- `alertes-reprise.spec.ts` : 20 sur 20.
- Sonde jetée (non versionnée) sur les heures ouvrées : environ 80 000 cas, voir plus haut.

**Non joués** : la vérification de types, ESLint, `pnpm pre-pr`, le test après fusion avec `680089a3`, aucun test contre Postgres. Dépendances installées avec `--ignore-scripts`.
