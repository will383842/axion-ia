# C20 : 5 articles par jour sur le plan 365, prêt ou manque

- **Relevé le 22 décembre 2026, mis à jour le 23** (plafonds, § 6 et § 7) **et le 25** (sécurités d'argent, § 7 et § 8), sur la branche `blog/c20-preparation` fusionnée avec `main`. Les numéros de ligne sont ceux de cette branche.
- **Rien n'est allumé.** Aucune valeur de drapeau ni de plafond existante n'a changé.
- **Non vérifié** : les valeurs réelles en production (variables du worker, réglages en base). Ce document dit ce que fait le code, pas ce qui est réglé sur le serveur.
- Abréviations : `plan-365/` = `src/server/content-gen/plan-365/`, `providers/` = `src/server/content-gen/providers/`, `workers/` = `src/server/queue/workers/`.

## Conclusion

Le code sait produire 5 articles par jour. **Avec les valeurs par défaut, il n'y arrive pas** : la relecture obligatoire bride à 3, la voie API à 2, la porte qualité à 3 publiés et le budget à 10 ou 15 $ par jour. Il faut des décisions de réglage (liste en fin de document), et de nouveaux sujets avant fin février 2027.

| Point                                      | État                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| 1. Drapeau d'allumage                      | **PRÊT**                                                                           |
| 2. Cadence de 5 par jour                   | **PRÊT dans le code, MANQUE en réglages** (4 brides) **et en sujets**              |
| 3. Pas de rafale                           | **PRÊT pour la génération**, ajouté ici, éteint ; **MANQUE pour la publication**   |
| 4. Garde-doublon de titre et de slug       | **PRÊT**                                                                           |
| 5. Porte qualité                           | **PRÊT, éteinte par défaut** (effets décrits au § 5)                               |
| 6. Un échec isolé ne bloque pas les autres | **PRÊT**, trou corrigé ici                                                         |
| 7. Plafonds 3 $ / 30 $ / 300 $             | 3 $ par appel : **PRÊT** (vérification des faits : 5 $) ; 30 $, 300 $ : **MANQUE** |
| 8. Vérification finale sur un job plafonné | **PRÊT, livré éteint** : `CONTENU_PLAFOND_VERIFICATION_V1` (§ 8)                   |

## 1. Drapeau d'allumage : PRÊT

- `CONTENT_PLAN_365` : seul `"true"` exact allume (`plan-365/plan-365.ts:93`).
- Il faut **en plus** l'interrupteur de la console, éteint par défaut ; réglage illisible = éteint (`plan-365/plan-365.ts:574`, `plan-365/reglages-console.ts:53-57`).
- La publication sans relecture a son propre drapeau, éteint : `CONTENT_PLAN_365_PUBLICATION_AUTO` (`plan-365/publication-auto.ts:31-37`).
- Éteindre le plan coupe aussi sa publication automatique (`workers/content-publish-worker.ts:680`).

## 2. Cadence de 5 par jour

**PRÊT** : 5 par défaut (`plan-365/plan-365.ts:49`), 20 au plus (`plan-365/reglages-console.ts:34`), compteur du jour atomique en base (`plan-365/plan-365-io.ts:72-83`).

**MANQUE (réglages)** : la plus basse de ces limites l'emporte (calcul `plan-365/voie-et-plafond.ts:175`).

| Bride                           | Défaut | Preuve                                                                | Pour 5 par jour                                                 |
| ------------------------------- | ------ | --------------------------------------------------------------------- | --------------------------------------------------------------- |
| Relecture humaine obligatoire   | 3      | `quality/relecture-obligatoire.ts:117`, `scheduler/anti-burst.ts:157` | Publication automatique du plan, ou autorisation sans relecture |
| Voie API de la chaîne           | 2      | `chaine/journee.ts:22`                                                | `contenusApiParJour` à 5 (si la chaîne est la voie suivie)      |
| Plafond de sécurité de la porte | 3      | `porte-qualite/plafond-securite.ts:16`                                | `porte_plafond_securite` à 5 au moins (si la porte est allumée) |
| Budget du jour du générateur    | 15 $   | `plafonds-console.ts:33`                                              | 30 $ (15 $ donnent 4 par la chaîne)                             |

Autre frein : le plan s'arrête à 10 articles en attente de relecture (`chaine/journee.ts:24`). Sans publication automatique, il faut donc relire 5 articles par jour, sinon il s'arrête en deux jours.

Ces brides sont simulées dans `plan-365/__tests__/c20-cinq-par-jour.spec.ts` (« 5 par jour : quels réglages le permettent »).

**MANQUE (sujets)** : le plan compte 200 titres 2027 prioritaires et 365 sujets **datés à un par jour** (`plan-365/plan-complet.ts:11`). Un sujet ne part pas avant sa date (`plan-365/plan-365.ts:143-157`). Simulation à 5 par jour depuis le 1er janvier 2027, en supposant qu'aucun sujet n'est encore fait :

- sans avance : moins de 5 sujets disponibles **dès le 26 février 2027** ;
- avec l'avance maximale de 30 jours : dès le 6 mars 2027.

Ensuite, le rythme retombe à un par jour. Il faut de nouveaux sujets, ou de nouvelles dates.

## 3. Pas de rafale

**PRÊT, génération** : un tick toutes les 15 min (`src/server/queue/queues.ts:2368`), un sujet au plus par tick, et le plafond général du jour s'ouvre progressivement (`workers/content-orchestrator-worker.ts:914`).

**Trou trouvé** : cette courbe suit le plafond général, pas la cadence du plan. À 20 par jour, les 5 places du plan s'ouvrent toutes avant 5 h ; après une panne, 5 sujets partent en un peu plus d'une heure.

**Ajouté ici, éteint** : `CONTENT_PLAN_365_ETALEMENT` (`plan-365/etalement.ts`). À `"true"`, les places s'ouvrent vers 0 h, 4 h 48, 9 h 36, 14 h 24 et 19 h 12, reprises comprises (`plan-365/plan-365.ts:670` et `:748`). La console montre s'il est allumé (instantané des drapeaux du worker).

- Limite : après une panne, les places déjà ouvertes se rattrapent à raison d'une par quart d'heure.
- La clé n'est pas dans la liste de `.github/workflows/coolify-drapeau.yml` (fichier hors périmètre) : il faudra l'y ajouter ou la poser à la main sur le worker.

**MANQUE, publication** : elle a une fenêtre de 8 h à 22 h (`workers/content-publish-worker.ts:229-230`) et un plafond par jour (`:333`), mais **aucun écart minimal** entre deux articles. Cinq approbations de suite publient cinq articles de suite, et les articles prêts la nuit sortent entre 8 h et 9 h. Non codé : cela touche le worker de publication, commun à tous les contenus.

## 4. Garde-doublon de titre et de slug : PRÊT

- **Au choix du sujet**, avant toute dépense : titre proche à 85 %, mots communs à 75 %, mot-clé déjà dans un slug (`quality/garde-doublon-sujet.ts:26-29`, appel `plan-365/plan-365.ts:301`), puis slug déjà pris (`plan-365/plan-365.ts:308`). Comparé aux articles publiés, à la file, à la FAQ, au glossaire et aux guides.
- **Avant la rédaction** : `workers/content-gen-worker.ts:916` et `:955`.
- **Avant la publication** : slug (`workers/content-publish-worker.ts:1369-1392`), puis titre final (`:1399`). Un slug pris est refusé, jamais suffixé « -2 » (`lib/new-article-slug.ts:19-26`).
- **En base** : slug unique par langue (`prisma/schema.prisma`, `@@unique([locale, slug])`) et un sujet jamais enfilé deux fois (clé unique `plan365:v1:<id>`).
- Dans le plan actuel, aucun des 565 sujets ne partage son slug avec un autre (calculé avec `slugSeo`).
- Réserve : aux deux derniers contrôles de **titre**, une base illisible laisse passer (`plan-365/controle-doublon-io.ts:155-157`). Le contrôle du slug, lui, reste.

## 5. Porte qualité : PRÊTE, éteinte par défaut

Deux portes différentes, à ne pas confondre.

**`CONTENT_QUALITY_GATE_ENABLED` (complétude).** Elle vérifie : réponse directe d'au moins 40 mots, 4 questions de FAQ, 2 sources, point clé, avis d'expert (`quality/data-quality-gate.ts:49-53`). **Éteinte, le contrôle tourne quand même mais écrit seulement au journal, et un article incomplet approuvé est publié** (`workers/content-publish-worker.ts:1252-1272`). Allumée, il est retenu et sa fiche revient en attente. Exceptions : approbation forcée et article déjà en ligne.

**`CONTENT_PORTE_QUALITE` (point final).** Éteinte, elle ne regarde rien (`porte-qualite-point-final-io.ts:50`). Conséquence pour le plan : **la publication automatique est refusée** (`plan-365/publication-auto.ts:135`) et l'article repart en relecture humaine. Donc, sans cette porte, pas de publication sans humain.

Ce qui protège encore quand les deux sont éteintes : relecture humaine obligatoire pour le plan (`workers/content-publish-worker.ts:734-760`) et gardes de doublon.

**À faire avant d'allumer** : allumer d'abord `CONTENT_QUALITY_GATE_ENABLED`, sinon des articles incomplets peuvent partir à 5 par jour. Compter dans le journal les lignes « Complétude insuffisante (log seul) » pour savoir combien seraient retenus.

## 6. Un échec isolé ne bloque pas les autres : PRÊT

- **Rédaction** : chaque article est un job à part ; 5 essais espacés (`queue/job-options.ts:26-28`), puis échec du seul job (`workers/content-gen-worker.ts:3486`).
- **Sujets interrompus** : repris au plus 6 fois, puis montrés en console (`plan-365/reprise.ts:23`).
- **Orchestrateur** : une erreur du plan n'arrête pas les campagnes (`workers/content-orchestrator-worker.ts:1000-1009`).

**Trou trouvé et corrigé** : si le premier sujet de la liste levait une erreur (création, écart ou reprise), le tick s'arrêtait et retombait sur ce même sujet 15 min plus tard. Tout le plan restait bloqué. Maintenant l'échec est journalisé (`plan365_sujet_en_erreur`) et le sujet suivant part (`plan-365/plan-365.ts:762`), son identifiant est écrit dans le détail de l'issue du plan, et la surveillance est alertée au plus une fois par jour (`plan-365/erreur-sujet.ts`, appel dans `workers/content-orchestrator-worker.ts`). Si rien n'aboutit, l'erreur remonte comme avant. Une panne de la file, ou une ligne déjà remise en attente, arrête toujours le tick, à la création comme à la reprise.

- Actif dès la mise en ligne, sans drapeau, si le plan tourne.
- Limite : 3 sujets au plus sont essayés par tick (`plan-365/plan-365.ts:90`). Trois sujets neufs de suite en erreur durable bloqueraient encore, avec une alerte.

## 7. Plafonds de coût

| Plafond visé   | État       | Ce que fait le code                                                                                                                                                                                                           |
| -------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3 $ par appel  | **PRÊT**   | Un appel Claude dont le coût maximal réservé dépasse 3 $ est refusé avant dépense (`providers/blog-claude.ts:258`). Les deux phases de la vérification des faits ont leur plafond : **5 $**                                   |
| 30 $ par jour  | **MANQUE** | Deux plafonds, tous deux à régler : générateur, **15 $** par défaut (`plafonds-console.ts:33`) ; Claude, `blog_claude_daily_cap_usd`, en base, sans défaut à l'appel : absent = appel refusé (`providers/blog-claude.ts:126`) |
| 300 $ par mois | **MANQUE** | `blog_claude_monthly_cap_usd`, en base, absent = appel refusé (`providers/blog-claude.ts:129`). Le plafond global Anthropic, réserve Qualiopi déduite, s'applique en plus                                                     |

- Le mécanisme est prêt : réservation atomique avant chaque appel (`providers/blog-claude-ledger.ts:222`), et les bornes de saisie acceptent 30 $ et 300 $ (`providers/blog-claude-plafonds.ts:11-12`).
- Le plafond par appel est nouveau et actif dès la mise en ligne, pour tout texte passant par ce chemin Claude. OpenAI et Perplexity n'ont pas ce contrôle.

**Ce que réservent les appels** (maximum, pas le coût réel ; calculé avec le code le 23 décembre) :

| Appel                                                                    | Réservation maximale | Limite |
| ------------------------------------------------------------------------ | -------------------- | ------ |
| Écriture Sonnet, 16 000 à 24 000 jetons, prompt 100 à 200 000 caractères | 0,29 à 0,50 $        | 3 $    |
| Relecture Opus, prompt 100 000 caractères                                | 0,30 $               | 3 $    |
| Fact-check simple (5 recherches)                                         | 1,20 $               | 3 $    |
| Chaîne, par rôle (au prompt le plus long que son plafond admet)          | 0,04 à 1,53 $        | 3 $    |
| Panel GEO (Claude, moteurs externes)                                     | 0,04 à 0,37 $        | 3 $    |
| Proposition du pilotage SEO                                              | 0,01 $               | 3 $    |
| Dossier de preuves (reprise comprise)                                    | 1,45 $               | 5 $    |
| Vérification finale, 25 phrases, dossier vide                            | 4,87 $               | 5 $    |
| La même, reprise à 16 000 jetons                                         | 4,92 $               | 5 $    |

La marge de la vérification finale est de 0,08 $, soit environ 70 000 caractères de prompt en plus. Des phrases bien plus longues que la normale (mise à jour d'articles : aucune borne par phrase) pourraient la dépasser.

La réservation compte dans les plafonds du jour et du mois le temps de l'appel : près d'un plafond, la vérification finale est refusée (et reprise plus tard) avant les autres appels.

**Quand l'appel est refusé** (`plafond_appel`) : la chaîne abandonne le contenu ; l'ancien générateur met le job en échec sans reprise ; une vérification des faits refusée envoie l'article en relecture humaine. Un refus du jour ou du mois reste repris, comme avant.

**Coût réel par phase** : chaque appel écrit une ligne `cost_ledger` de rôle `dossier_preuves` ou `verification_finale`, soldée au coût réel et aux jetons. Le journal du worker montre le réservé à côté du réel (`[verification-faits] cout`). Requête de lecture (non exécutée) :

```sql
SELECT "role",
       COUNT(*)                AS appels,
       AVG("costUsd")          AS cout_moyen_usd,
       MAX("costUsd")          AS cout_max_usd,
       AVG("tokensInput")      AS jetons_entree_moyens,
       AVG("tokensOutput")     AS jetons_sortie_moyens
FROM cost_ledger
WHERE "role" IN ('dossier_preuves', 'verification_finale')
  AND "tokensOutput" > 0 -- écarte les réservations jamais soldées (appel en échec)
GROUP BY "role";
```

Ces deux rôles apparaissent aussi dans le coût par rôle de la console et dans l'analyse hebdomadaire.

**Est-ce que 300 $ suffisent pour 5 par jour ?**

- Au coût moyen estimé de 1,6 $ (`BRANCHEMENT-CHAINE-2026-12.md`, § 5.3, non mesuré) : 5 × 30 × 1,6 = **240 $ par mois**. Oui, avec 60 $ de marge partagée avec les autres textes Claude.
- Au pire, cela dépend de `CONTENU_PLAFOND_VERIFICATION_V1` (§ 8), qui porte le maximum d'un article de 3 $ à 8 $ :

| Pire cas                                   | Réglage éteint (3 $ par article) | Réglage allumé (8 $ par article) |
| ------------------------------------------ | -------------------------------- | -------------------------------- |
| 30 $ par jour, dont 2 $ pour le pilotage   | (30 − 2) / 3 = 9 articles        | (30 − 2) / 8 = **3 articles**    |
| 300 $ par mois                             | 100 articles, soit 20 jours      | 37 articles, soit 7 jours        |
| Ce que coûteraient 5 par jour sur 30 jours | 450 $                            | 1 200 $                          |

- **Réglage allumé, 30 $ par jour garantissent donc 3 articles, pas 5.** Pour en garantir 5 au pire, il faudrait 42 $ par jour. La chaîne et l'écran du plan comptent ce pire cas : ils s'arrêtent à 3 sujets sur un budget neuf, et en laissent partir d'autres dans la journée si le coût réel est plus bas.
- Le maximum de 3 $ ne vaut que pour un job qui porte `plafondJobUsd`. Un job lancé à la main, régénéré ou issu du RSS ne l'a pas forcément : seuls le plafond par appel, le jour et le mois le bornent.

## 8. Vérification finale sur un job plafonné : PRÊT, livré éteint

La réservation d'un job qui porte `plafondJobUsd` (3 $) est refusée si le cumul du job, réservation comprise, dépasse ce plafond (`providers/blog-claude-ledger.ts`, `reserverCout`). La vérification finale réserve jusqu'à 4,92 $ :

- **sans recherche déjà faite** (chaîne éditoriale, textes déposés relus), elle est toujours refusée, même sur un job qui n'a rien dépensé ;
- **après les 4 recherches du dossier de preuves**, elle réserve jusqu'à 2,05 $ (25 phrases ; 1,60 $ pour une seule) et passe alors si le job a engagé 0,95 $ au plus.

**Réglage `CONTENU_PLAFOND_VERIFICATION_V1`**, éteint par défaut (seule la valeur `true` l'allume), à poser sur le **worker**. Allumé, et pour la seule `verification_finale`, le plafond du job est comparé à ce qui est engagé **avant** la réservation : refus à partir de 3,00 $ engagés. Les autres rôles, les plafonds par appel, du jour, du mois et la réserve Qualiopi ne changent pas.

**Pire cas par job, réglage allumé** : 2,9999 $ engagés + 5,00 $ (plafond par appel), soit **moins de 8,00 $** réservés (7,92 $ avec 25 phrases de longueur normale). Le nombre de sujets par jour de la chaîne (`chaine/journee.ts`), l'écran du plan et l'écran « Nouvelle campagne » lisent la même source, `coutMaxParContenuUsd` : 3 $ éteint, 8 $ allumé. La console lit l'état du réglage dans l'instantané du worker ; si cet instantané manque ou a plus de 45 minutes (worker arrêté), l'écran de campagne compte 3 $, donc trop peu quand le réglage est allumé. Limite gardée exprès : compter 8 $ dans ce cas changerait aussi l'écran réglage éteint. Les plafonds du registre restent appliqués à chaque appel.

**Sécurités du même réglage** (éteintes avec lui) :

- **Pas de double paiement.** Une vérification finale est refusée tant qu'une autre, pour le même job, n'est pas soldée (lecture sous le verrou). Une reprise à moins de **20 minutes** de cette réservation (plus que tout appel : 5 minutes par clé, 3 clés) envoie l'article en relecture humaine. La somme abandonnée reste comptée au maximum. Après 20 minutes, sur un job plafonné à 3 $ :
  - **avec un dossier de preuves complet** (2,05 $ abandonnés), la reprise passe si le total engagé reste sous 3 $. Deux vérifications au plus, toujours sous 8 $ ;
  - **sans dossier de preuves** (jusqu'à 4,92 $ abandonnés), les 3 $ sont déjà dépassés : la reprise est **toujours** refusée et l'article part en relecture humaine.
- **Un résultat payé est gardé.** Dès qu'un lot de vérification est obtenu, il est rangé dans le JSON du job (`outputJsonRaw.verificationFinalePayee`, `fact-check/memoire-verification-finale.ts`) avec le texte vérifié et le dossier de preuves. Une relance le reprend sans le repayer, dossier compris, seulement si l'empreinte est identique : texte, rang du lot, demande exacte, preuves encore valables, modèle, outils, règles de lecture. Chaque lot porte sa date : au-delà de **90 jours**, la durée des preuves du dossier, il est repayé ; sans date, il est considéré comme périmé. Un appel en échec ou une réponse coupée n'est jamais rangé ; un verdict négatif reste négatif ; la relecture humaine ne change pas. Cette clé est absente de l'article final.
- **Limites de cette mémoire.** Un arrêt entre le paiement et l'écriture en base (quelques millisecondes) perd encore le résultat, comme une panne de la base à cet instant. Une réécriture demandée produit un texte neuf à chaque relance : elle est revérifiée. Le stratège de l'équipe est repayé à chaque relance, comme avant. La vérification lancée à la main sur un texte déposé et les mises à jour d'articles n'ont pas cette mémoire. Un job qui a déjà engagé 3 $ peut être arrêté par le plafond de l'équipe avant de relire sa vérification.
- **Job repris par une autre exécution pendant l'appel.** Si la file croit le job bloqué et le relance alors que la première exécution attend encore la réponse, l'écriture de la première est refusée (jeton d'exécution changé) : les deux ne se mélangent pas, mais son résultat payé est perdu. La seconde, une fois la première soldée, paie la même vérification une deuxième fois. Les plafonds du job, du jour et du mois bornent la dépense, et `main` se comporte de la même façon. Comportement gardé.
- **Deux lots et panne de la base.** Si l'écriture du coût réel du lot 1 échoue, sa réservation reste ouverte et le lot 2 est refusé (`verification_en_cours`) : l'article part en relecture humaine sans être entièrement vérifié. Sens prudent, aucune dépense en plus.
- **Appel en échec.** Le montant réservé est ramené à zéro seulement si l'API a refusé avant tout traitement : HTTP 401, 402, 403, 404, 413, 429, ou 400 pour crédit épuisé. Pour une coupure, un délai dépassé, un autre 400, un 5xx ou un 529, le coût réel est inconnu : **le maximum est gardé**. Le journal l'écrit (`reservation_conservee`), le message d'erreur aussi. Réglage éteint, l'erreur ne porte pas ce montant : le compteur de la campagne de mise à jour d'articles, qui n'expire pas, reste celui d'avant. Réglage allumé, un 5xx ou un 529 garde le maximum au registre, mais n'entre pas dans les compteurs propres à la mise à jour d'articles (jour et campagne) : des surcharges de l'API ne bloquent plus la campagne pour de bon. Une coupure, un délai dépassé ou une réponse illisible y entrent toujours.

**Plusieurs lots** (plus de 25 phrases) : si un lot échoue, l'article part en relecture humaine et les constats des lots déjà payés sont montrés au relecteur (actif sans réglage). Leur coût n'est ajouté à celui du job que réglage allumé.

**À trancher avant l'allumage : le budget du jour du générateur.** Le worker réserve toujours 3 $ par job sur ce budget (`workers/content-gen-worker.ts`, `reserverPlafondJour`), réglage allumé compris : plusieurs jobs en parallèle peuvent donc le dépasser (jusqu'à 8 $ chacun). Le plafond Claude du registre, lui, tient toujours. Réserver 8 $ bloquerait toute génération si ce budget était réglé sous 8 $ : non fait.

**Retour arrière du worker.** Réglage allumé, ne pas ramener le worker sous le commit qui apporte ces sécurités : l'ancien code ne lit ni la vérification rangée, ni le rang du lot écrit dans le registre (`verification-web:0`), et repaierait des lots déjà payés. Éteindre d'abord le réglage ne suffit pas si la vérification web est allumée. Un incident se corrige vers l'avant.

Jobs concernés, si `CONTENT_EQUIPE_EDITORIALE` et la vérification par Claude sont allumés :

- articles de campagne (`workers/content-orchestrator-worker.ts`, `plafondJobUsd`) ;
- textes déposés relus par la chaîne (`chaine/branchement/relecture-depot-io.ts:150`, puis `:187`) ;
- mises à jour d'articles (`quality/file-reecriture-cas-io.ts:99`, `equipe/mise-a-jour-reel.ts:88`).

Réglage éteint, l'article part alors en relecture humaine, ou la mise à jour n'est pas écrite.

## Avant d'allumer : décisions à prendre

1. **Relecture** : relire 5 articles par jour, ou allumer la publication automatique du plan (elle exige `CONTENT_PORTE_QUALITE` et la vérification des faits par Claude).
2. **Budgets** : 30 $ par jour (générateur **et** Claude), 300 $ par mois. Si le plafond du job est allumé (point 8), 30 $ ne garantissent que 3 articles au pire.
3. **Brides** : voie API à 5 et plafond de sécurité de la porte à 5.
4. **Porte de complétude** : allumer `CONTENT_QUALITY_GATE_ENABLED` d'abord.
5. **Étalement** : allumer `CONTENT_PLAN_365_ETALEMENT` en même temps que le plan.
6. **Sujets** : en ajouter avant fin février 2027.
7. **Écart entre publications** : décider s'il en faut un.
8. **Plafond du job** : décider d'allumer `CONTENU_PLAFOND_VERIFICATION_V1` (jusqu'à 8 $ par job au pire, donc 3 articles garantis pour 30 $ par jour, § 7 et § 8). La clé n'est pas encore dans `.github/workflows/coolify-drapeau.yml`.
