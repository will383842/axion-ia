# C20 : 5 articles par jour sur le plan 365, prêt ou manque

- **Relevé le 22 décembre 2026**, sur `main` (`7bd777dc`) plus la branche `blog/c20-preparation`. Les numéros de ligne sont ceux de cette branche.
- **Rien n'est allumé.** Aucune valeur de drapeau ni de plafond existante n'a changé.
- **Non vérifié** : les valeurs réelles en production (variables du worker, réglages en base). Ce document dit ce que fait le code, pas ce qui est réglé sur le serveur.
- Abréviations : `plan-365/` = `src/server/content-gen/plan-365/`, `providers/` = `src/server/content-gen/providers/`, `workers/` = `src/server/queue/workers/`.

## Conclusion

Le code sait produire 5 articles par jour. **Avec les valeurs par défaut, il n'y arrive pas** : la relecture obligatoire bride à 3, la voie API à 2, la porte qualité à 3 publiés et le budget à 10 ou 15 $ par jour. Il faut des décisions de réglage (liste en fin de document), et de nouveaux sujets avant fin février 2027.

| Point                                      | État                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| 1. Drapeau d'allumage                      | **PRÊT**                                                                         |
| 2. Cadence de 5 par jour                   | **PRÊT dans le code, MANQUE en réglages** (4 brides) **et en sujets**            |
| 3. Pas de rafale                           | **PRÊT pour la génération**, ajouté ici, éteint ; **MANQUE pour la publication** |
| 4. Garde-doublon de titre et de slug       | **PRÊT**                                                                         |
| 5. Porte qualité                           | **PRÊT, éteinte par défaut** (effets décrits au § 5)                             |
| 6. Un échec isolé ne bloque pas les autres | **PRÊT**, trou corrigé ici                                                       |
| 7. Plafonds 3 $ / 30 $ / 300 $             | 3 $ par appel : **PRÊT**, ajouté ici ; 30 $ et 300 $ : **MANQUE** (réglages)     |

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

- sans avance : moins de 5 sujets disponibles **dès le 27 février 2027** ;
- avec l'avance maximale de 30 jours : dès le 7 mars 2027.

Ensuite, le rythme retombe à un par jour. Il faut de nouveaux sujets, ou de nouvelles dates.

## 3. Pas de rafale

**PRÊT, génération** : un tick toutes les 15 min (`src/server/queue/queues.ts:2368`), un sujet au plus par tick, et le plafond général du jour s'ouvre progressivement (`workers/content-orchestrator-worker.ts:914`).

**Trou trouvé** : cette courbe suit le plafond général, pas la cadence du plan. À 20 par jour, les 5 places du plan s'ouvrent toutes avant 5 h ; après une panne, 5 sujets partent en un peu plus d'une heure.

**Ajouté ici, éteint** : `CONTENT_PLAN_365_ETALEMENT` (`plan-365/etalement.ts`). À `"true"`, les places s'ouvrent vers 0 h, 4 h 48, 9 h 36, 14 h 24 et 19 h 12, reprises comprises (`plan-365/plan-365.ts:668` et `:746`).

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

**Trou trouvé et corrigé** : si le premier sujet de la liste levait une erreur (création, écart ou reprise), le tick s'arrêtait et retombait sur ce même sujet 15 min plus tard. Tout le plan restait bloqué. Maintenant l'échec est journalisé (`plan365_sujet_en_erreur`) et le sujet suivant part (`plan-365/plan-365.ts:771`, `:794`, `:803`). Si rien n'aboutit, l'erreur remonte comme avant. Une panne de la file, ou une ligne déjà remise en attente, arrête toujours le tick, à la création comme à la reprise.

- Actif dès la mise en ligne, sans drapeau, si le plan tourne.
- Limite : 3 sujets au plus sont essayés par tick (`plan-365/plan-365.ts:90`). Trois sujets neufs de suite en erreur durable bloqueraient encore, avec une alerte.

## 7. Plafonds de coût

| Plafond visé   | État       | Ce que fait le code                                                                                                                                                                                                           |
| -------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3 $ par appel  | **PRÊT**   | Il n'existait que par contenu (`chaine/roles/commun.ts:53`). **Ajouté ici** : un appel Claude dont le coût maximal estimé dépasse 3 $ est refusé avant dépense (`providers/blog-claude.ts:250`)                               |
| 30 $ par jour  | **MANQUE** | Deux plafonds, tous deux à régler : générateur, **15 $** par défaut (`plafonds-console.ts:33`) ; Claude, `blog_claude_daily_cap_usd`, en base, sans défaut à l'appel : absent = appel refusé (`providers/blog-claude.ts:124`) |
| 300 $ par mois | **MANQUE** | `blog_claude_monthly_cap_usd`, en base, absent = appel refusé (`providers/blog-claude.ts:127`). Le plafond global Anthropic, réserve Qualiopi déduite, s'applique en plus                                                     |

- Le mécanisme est prêt : réservation atomique avant chaque appel (`providers/blog-claude-ledger.ts:221-298`), et les bornes de saisie acceptent 30 $ et 300 $ (`providers/blog-claude-plafonds.ts:11-12`).
- Le plafond de 3 $ par appel est nouveau et actif dès la mise en ligne, pour tout texte passant par ce chemin Claude. Les appels chiffrés dans `BRANCHEMENT-CHAINE-2026-12.md` (§ 5.2) réservent moins de 0,40 $ : il ne devrait gêner aucun appel normal. OpenAI et Perplexity n'ont pas ce contrôle par appel.

**Est-ce que 300 $ suffisent pour 5 par jour ?**

- Au coût moyen estimé de 1,6 $ (`BRANCHEMENT-CHAINE-2026-12.md`, § 5.3, non mesuré) : 5 × 30 × 1,6 = **240 $ par mois**. Oui, avec 60 $ de marge partagée avec les autres textes Claude.
- Au pire, à 3 $ par article : 450 $. Les 300 $ s'arrêtent après 100 articles, soit 20 jours.
- Les 30 $ par jour suffisent dans tous les cas : (30 − 2) / 3 = 9 articles.

## Avant d'allumer : décisions à prendre

1. **Relecture** : relire 5 articles par jour, ou allumer la publication automatique du plan (elle exige `CONTENT_PORTE_QUALITE` et la vérification des faits par Claude).
2. **Budgets** : 30 $ par jour (générateur **et** Claude), 300 $ par mois.
3. **Brides** : voie API à 5 et plafond de sécurité de la porte à 5.
4. **Porte de complétude** : allumer `CONTENT_QUALITY_GATE_ENABLED` d'abord.
5. **Étalement** : allumer `CONTENT_PLAN_365_ETALEMENT` en même temps que le plan.
6. **Sujets** : en ajouter avant fin février 2027.
7. **Écart entre publications** : décider s'il en faut un.
