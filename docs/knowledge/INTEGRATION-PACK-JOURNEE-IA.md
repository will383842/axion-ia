# Intégration du pack SEO/GEO « Journée IA » (25/11/2026, remplace celui du 10/11) au RAG / knowledge

Statut : décision prise le 2026-11-11, import en **brouillons** uniquement. Rien n'est publié.
Source : dépôt `axion-brand`, branche `rag-journee-ia-pack-2026-11-11`, dossier `impl/rag-journee-ia/`.
Copie de travail versionnée ici : `docs/knowledge/pack-journee-ia-2026-11-25/` (le pack du 10/11 est conservé à côté, pour mémoire).

## Décision

| Contenu du pack                                          | Lignes | Devenir                                                                                                                         |
| -------------------------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------- |
| Questions/réponses GEO (`faq_knowledge`)                 |     53 | **Importées en brouillon** (type `faq`, statut `draft`, audience `team`, confidentialité `internal`), sauf rejet de la doctrine |
| Expressions SEO/GEO (`search_query`)                     |    623 | **Hors RAG.** Référentiel éditorial (CSV/JSONL versionnés). Ce sont des hypothèses de recherche, jamais des faits servis        |
| Intentions de page (`page_intent`)                       |     20 | Hors RAG : feuille de route éditoriale                                                                                          |
| Sources (`source`)                                       |     18 | Hors RAG : renvoyées dans la note de relecture de chaque fiche (champ `source`)                                                 |
| Décisions éditoriales (`editorial_decision`)             |     10 | Hors RAG. D02 contredit les décisions de Williams : **écartée**. D03 **révisée le 26/11/2026** (voir ci-dessous)                |
| 1 320 anciennes lignes d'archive (onglet `Archive_2026`) |  1 320 | **Non importées** : non validées, absentes du JSONL                                                                             |

### Pourquoi

- Une fiche de la base peut être servie au chatbot et à `/connaissances` dès qu'elle est publiée. Les 53 réponses sont des
  **brouillons rédigés par IA**, marqués « À valider / ne pas publier automatiquement » : elles restent donc en `draft`,
  en audience `team` / confidentialité `internal`. Les recherches du chatbot ne lisent que `published` (et `deprecated`) :
  aucun changement de comportement du chatbot.
- Les 623 expressions n'ont ni volume, ni difficulté, ni vérification de SERP (« À mesurer »). Les injecter dans le RAG
  ferait réciter des hypothèses comme des faits. Elles servent à la rédaction, pas à la réponse.
- Les 26 fiches « Exemple de piste » (`GEO-034` à `GEO-063`, moins les fiches retirées) sont des scénarios « non constatés » à gabarit identique : importées pour relecture,
  jamais à publier telles quelles (risque de contenu mince, décision D06 du pack).
- Aucune migration Prisma : le schéma existant (`KnowledgeEntry`, `KnowledgeTranslation`, `KbStatus`, `KbAudience`) suffit.
  La provenance (source, date, garde de publication, page cible) est écrite dans `briefMarkdown`.

## Contradictions et garde-fous

| Sujet                          | Pack                                              | Décision retenue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prix / remise (D02)            | « remise à 990 € contre tournage » vs prix unique | Seul prix affiché : **Journée IA 1 490 € HT**, aucune remise. D02 écartée, tout autre montant rejeté                                                                                                                                                                                                                                                                                                                                                                                                  |
| Garantie / remboursement (D03) | garantie ou remboursement sous un seuil de gains  | **Révisée le 26/11/2026, seuil aligné le 11/12/2026 : remboursement autorisé pour le chatbot, texte encadré.** Une seule fiche (GEO-009) : moins de 10 000 € HT de gains identifiés par an dans le rapport (jamais un gain obtenu), journée remboursée intégralement sur demande écrite (règle de l'affiche, `REGLE_REMBOURSEMENT`). Rejetés : tout multiple du prix (« 3 fois », « 5 fois »), « 4 470 € » (ancien seuil), « 1 490 € x 3 », tout autre montant, « sans discussion », « gain garanti » |
| Rendez-vous gratuit (GEO-008)  | « échange gratuit facultatif »                    | Échange gratuit, sans durée annoncée (décision du 10/12)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Cas clients (GEO-033)          | « cas clients réels avec autorisation »           | Retirée du pack du 25/11 (fausse preuve sociale) : 0 rejet sur ce pack                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Tour France IA                 | —                                                 | Exclu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Le script rejette en plus de la doctrine de la base (`verifierDoctrineTraduction`) : tout montant en € / euros / EUR autre que 1 490
(espace, espace insécable ou fine acceptés, `,00` toléré) ; 1 490 sans « HT » juste après ; « TTC » ; les montants en `k€` ; un nombre sans
devise suivi de « HT » ; « réduction », « rabais », « offert » ; le mot « remise » ; « Grenoble » ; « Will » (seul) ; « Aucun gain garanti » ;
toute promesse de gain ou de remboursement **sauf le remboursement encadré de D03** (10 000 € HT de gains identifiés par an, demande écrite) ; « Tour France IA ».

**Faux rejets possibles, sans danger** (la fiche reste simplement à relire) : « remise du rapport » (le mot « remise » est refusé quel que soit son sens) et
« will » anglais (verbe ou nom commun). Mieux vaut un faux rejet qu'une remise ou un « Will » publiés.

## À préciser avant toute publication

- `GEO-006` parle d'une prestation « sur devis » : le devis ne concerne que la **mise en place ultérieure**.
  Le prix de la Journée IA est unique : **1 490 € HT**. À préciser dans la réponse avant publication.
- `GEO-034` à `GEO-063` : titres à reformuler (scénarios « non constatés » à gabarit identique, titres artificiels).
- Les fiches dont le statut contient « non constaté », « à vérifier » ou « juridique » (GEO-034 à 063, GEO-028, GEO-029 notamment) portent en tête de la note de
  relecture : « NON VÉRIFIÉ — scénario ou point juridique à confirmer ». Leur `factual_check` (« Donnée réelle ou exemple explicite »)
  n'est volontairement **pas** repris : il ne valait rien pour elles.

## Chiffres non sourcés à vérifier à la relecture

`GEO-003` (audit de 2 à 4 h), `GEO-005` (rapport sous 10 jours ouvrés), `GEO-018` (attestations) viennent du document
d'offre interne `INT-03` : exacts selon le pack, à confirmer avant publication.

## Mise en œuvre

- `src/lib/knowledge/pack-journee-ia.ts` : tri, doctrine, mapping, anti-doublon (Jaccard sur trigrammes, seuil 0,8, signalement
  sans rejet — reprise de l'esprit de `Controle_Doublons.py`).
- `scripts/import-knowledge-pack-journee-ia.ts` : **dry-run par défaut** (aucune écriture ; sans `--avec-base`, aucune lecture non plus).
  Décision (25/11) : le pack du 25/11 **remplace** celui du 10/11. `--commit` crée les fiches absentes et **met à jour** celles dont le
  slug stable `pack-journee-ia-<id>` existe déjà (contenu, titre, métadonnées, remise en brouillon) ; rien n'est jamais supprimé.
  `--avec-base` (lecture seule, même garde-fou d'hôte) liste les fiches qui seraient mises à jour. La logique d'écriture est
  `importerBrouillons(client, fiches)` (module pur, testée avec un faux client). Le rapport distingue `crees`, `misAJour`
  (+ `slugsMisAJour`), `dejaPresents` (course : fiche créée entre-temps) et « conflit de slug de traduction : fiche non créée »
  (`conflitsSlugTraduction`, lu dans `meta.target` du P2002).
- **Garde-fou** : `--commit` est refusé si `NODE_ENV=production` ou si `DATABASE_URL` ne vise pas localhost, sauf `--confirmer-prod`.
  L'hôte de la base (sans identifiant) est affiché avant toute écriture.
- `src/lib/knowledge/pack-journee-ia.test.ts` : contrat de tri, de doctrine, de non-publication, d'idempotence et de garde-fou.

```bash
pnpm tsx scripts/import-knowledge-pack-journee-ia.ts            # rapport
pnpm tsx scripts/import-knowledge-pack-journee-ia.ts --commit   # base locale uniquement
# --confirmer-prod : réservé à un accord explicite de Williams
```

## Retour arrière

Avant tout `--commit` : rien à défaire. Après : les fiches se retrouvent par le préfixe de slug `pack-journee-ia-` ; les
archiver depuis la console (aucune suppression physique prévue par ce chantier).

## Pack final du 25/11/2026 (décisions du dirigeant)

Fichier : `docs/knowledge/pack-journee-ia-2026-11-25/Base_RAG.jsonl` — 53 fiches `faq_knowledge` (54 moins GEO-016, déjà à la FAQ du site), copiées depuis le
dépôt privé de plans (`journee-ia/pack/pack-corrige.json`, fiches non retirées). Les 9 fiches retirées (GEO-002, 030 à 034, 052,
054, 055) en sont absentes. C'est le fichier par défaut du script d'import.

La porte de doctrine admet désormais, et seulement dans leur contexte : la garantie du site (gains **identifiés** qui
n'atteignent pas 10 000 € HT par an ; aucun autre montant en euros n'est admis pour le remboursement, « 4 470 € » est rejeté) et le seuil de déduction (devis d'au moins 5 000 € HT). Elle rejette en plus toute
mention de frais, de déplacement, d'hébergement, de repas, de km ou d'« Auvergne ». Le lieu se dit « dans vos locaux, partout en
France ».

Essai à sec (aucune base) : `pnpm tsx scripts/import-knowledge-pack-journee-ia.ts`. Import réel : voir la PR.

## D03 révisée le 26/11/2026 : ce que « autorisée pour le chatbot » veut dire

Une seule fiche garantie (GEO-009) est marquée `chatbotAutorise` (champ du rapport d'import, affiché par le script) et porte la mention
« Chatbot : autorisée » dans sa note de relecture (`briefMarkdown`, persistée). Il n'y a **pas de colonne dédiée en base** : la fiche reste importée
en `draft` / `team` / `internal`. Le chatbot ne lit que `published` + `public` : il ne la servira qu'après une **publication humaine** en `public` / `public`.

Règle du « texte exact » : le marquage n'est posé que si la réponse est **identique** au texte de référence (`REPONSE_GARANTIE_CHATBOT`, normalisation des
espaces et apostrophes seulement) : moins de 10 000 € HT de gains identifiés par an dans le rapport, journée remboursée intégralement sur demande écrite, aucun autre montant, aucun délai
chiffré. Tout mot ajouté ou retiré fait perdre le marquage. Par ailleurs le validateur d'import rejette (en plus de la doctrine) : tout autre multiple ou
pourcentage, tout montant, « sans discussion » et ses variantes, « gain garanti », remboursement hors demande écrite, acompte et annulation, délai de rapport chiffré.
Il s'agit d'un filet par motifs, pas d'une preuve : la relecture humaine avant publication reste obligatoire.

GEO-070 à 074 : Bras droit IA (décision du 13/12), texte public = src/content/bras-droit-ia.ts
