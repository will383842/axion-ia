# Plan 365 : brancher le plan éditorial sur la file de génération (conception)

- **Statut** : conception et branchement (code livré par la PR #2851), rédigés le 3 décembre 2026. Éteint tant que `CONTENT_PLAN_365` n'est pas `true`.
- **Objet** : `docs/contenu/PLAN-EDITORIAL-365.md` et `docs/contenu/plan-editorial-365.csv` (365 sujets, un par jour à partir du 1er décembre 2026) ne sont lus par aucun code. Ce document décrit le branchement le plus petit et le plus sûr pour qu'**au plus un sujet par jour** entre dans la file de génération existante, avec tout le circuit déjà en place.
- **Les quatre propriétés exigées**, et où chacune est tenue :

| Exigence                                      | Tenue par                                                                                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Éteint par défaut, allumé par `"true"` exact  | `CONTENT_PLAN_365` lu à chaque tick par `plan365Allume(env)` (§ 4.2)                                                                                             |
| Un sujet jamais deux fois                     | clé `plan365:v1:<identifiant>` dans `ContentGenJob.idempotencyKey`, déjà `@unique` en base (§ 6)                                                                 |
| Rattrapage borné à 1 par jour                 | comptage des jobs `plan365:` créés depuis minuit (heure de Paris) + verrou du jour par compare-and-set dans `ContentGenConfig` (§ 6)                             |
| Plafonds de coût respectés, jamais contournés | le sujet consomme une place du **plafond global du jour** de l'orchestrateur, puis passe par le worker de génération et ses plafonds par fournisseur (§ 9)       |
| Sans migration                                | aucune table, aucune colonne, aucune énumération : `ContentGenJob` et `ContentGenConfig` existants                                                               |
| Retour arrière = éteindre                     | retirer `CONTENT_PLAN_365` (ou le passer à autre chose que `"true"`) : plus aucun sujet ne part au tick suivant ; ce qui est déjà en file suit le circuit normal |

---

## 1. Ce qui a été mesuré dans le dépôt (et pas supposé)

1. **Aucun lecteur du plan.** Seule mention du fichier dans du code : un commentaire de `src/server/content-gen/seo/panel-geo/panel-questions.ts`. Rien ne lit le CSV.
2. **Le CSV n'est pas présent dans le conteneur worker.** `Dockerfile.worker` ne copie que `src/`, `prisma/`, `node_modules`, `package.json`, `tsconfig.json`, `public/fonts` ; et `.dockerignore` exclut `docs`. Un worker qui lirait `docs/contenu/plan-editorial-365.csv` au démarrage échouerait en production. **Conséquence de conception : le plan doit entrer dans `src/` sous forme d'un module TypeScript généré, verrouillé par un test de synchronisation avec le CSV** (§ 4.1).
3. **Qualité du CSV** (script de lecture lancé sur la branche, `;`, guillemets gérés) : 365 lignes, 23 colonnes sur chaque ligne, 365 identifiants uniques, 365 jours cibles uniques du 2026-12-01 au 2027-11-30. Question la plus longue : 133 caractères (le générateur `blog_from_title` tronque l'entrée au-delà de 140 : aucun sujet n'est touché). Intentions : `information` 287, `décision` 48, `comparaison` 29. Cible : PME 297, TPE 68. Appel à l'action Journée IA : 38.
4. **La « chaîne éditoriale » (C10) n'est pas la file existante.** `src/server/content-gen/chaine/journee.ts` porte un `lancerJournee(ports)` avec un port `prendreBesoins`, mais **aucun code de production ne l'appelle** (aucun worker, aucun cron). Brancher le plan dessus obligerait à câbler toute la chaîne : ce n'est pas le plus petit branchement. La file réellement en service est **`content-gen`** (BullMQ), alimentée par l'orchestrateur `content-orchestrator` (cron `*/15 * * * *`, `concurrency: 1`) et par l'enfilage direct de la console (`src/server/actions/content-gen/enqueue.ts`, `enqueueDirectGen`).
5. **Le générateur adapté existe déjà** : `blog_from_title` (`src/server/content-gen/generators/blog-from-title.ts`) impose le titre fourni tel quel (`primaryKeyword` = titre). C'est déjà le type prévu par le plan précédent de 40 articles (`plan-editorial-journee-ia-2026-11.md`).

---

## 2. Point de branchement retenu

**Dans le tick de l'orchestrateur, après le kill switch, après le calcul du plafond global du jour et après la reprise du retard, AVANT le retour anticipé « aucune campagne en cours ».**

Fichier : `src/server/queue/workers/content-orchestrator-worker.ts`, fonction `processJob`, juste après le bloc `try { … recovery … }` et avant `const batchSettings = …` (aujourd'hui vers la ligne 900).

Pourquoi là et pas ailleurs :

- le **kill switch** (`readKillSwitchFailSafe`, échec fermé) est déjà lu en tête de `processJob` : s'il est actif, le plan ne part pas ;
- la variable `globalRoom` y est déjà calculée à partir du **plafond global du jour** (`plafondGenerationEffectif`, ramené à 3 par jour tant que la relecture humaine est obligatoire) et de tout ce qui a été consommé aujourd'hui (`countConsumedToday`) : prendre une place dans `globalRoom` revient à **partager** le plafond, pas à en ajouter un ;
- placé avant le retour anticipé, le plan part même quand aucune campagne ne tourne ;
- `concurrency: 1` et le `jobId` fixe du cron garantissent qu'un seul tick s'exécute à la fois (le verrou du jour du § 6 couvre quand même un second worker éventuel).

Ce que le branchement **ne touche pas** : les campagnes, leur échantillonnage, la reprise du retard, les générateurs, la porte qualité, la vérification des faits, le worker de publication (sauf la garde du § 8.3).

---

## 3. Vue d'ensemble

```
CSV (docs/, hors image)  ──script──▶  src/server/content-gen/plan-365/donnees.ts (généré, committé)
                                              │
cron orchestrateur */15 ─▶ processJob ─▶ kill switch ─▶ globalRoom ─▶ reprise du retard
                                              │
                                              ▼
                          tickPlan365(ports, maintenant, globalRoom)     ← NOUVEAU
                            • CONTENT_PLAN_365 === "true" ?
                            • globalRoom ≥ 1 ? file de relecture < 10 ?
                            • déjà un sujet du plan aujourd'hui (Paris) ?  → stop
                            • verrou du jour (compare-and-set)            → stop si perdu
                            • 1er sujet dû, pas encore enfilé, non périmé
                            • pré-contrôles purs (règles de marque, doublon publié)
                            • ContentGenJob (clé plan365:v1:<id>) + queue.add("generate")
                                              │
                                              ▼
                 content-gen-worker : kill switch · KB prête · anti-doublon pré-IA · verrou mot-clé
                 · génération (plafonds par fournisseur) · porte · vérification des faits
                 · doctrine/interdits · statut `needs_review`
                                              │
                                              ▼
                 content-publish-worker : relecture humaine obligatoire (filets existants + garde plan365)
```

Le tick rend **0 place consommée** dans tous les cas d'arrêt ; **1** quand un sujet est enfilé. `globalRoom` est décrémenté de ce retour.

---

## 4. Fichiers et fonctions

### 4.1 Les données du plan dans `src/`

| Fichier                                                        | Rôle                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/contenu/plan-365-vers-ts.mjs` (nouveau)               | Lit le CSV (UTF-8, `;`, guillemets), ne garde que les champs utiles, écrit le module ci-dessous. Échoue si une ligne n'a pas 23 colonnes, si un identifiant ou un jour est en double, ou si une date n'est pas `AAAA-MM-JJ`. Script `.mjs` (pas de Python). |
| `src/server/content-gen/plan-365/donnees.ts` (nouveau, généré) | `export const PLAN_365: ReadonlyArray<SujetPlan365>` + en-tête « FICHIER GÉNÉRÉ, ne pas éditer ». Taille attendue : environ 100 Ko, **worker uniquement** (jamais importé côté client : aucun effet sur le budget de bundle).                               |
| `package.json`                                                 | script `"contenu:plan-365": "node scripts/contenu/plan-365-vers-ts.mjs"`.                                                                                                                                                                                   |

Champs repris (et seulement eux — la « preuve de demande » et les « sources » restent dans `docs/`, elles n'ont rien à faire dans un prompt) :

```ts
// src/server/content-gen/plan-365/types.ts
export type IntentionPlan = "information" | "décision" | "comparaison";
export interface SujetPlan365 {
  readonly n: number; // 1..365
  readonly jourCible: string; // "2026-12-01" (jour civil, heure de Paris)
  readonly id: string; // "E01" | "C035" …  (/^(E\d{2}|C\d{3})$/)
  readonly question: string; // titre imposé
  readonly motCle: string; // mot-clé principal
  readonly intention: IntentionPlan;
  readonly modele: string; // guide, faq, analyse… (conservé, non utilisé au lot 1)
  readonly cta: "diagnostic" | "journee-ia";
  readonly cible: "PME" | "TPE";
  readonly secteurSlug: string | null;
  readonly activiteSlug: string | null;
  readonly titreDate: boolean; // la question porte une date (C086, C106, C244, C300, C328…)
}
```

### 4.2 Le module pur de décision

`src/server/content-gen/plan-365/plan-365.ts` (nouveau, **pur** : aucun import de Prisma, BullMQ, Next ou `process.env` en dehors des paramètres ; ajouté à la liste de `chaine/purete.spec.ts` ou à un test de pureté équivalent).

```ts
export const INTERRUPTEUR_PLAN_365 = "CONTENT_PLAN_365";
export const PREFIXE_CLE_PLAN_365 = "plan365:v1:";
export const CLE_VERROU_JOUR_PLAN_365 = "plan365_dernier_jour"; // clé ContentGenConfig
export const SUJETS_PLAN_PAR_JOUR = 1; // constante, pas un réglage
export const FILE_RELECTURE_MAX_PLAN = 10; // = FILE_RELECTURE_MAX de chaine/journee.ts (réutiliser l'import)
export const PEREMPTION_TITRE_DATE_JOURS = 14;
export const ESSAIS_PAR_TICK_MAX = 3; // sujets écartés avant d'abandonner le tick

export function plan365Allume(env: Readonly<Record<string, string | undefined>>): boolean;
//   env[INTERRUPTEUR_PLAN_365] === "true"  — rien d'autre n'allume (" true", "TRUE", "1" = éteint)

export function cleIdempotencePlan365(id: string): string; // "plan365:v1:E01"
export function jourParis(maintenant: Date): string; // "AAAA-MM-JJ" ; réutiliser dayKeyInParis (src/lib/calendar-grid.ts)

export function sujetsDus(
  plan: ReadonlyArray<SujetPlan365>,
  aujourdhui: string, // jourParis(maintenant)
  dejaEnfiles: ReadonlySet<string>, // identifiants
): ReadonlyArray<SujetPlan365>;
//   jourCible <= aujourdhui, id absent de dejaEnfiles, ordonné par jourCible croissant (puis n) ;
//   un sujet `titreDate` en retard de plus de PEREMPTION_TITRE_DATE_JOURS est exclu (journalisé, jamais écrit).

export type RefusPreControle =
  | { readonly code: "regle_de_marque"; readonly detail: string }
  | { readonly code: "interdit_publication"; readonly detail: string }
  | { readonly code: "doublon_publie"; readonly detail: string };

export function preControleSujet(
  s: SujetPlan365,
  publies: ReadonlyArray<{ readonly titre: string; readonly slug: string }>,
  opts: { readonly financementPublicAutorise: boolean },
): RefusPreControle | null;
//   1. evaluerSujetCible(question) et evaluerSujetCible(motCle) (src/server/content-gen/sujet-cible.ts) :
//      refus BLOQUANT seulement pour les raisons autres que `sans_lien_ia` (ville exclue, grand groupe,
//      ETI, luxe, devenir formateur). `sans_lien_ia` est ignoré : voir § 7.2, mesure.
//   2. detecterInterditsSurface({ question, motCle }, { actualite: false, financementPublicAutorise })
//      (src/lib/contenu/interdits-publication.ts).
//   3. doublon publié : levenshteinSimilarity(question, titre) >= 0.85 (quality/dedup-guard.ts)
//      OU mot-clé principal normalisé contenu en entier dans le slug normalisé.

export function chargeUtilePlan365(s: SujetPlan365): {
  readonly contentType: "blog_from_title";
  readonly targetSearchIntent: "informational" | "commercial_investigation";
  readonly targetAudienceSize: "PME" | "TPE";
  readonly inputPayload: {
    readonly title: string; // = question
    readonly primaryKeyword: string; // = question (contrat de blog_from_title : titre imposé)
    readonly allowKeywordIntent: false;
    readonly plan365: {
      readonly id: string;
      readonly n: number;
      readonly jourCible: string;
      readonly motCle: string;
      readonly cta: string;
      readonly modele: string;
    };
  };
};
//   information → informational ; décision et comparaison → commercial_investigation.
//   `targetSecteur` et `vertical` ne sont PAS posés au lot 1 (cf. § 12, lot 2).

export interface PortsPlan365 {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: () => Date;
  readonly compterEnAttenteRelecture: () => Promise<number>; // ContentGenJob status needs_review
  readonly compterPlanCreesDepuis: (debut: Date) => Promise<number>; // idempotencyKey startsWith PREFIXE, createdAt >= debut, status != cancelled
  readonly identifiantsDejaEnfiles: () => Promise<ReadonlySet<string>>; // toutes les clés PREFIXE (tous statuts)
  readonly prendreVerrouJour: (jour: string) => Promise<boolean>; // compare-and-set, § 6
  readonly articlesPublies: () => Promise<ReadonlyArray<{ titre: string; slug: string }>>;
  readonly ecarter: (s: SujetPlan365, refus: RefusPreControle) => Promise<void>; // job `cancelled`, § 7.3
  readonly enfiler: (s: SujetPlan365) => Promise<"enfile" | "deja_present">;
  readonly journal: (evenement: string, detail: Record<string, unknown>) => void;
}

export type IssueTickPlan365 =
  | "eteint"
  | "pas_de_place"
  | "file_relecture_pleine"
  | "deja_fait_aujourdhui"
  | "verrou_perdu"
  | "rien_a_faire"
  | "enfile"
  | "tous_ecartes";

export async function tickPlan365(
  ports: PortsPlan365,
  plan: ReadonlyArray<SujetPlan365>,
  placesDuJour: number, // globalRoom de l'orchestrateur
): Promise<{
  readonly issue: IssueTickPlan365;
  readonly placesConsommees: 0 | 1;
  readonly id?: string;
}>;
```

Ordre exact de `tickPlan365` (chaque étape sort avec `placesConsommees: 0`, sauf la dernière) :

1. `!plan365Allume(env)` → `eteint` (**aucune** lecture de base).
2. `!(placesDuJour >= 1)` → `pas_de_place` (attrape aussi `NaN`).
3. `compterEnAttenteRelecture() >= FILE_RELECTURE_MAX_PLAN` → `file_relecture_pleine` : on ne produit pas plus vite qu'on ne relit.
4. `compterPlanCreesDepuis(debutJourParis(maintenant)) >= SUJETS_PLAN_PAR_JOUR` → `deja_fait_aujourdhui`.
5. `sujetsDus(...)` vide → `rien_a_faire`.
6. `!prendreVerrouJour(jourParis(maintenant))` → `verrou_perdu`.
7. Pour au plus `ESSAIS_PAR_TICK_MAX` sujets dus, dans l'ordre : `preControleSujet` ; refus → `ecarter` puis suivant ; sinon `enfiler` → `enfile`, `placesConsommees: 1`. Si `enfiler` rend `deja_present` (course perdue sur la contrainte unique), on sort sans consommer.
8. Trois écarts de suite → `tous_ecartes` (le tick suivant reprendra).

⚠️ **Remplacé le 2026-12-05 (règle « aucun sujet perdu », § 9.bis)** : si `enfiler` lève, ou si aucun job n'est créé (`tous_ecartes`, `deja_present`), la place du jour prise est **rendue** (`rendreVerrouJour`, décrément atomique). Pas de rafale pour autant : le compteur du jour reste plafonné à 5 et chaque tick ne tente qu'un sujet.

### 4.3 Les ports réels (entrées-sorties)

`src/server/content-gen/plan-365/plan-365-io.ts` (nouveau) : `creerPortsPlan365(queue: Queue): PortsPlan365`.

- `compterEnAttenteRelecture` : `prisma.contentGenJob.count({ where: { status: "needs_review" } })`.
- `compterPlanCreesDepuis(debut)` : `count({ where: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 }, createdAt: { gte: debut }, status: { not: "cancelled" } } })` — un sujet écarté par pré-contrôle (`cancelled`, aucun appel fournisseur) ne consomme pas le jour.
- `identifiantsDejaEnfiles` : `findMany({ where: { idempotencyKey: { startsWith: PREFIXE } }, select: { idempotencyKey: true } })` → ensemble des identifiants (au plus 365 lignes).
- `prendreVerrouJour(jour)` : § 6.
- `articlesPublies` : `prisma.articleTranslation.findMany({ where: { locale: "fr", article: { status: "published" } }, select: { title: true, slug: true } })` (énumération `PublishStatus` : `draft`, `published`, `archived`).
- `ecarter` : `contentGenJob.create` avec la clé du sujet, `status: "cancelled"`, `errorMessage: "plan365_<code>: <detail>"` tronqué à 500, **aucun** `queue.add`.
- `enfiler` : `contentGenJob.create({ idempotencyKey, contentType, status: "queued", priority: 4, inputPayload, targetLocale: "fr", targetSearchIntent, targetAudienceSize, primaryProvider: "openai", fallbackProvider: "anthropic", createdBy: "plan-365" })` puis `queue.add("generate", { contentGenJobId, contentType, targetSearchIntent, inputPayload }, { jobId: \`gen-${id}\` })`. Une erreur Prisma `P2002`sur`idempotencyKey`rend`deja_present`. Les valeurs `primaryProvider`/`fallbackProvider`sont celles qu'écrit déjà`enqueueDirectGen`: elles ne changent rien au routage réel (le repli Anthropic sur le texte est retiré depuis juillet, cf.`README.md`).

La file passée est celle que l'orchestrateur crée déjà (`getContentGenQueue()`, avec `CONTENT_GEN_JOB_OPTIONS`).

### 4.4 La modification de l'orchestrateur (seule ligne de code existant touchée côté production)

```ts
// content-orchestrator-worker.ts, processJob, après le bloc de reprise du retard :
try {
  const r = await tickPlan365(creerPortsPlan365(getContentGenQueue()), PLAN_365, globalRoom);
  globalRoom = Math.max(0, globalRoom - r.placesConsommees);
  if (r.issue !== "eteint")
    console.log(`[orchestrator] plan365 ${r.issue}${r.id ? ` ${r.id}` : ""}`);
} catch (err) {
  // Échec ouvert pour les CAMPAGNES (le plan ne doit jamais bloquer la production existante),
  // échec fermé pour le PLAN (rien n'est enfilé). Même politique que la reprise du retard.
  console.warn(
    "[orchestrator] plan365 échoué (non bloquant):",
    err instanceof Error ? err.message : err,
  );
}
```

Éteint, la seule différence de comportement de l'orchestrateur est un appel de fonction qui rend `eteint` sans toucher la base.

---

## 5. Ce que le sujet traverse ensuite (rien de nouveau)

Une fois enfilé, le job est un `blog_from_title` comme ceux de la console. Il passe, dans `content-gen-worker.ts` :

1. kill switch (échec fermé) ;
2. base de connaissances prête (`assertKbReady`) ;
3. **anti-doublon pré-IA** `checkDedup` (titre à 85 % de Levenshtein contre les 5 000 derniers jobs sur 90 jours, tous statuts actifs, y compris `queued` et `needs_review`) ;
4. verrou global du mot-clé (Redis, 30 min) ;
5. génération (plafonds par fournisseur, § 9) ;
6. vérification des faits et équipe éditoriale **si leurs interrupteurs sont allumés** (`CONTENT_GEN_FACTCHECK_CLAUDE`, `CONTENT_EQUIPE_EDITORIALE`) : le plan ne les allume pas et ne les contourne pas ;
7. détecteur de motifs interdits, doctrine, empreinte de sujet contre l'historique publié, porte qualité (`porte-qualite-io.ts`, `observerJobPorte`) ;
8. statut final `needs_review` sous relecture obligatoire.

⚠️ **À savoir avant d'allumer** : si la vérification des faits par Claude est éteinte, le plan produit des articles **sans** vérification des faits automatique ; ils restent relus par un humain (§ 8). Le plan contient des sujets qui l'exigent (AI Act, aides Bpifrance, CSE : section « Points à vérifier avant de rédiger » du plan). Décision à prendre par Will : allumer `CONTENT_PLAN_365` seulement une fois la vérification des faits allumée, ou accepter que la relecture humaine la remplace. Ce document recommande la première option.

---

> **Mise à jour 2026-12-05 (décision du propriétaire) : 5 sujets par jour de Paris, et non plus 1.** `SUJETS_PLAN_PAR_JOUR = 5` (constante, pas un réglage). Le verrou du jour devient un **compteur atomique** : une seule instruction SQL (`prendreVerrouJourPlan365(jour, 5)`) incrémente `n` si le jour est le même et que `n < 5`, ou remet `n` à 1 si le jour change ; le verrou de ligne sérialise deux ticks simultanés, donc jamais plus de 5. Une valeur de l'ancien format `{ "jour" }` sans `n` compte pour 1 place déjà prise. Un tick enfile toujours **au plus un** sujet ; l'orchestrateur tourne toutes les 15 minutes. « Jamais deux fois le même sujet » reste porté par la clé `plan365:v1:<id>` (couche 1). Rien d'autre ne change : plafond global du jour, plafonds de coût Claude, file de relecture (`FILE_RELECTURE_MAX = 10`), anti-doublons, publication toujours impossible sans relecture humaine. Les mentions « un par jour » plus bas décrivent l'état d'origine.
>
> - **Plafond global du jour (inchangé) : il borne le plan, pas la constante.** Sous relecture obligatoire, `plafondGenerationEffectif` limite l'orchestrateur à `ARTICLES_MAX_JOUR_DEFAUT = 3` créations par jour, lissées sur la journée (anti-rafale), **partagées avec les campagnes**. Le plan consomme `globalRoom` à chaque sujet : tant que ce plafond reste à 3, **le plan ne sortira pas plus de 3 articles par jour, quelle que soit la constante à 5** (et moins s'il y a des campagnes ce jour-là). Atteindre 5 demande de changer la constante `ARTICLES_MAX_JOUR_DEFAUT` (`relecture-obligatoire.ts`) dans une PR : décision distincte, non prise ici. À 3 par jour : ~0,9 $/jour de rédaction, ~9 $/jour au plafond théorique (la voie Claude est de toute façon bornée par son plafond jour), et la file de relecture bloque au bout de ~4 jours.
> - **File de relecture : bloque à 10.** Le tick refuse d'enfiler dès que 10 contenus sont en `needs_review` (`file_relecture_pleine`). À 5 par jour sans relecture, la file bloque le plan au bout de **2 jours** (10 articles) ; elle accepte donc au plus 10 articles en attente (un peu plus si des jobs déjà en file de génération, pas encore `needs_review`, y arrivent ensuite).
> - **Coût estimé par article (d'après le code)** : le générateur `blog_from_title` borne sa boucle à `BUDGET_CAP_USD = 0.3 $` ; la chaîne Claude plafonne un contenu à `PLAFOND_COUT_CONTENU_USD = 3 $` (réécritures comprises, plafonds par rôle dans `chaine/roles/commun.ts`). Ordre de grandeur : ~0,3 $ pour la rédaction, jusqu'à 3 $ au plafond avec juge, porte et vérification des faits. À 5 par jour : jusqu'à ~1,5 $/jour de rédaction, **15 $/jour au plafond théorique** ; les plafonds Claude par jour/mois (`blog_claude_daily_cap_usd`, `blog_claude_monthly_cap_usd`) et les plafonds mensuels par fournisseur restent les juges, inchangés.
> - **`CONTENT_GEN_FACTCHECK_CLAUDE`** : il n'était **pas** réglable par `coolify-drapeau.yml` ; il l'est désormais (cible `les-deux` : le site le lit aussi, dans l'approbation en lot ; valeurs `true|false`, éteint par défaut). Il n'allume rien : il n'agit de toute façon qu'avec `CONTENT_GEN_BLOG_CLAUDE=true` et un type dans `CONTENT_GEN_CLAUDE_TYPES`, qui ne se posent pas par ce workflow.

## 6. Idempotence : trois couches, aucune migration

| Couche | Mécanisme                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Ce qu'elle empêche                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1      | `ContentGenJob.idempotencyKey = "plan365:v1:<id>"`. La colonne est déjà `@unique`. La clé ne dépend **ni de l'heure ni du jour** (contrairement à `enqueueDirectGen`, qui hache un créneau de 60 s).                                                                                                                                                                                                                                                                                                     | Un sujet enfilé deux fois, quel que soit le nombre de ticks, de workers ou de redémarrages.      |
| 2      | Comptage des jobs `plan365:` non annulés créés depuis minuit, heure de Paris (`debutJourParis`, déjà écrit dans `src/server/qualiopi/emargement/remise-lien.ts` : le factoriser ou le réimporter).                                                                                                                                                                                                                                                                                                       | Deux sujets le même jour, y compris en rattrapage.                                               |
| 3      | Verrou du jour par compare-and-set (pris après la lecture des articles publiés) sur une ligne `ContentGenConfig` (clé `plan365_dernier_jour`, valeur `{ "jour": "AAAA-MM-JJ", "n": <places prises> }`) : `upsert` de création si absente (valeur `{ "jour": "" }`, une collision de clé unique est ignorée), puis une mise à jour de la ligne de cette clé, conditionnée par `IS DISTINCT FROM` sur le jour (vraie aussi pour une valeur sans clé `jour`). Le verrou est pris si une ligne est modifiée. | La course entre deux ticks simultanés (deux workers lancés par erreur) entre les couches 2 et 1. |

Le **rattrapage** découle de la sélection : chaque jour, on prend le **plus ancien** sujet dû non enfilé. Si la production a été éteinte dix jours, elle reprend au sujet du premier jour manqué, un par jour : le retard ne se résorbe jamais en rafale, il se décale. Les sujets à titre daté trop en retard sont sautés (§ 4.2, `PEREMPTION_TITRE_DATE_JOURS`).

Remettre un sujet en jeu (après un écart ou un échec) = **supprimer à la main sa ligne `ContentGenJob`** (clé `plan365:v1:<id>`). Rien ne le fait automatiquement : c'est le prix de « jamais deux fois ». Un job `failed` par le worker reste dans la reprise du retard existante (`drainFailedJobs`), qui le relance sous le même plafond global.

Le préfixe porte une version (`v1`) : une refonte du plan (nouveau CSV) qui réutiliserait les mêmes identifiants pour d'autres sujets passerait à `v2`, sans jamais confondre les deux.

---

## 7. Doublons

### 7.1 Doublons à l'intérieur du plan

Vérifiés sur le CSV : identifiants et jours uniques (365/365). Le plan affirme aussi que questions et mots-clés principaux sont uniques ; le test du § 10 le verrouille.

### 7.2 Doublons avec le blog déjà publié : ce qui a été mesuré

Le site de production n'était pas joignable depuis l'environnement de cette session ; la comparaison a donc porté sur **l'instantané du dépôt**, `src/content/og-blog-manifest.ts` (134 slugs publiés, presque tous des pages par ville). Méthode : mots significatifs du mot-clé principal de chaque sujet contre les mots de chaque slug (au moins deux mots communs couvrant au moins 75 % du plus court).

- **Un seul recoupement** : C256 (« prompt définition ») et le slug `definition-prompt-engineering-audit-entreprise-sarcelles`. Intention voisine mais pas identique (définition générale contre page ville) : à garder, le pré-contrôle du § 4.2 ne le bloquera pas (le mot-clé entier n'est pas dans le slug), et l'empreinte de sujet du worker tranchera à la génération.
- **Les articles en base ne sont pas dans le dépôt** (`Article` / `ArticleTranslation`). C'est pourquoi le pré-contrôle lit la base au moment d'enfiler (port `articlesPublies`) au lieu de se fier à une liste figée.
- **Limite connue de la garde du worker** : `checkDedup` compare aux **jobs** de génération des 90 derniers jours, pas aux articles écrits à la main ni aux jobs plus anciens. Le pré-contrôle ajoute la comparaison aux articles publiés ; l'empreinte de sujet (`dedup/topic-fingerprint.ts`) et l'anti-doublon du générateur couvrent l'historique publié portant une empreinte. Et `checkDedup` est **ouvert en cas d'erreur de base** (« V0 transitoire ») : le pré-contrôle, lui, sera fermé (une erreur de lecture = rien n'est enfilé ce tick).

Mesures complémentaires sur les 365 lignes, avec les détecteurs du dépôt :

- `evaluerSujetCible` (filtre hors cible) rejette **35 questions** et **62 mots-clés principaux**, tous pour `sans_lien_ia` (24 sujets rejetés sur les deux, par exemple « optimisation des tournées », « mémoire client départ commercial »). Ce filtre a été écrit pour le vivier automatique de mots-clés, pas pour un plan choisi par Will où l'IA est l'angle de l'article sans être dans le mot-clé. **D'où la règle du § 4.2 : `sans_lien_ia` n'écarte pas un sujet du plan** ; les autres raisons (aucune trouvée sur les 365) restent bloquantes.
- `detecterInterditsSurface` : une seule alerte, `etiquette-tpe-pme` sur C005, dans la colonne « preuve de demande », qui **n'est pas reprise** dans le module généré. Sur les champs repris : aucune alerte. Aucune ville exclue par les règles de marque dans aucun champ.

### 7.3 Que devient un sujet écarté

Il reçoit une ligne `ContentGenJob` `cancelled` (aucun appel fournisseur, aucune file BullMQ), avec `errorMessage = "plan365_<code>: <détail>"`. Il apparaît donc dans la console des jobs, n'est jamais retenté, et ne consomme ni le jour ni le plafond (`countConsumedToday` exclut `cancelled`).

---

## 8. Ce qui interdit la publication sans relecture humaine

### 8.1 Les filets existants (lus dans le code)

Dans `src/server/queue/workers/content-publish-worker.ts`, avant toute insertion d'article, un contenu **sans** `reviewedBy` (approbation posée par la console) est renvoyé en `needs_review` dans chacun de ces cas :

| Filet                      | Condition                                                                                                                     | `errorMessage`                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Relecture obligatoire (C2) | `relectureObligatoire(policies)` : vrai tant que `policies.publicationSansRelectureAutorisee !== true` (absent = obligatoire) | `relecture_humaine_obligatoire` |
| Journée IA                 | le contenu parle de la Journée IA (nom, lien, prix, garantie, campagne) — **quelle que soit** la politique                    | `relecture_humaine_journee_ia`  |
| Vérification des faits     | fact-check Claude demandé et non passé                                                                                        | `fact_check_claude_non_passe`   |
| Contrôle des cas           | contrôle des études de cas non passé                                                                                          | `controle_cas_non_passe`        |
| Porte qualité              | verdict de porte défavorable                                                                                                  | code de la porte                |

Et la règle pure qui les commande est `src/server/content-gen/quality/relecture-obligatoire.ts` : `autoPublicationBlogActive` exige **à la fois** `publicationSansRelectureAutorisee === true` et `factoryAutoPublishAllBlogTypes === true`. Un contenu jamais relu naît de plus `tier_2_noindex_follow` (`tierNaissancePublication`). La « publication automatique par type » de la chaîne (`chaine/publication-auto.ts`) n'est branchée nulle part.

### 8.2 Le trou

Le seul verrou général est **une case de la console** (« Contenu → Règles de publication »). Si quelqu'un la coche un jour pour un autre besoin, les articles du plan partiraient sans relecture, sauf les 38 sujets Journée IA (et encore : seulement si l'article mentionne effectivement l'offre).

### 8.3 La garde ajoutée (petite, recommandée)

Dans `content-publish-worker.ts`, à côté du filet « relecture obligatoire » : si `inputPayload.plan365` est présent et `reviewedBy` absent → `needs_review`, `errorMessage: "relecture_humaine_plan_365"`, **quelle que soit** la politique. Règle pure ajoutée à `relecture-obligatoire.ts` :

```ts
export function relectureExigeeParOrigine(inputPayload: unknown): boolean; // vrai si un objet `plan365` est présent
```

La règle « publication sans relecture » pour le plan ne pourra alors changer que par une PR, pas par une case (cf. § 8.4 : le réglage dédié `CONTENT_PLAN_365_PUBLICATION_AUTO` introduit par la décision du 2026-12-05). **Cette garde doit être en ligne avant le premier allumage** (§ 11).

### 8.4 Publication automatique sous double condition (décision du propriétaire, 2026-12-05) — ⛔ ANNULÉE LE SOIR MÊME

> **Annulée par la décision de Will du 2026-12-05 (soir, « OUI A »).** Aucun article, plan 365 compris, ne se publie sans la validation explicite d'une personne : le worker de publication exige un `reviewedBy` réel (compte admin actif, approbation postérieure à la dernière version du contenu). `CONTENT_PLAN_365_PUBLICATION_AUTO` est lu mais **n'a plus aucun effet**, et la case `publicationSansRelectureAutorisee` non plus. Le texte ci-dessous est conservé comme historique : il ne décrit plus le comportement. Voir `src/server/content-gen/quality/validation-humaine.ts` et son test d'énumération.

Les § 8.2 et 8.3 interdisent toute publication du plan sans humain. Décision du propriétaire : un article du plan 365 (généré par l'API, ou déposé après rédaction hors application) se publie **automatiquement seulement si la vérification des faits ET la porte qualité réussissent toutes les deux** ; sinon il attend sa décision (`needs_review`).

**Réglage dédié : `CONTENT_PLAN_365_PUBLICATION_AUTO`**, ÉTEINT par défaut, vaut « true » exact (toute autre valeur = éteint). Il se pose par `coolify-drapeau.yml` (`true|false`, cible **worker** seulement : lu par les workers de génération, de boucle qualité et de publication). Il ne vaut **que** pour l'origine `plan365` (`inputPayload.plan365`) : aucun autre contenu n'est ouvert, et la case « publication sans relecture » (`publicationSansRelectureAutorisee`) ne libère toujours pas le plan.

Publication automatique **seulement si toutes** ces conditions tiennent (règle pure : `src/server/content-gen/plan-365/publication-auto.ts`, échec fermé) :

| Condition                                            | Refus (`errorMessage`, relecture humaine)                                                                                                                                                           |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Origine plan 365 + réglage                           | `relecture_humaine_plan_365` (ou `relecture_humaine_obligatoire` si la politique par défaut est en vigueur) : réglage éteint                                                                        |
| Vérification des faits allumée                       | éteinte (drapeaux `CONTENT_GEN_FACTCHECK_CLAUDE`, `CONTENT_GEN_BLOG_CLAUDE`, type dans `CONTENT_GEN_CLAUDE_TYPES`) : relecture                                                                      |
| Verdict de vérification PRÉSENT et réussi            | marqueur `factCheckClaudePasse` absent (absent, en erreur, partiel, phrases non vérifiées) : `fact_check_claude_non_passe`                                                                          |
| Une vérification a réellement eu lieu                | aucune affirmation vérifiable dans le texte (`plan365_auto`: `fact_check_rien_verifie`) ou plafond de 30 affirmations atteint, donc suite du texte non vérifiée (`fact_check_tronque`) : relecture  |
| Porte qualité en mode bloquant, aucun critère toléré | `CONTENT_PORTE_QUALITE` éteint : `plan365_auto_porte_eteinte` ; verdict non « publiable » : `plan365_auto_porte_non_publiable` ; motif ou critère hors « ok » : `plan365_auto_porte_critere_tolere` |
| Aucun autre filet                                    | interdits de doctrine, Journée IA, contrôle des cas, doublons, plafonds (B17, plafond du jour) : inchangés, ils s'appliquent après                                                                  |

Où se décide quoi : le worker de génération (et la boucle qualité) ne routent vers « approuvé » que si le réglage, la vérification des faits, l'absence de blocage dur et la note ≥ seuil sont réunis ; le worker de **publication** rejoue tout, puis exige le verdict de la porte rendu par le point final. Un contenu approuvé par un humain (`reviewedBy`) n'est pas concerné.

⚠️ **À savoir avant d'allumer** : il faut allumer **à la fois** `CONTENT_PORTE_QUALITE` et la vérification des faits ; sans eux le plan reste en relecture. Retour arrière : poser `CONTENT_PLAN_365_PUBLICATION_AUTO=false` (aucune migration, rien n'est dépublié). Ce réglage n'est **pas** allumé par la PR qui l'introduit.

---

## 9. Plafonds de coût et argent

- **Aucun plafond nouveau, aucun plafond relevé.** Le sujet du jour **prend une des places** du plafond global de l'orchestrateur (aujourd'hui 3 contenus par jour sous relecture obligatoire, `plafondGenerationEffectif`). Conséquence assumée : quand le plan est allumé, les campagnes disposent d'une place de moins par jour. Le plan passe **avant** les campagnes dans le tick : c'est un choix éditorial (le plan est daté), à valider par Will.
- Le lissage anti-rafale (`computeCampaignTickBudget`) s'applique : en début de journée UTC, `globalRoom` vaut souvent 0, le sujet part plus tard dans la matinée. Le jour du plafond global est le jour UTC ; le jour du plan est le jour de Paris : l'écart d'une à deux heures autour de minuit est sans effet sur le « 1 par jour » (couches 2 et 3 en heure de Paris).
- Le job passe par les **plafonds mensuels par fournisseur** (`assertCostCapAvailable` dans `providers/openai.ts`, `anthropic.ts`, `perplexity.ts`) et, si la voie Claude est allumée, par ses plafonds et sa limite de relectures par jour (`BlogClaudeRefusError`, aucun repli). Plafond atteint = le job échoue ; il n'y a **aucun** chemin de contournement dans le module du plan (il n'appelle aucun fournisseur).
- Ordre de grandeur par article, tiré des constantes du code (dépôt public) : le générateur `blog_from_title` borne sa propre boucle à `BUDGET_CAP_USD = 0.3` ; s'y ajoutent le juge, la porte et, si allumée, la vérification des faits. **Au plus un article du plan par jour, donc au plus 31 par mois** ; le coût réel se lit dans la console après la première semaine (§ 11), il ne se suppose pas.
- Un sujet écarté par pré-contrôle ne coûte rien (aucun appel).

---

## 9.bis Aucun sujet du plan ne passe à la trappe (règle du propriétaire, 2026-12-05)

Un sujet du plan est **toujours** dans l'un de ces états : dû (il partira), en reprise automatique, ou visible dans la console « Plan 365 » (Qualité & coûts) avec sa raison. Jamais silencieux. Aucune migration : `ContentGenJob` (clé `plan365:v1:<id>`, statut, `errorMessage`, `retryCount`) et `ContentGenConfig`.

**Ordre d'un tick** (`tickPlan365`) : éteint → place du jour → file de relecture → déjà 5 aujourd'hui → **reprise prioritaire** (jobs interrompus, plus ancien d'abord) puis sujets dus (plus anciens d'abord) → **budget** → verrou du jour → un seul sujet (repris, sinon enfilé). Un sujet reporté passe donc **devant** ceux du jour, qui se décalent derrière. Jamais plus de 5 par jour de Paris, ni au-delà du plafond global du jour (`globalRoom`).

| Cas                                                                          | Ce qui se passe                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plafond (jour ou mois) atteint **avant**                                     | `budget_insuffisant` : rien n'est enfilé ni repris, aucune place prise. Reste à dépenser = plus strict de {plafond jour − dépense, plafond mois contenu, plafond global − réserve Qualiopi}, comparé à `COUT_ARTICLE_ESTIME_USD` (1,50 $, prudent). Plafond absent ou base illisible : reporté, jamais enfilé à l'aveugle. Hors chemin Claude : non applicable.                                                |
| Plafond atteint **pendant la rédaction** (refus du registre, plafond du job) | Le job passe `failed` (« Plafond du jour… ») : **repris** automatiquement, en priorité, jusqu'à `ESSAIS_REPRISE_PLAN_MAX` = 6 essais.                                                                                                                                                                                                                                                                          |
| Plafond de l'équipe éditoriale pendant l'écriture                            | Le worker met le job `cancelled` (« Équipe éditoriale (plafond) ») : **repris** comme ci-dessus.                                                                                                                                                                                                                                                                                                               |
| Vérification des faits / équipe interrompue par panne ou plafond             | Même chemin : `failed`/`cancelled` avec motif reconnu → repris.                                                                                                                                                                                                                                                                                                                                                |
| Panne API (quota, 429, 5xx, réseau)                                          | `failed` transitoire → repris, 6 essais.                                                                                                                                                                                                                                                                                                                                                                       |
| Échec de cause inconnue                                                      | 2 reprises seulement, puis **bloqué visible**.                                                                                                                                                                                                                                                                                                                                                                 |
| Échec de qualité (« aucun output valide »…)                                  | Pas repris (il se reproduirait à l'identique) : **bloqué visible**, bouton « Remettre en jeu ».                                                                                                                                                                                                                                                                                                                |
| Job `failed` après 6 reprises, ou clos par le balayage des figés             | **Bloqué visible** (« essais épuisés »).                                                                                                                                                                                                                                                                                                                                                                       |
| Kill switch                                                                  | Tick ignoré : rien n'est consommé, les sujets restent dus et partent après la levée. Un job du plan resté figé (kill switch avant écriture, worker arrêté, panne de file) est passé `failed` « Interrompu (job figé) » par le balayage générique (qui ne le remet JAMAIS en file lui-même) puis **repris par la reprise du plan**, sous le verrou du jour et le budget. L'alerte part au premier tick suivant. |
| File de relecture pleine                                                     | `file_relecture_pleine` : rien n'est consommé ; les sujets restent dus, plus anciens d'abord.                                                                                                                                                                                                                                                                                                                  |
| Titre daté périmé (> 14 jours)                                               | Plus enfilé tel quel, mais **visible** (« Titre daté périmé ») avec « Remettre en jeu » : la personne relit le titre, le sujet redevient dû (clé `plan365_remises_en_jeu`).                                                                                                                                                                                                                                    |
| Verrou du jour pris sans job créé (tous écartés, `deja_present`, panne file) | La place est **rendue**.                                                                                                                                                                                                                                                                                                                                                                                       |
| Écarté avant écriture (règle de marque, interdit, doublon publié)            | `cancelled` « plan365\_… » : **visible** avec sa raison ; « Remettre en jeu » le relance malgré le pré-contrôle (décision humaine).                                                                                                                                                                                                                                                                            |
| Doublon refusé par le worker avant l'IA, annulé à la main                    | **Visible** avec sa raison.                                                                                                                                                                                                                                                                                                                                                                                    |

**Les écrans génériques aussi** : « Relancer tous les échecs » exclut les jobs `plan365:` (requête) et le rejeu à l'unité d'un job du plan est refusé : les sujets du plan se remettent en jeu **uniquement** depuis l'écran « Plan 365 » (cadence de 5 par jour, budget). Une remise en jeu depuis cet écran sur un sujet écarté au pré-contrôle est une décision humaine : la raison du refus est affichée à côté du bouton, le pré-contrôle n'est pas rejoué.

**Le drain générique ignore le plan** (`drainFailedJobs` : `NOT idempotencyKey startsWith plan365:v1:`) : la reprise du plan est la seule, pour qu'elle passe devant et respecte les 5 par jour.

**Alerte** (Telegram, tag Monitoring) : dès qu'au moins un sujet est reporté, en reprise, bloqué ou périmé, une alerte par jour de Paris, et une de plus seulement quand le nombre de sujets bloqués ou périmés change (signature `jour|périmés|bloqués` dans la clé `plan365_derniere_alerte`). Elle ne fait jamais échouer le tick.

**Procédure de remise en jeu** : console → Content Gen → « Plan 365 (sujets reportés) » → « Remettre en jeu ». Un job : compteur d'essais remis à zéro, marqueur `[remis en jeu]`, repris au prochain tick sur une place du jour. Un titre périmé : l'identifiant est ajouté à `plan365_remises_en_jeu`. Sans la console : `UPDATE content_gen_jobs SET status='failed', "retryCount"=0, "errorMessage"='[remis en jeu] à la main' WHERE "idempotencyKey"='plan365:v1:<id>';`.

Code : `plan-365/reprise.ts` (pur : diagnostic, budget, signature), `plan-365.ts` (tick), `plan-365-io.ts` (ports), `vue-console.ts` / `vue-console-io.ts` (écran), `actions/content-gen/plan-365.ts`. Tests : `plan-365/__tests__/reprise.spec.ts`, `reprise-io.spec.ts`.

---

## 10. Tests qui doivent rougir avant le code (puis verdir)

Tous en Vitest, ciblables : `npx vitest run src/server/content-gen/plan-365 src/server/content-gen/quality src/server/queue/workers/__tests__/orchestrator-plan-365`.

`src/server/content-gen/plan-365/__tests__/donnees.spec.ts`

1. Le module généré a 365 entrées ; identifiants uniques ; `jourCible` uniques, du 2026-12-01 au 2027-11-30, au format `AAAA-MM-JJ`.
2. **Synchronisation** : relire le CSV de `docs/` dans le test et comparer champ à champ au module ; un CSV modifié sans relancer `pnpm contenu:plan-365` rougit.
3. Questions uniques et mots-clés principaux uniques (normalisés).
4. Aucune question de plus de 140 caractères.
5. `detecterInterditsSurface` ne trouve rien sur `question` et `motCle` de toutes les entrées ; aucune ville exclue par les règles de marque.

`src/server/content-gen/plan-365/__tests__/plan-365.spec.ts`

6. `plan365Allume` : seul `"true"` allume ; `undefined`, `""`, `"TRUE"`, `" true"`, `"1"`, `"yes"` éteignent.
7. Éteint : `tickPlan365` rend `eteint` et **aucun port n'est appelé** (ports espions qui lèvent).
8. `placesDuJour` à 0, à `NaN`, négatif → `pas_de_place`, aucune écriture.
9. File de relecture à 10 → `file_relecture_pleine`.
10. Un sujet du plan déjà créé aujourd'hui (Paris) → `deja_fait_aujourdhui`, même s'il reste dix sujets dus.
11. **Rattrapage** : horloge au 2026-12-10, aucun sujet enfilé → un seul sujet enfilé, celui du 2026-12-01 ; au tick suivant le même jour → `deja_fait_aujourdhui` ; le lendemain → celui du 2026-12-02.
12. Un sujet déjà enfilé (clé présente, tous statuts y compris `cancelled` et `failed`) n'est jamais repris.
13. `enfiler` rend `deja_present` → `placesConsommees: 0`.
14. Verrou perdu → aucun `enfiler`.
15. Bascule de jour en heure de Paris : `2026-12-01T23:30:00Z` appartient au 2 décembre (heure d'hiver) ; `2027-06-30T22:30:00Z` au 1er juillet (heure d'été).
16. Sujet à titre daté en retard de 15 jours → sauté ; de 14 jours → pris.
17. `preControleSujet` : `sans_lien_ia` n'écarte pas ; une ville exclue injectée écarte (`regle_de_marque`) ; un titre publié identique écarte (`doublon_publie`).
18. Trois sujets écartés de suite → `tous_ecartes`, `placesConsommees: 0`, trois appels à `ecarter`, aucun à `enfiler`.
19. `chargeUtilePlan365` : `contentType === "blog_from_title"`, `primaryKeyword === title === question`, intentions mappées, `allowKeywordIntent === false`, aucun champ `targetSecteur`/`vertical`.
20. Pureté : le module n'importe ni `@/lib/prisma`, ni `bullmq`, ni `next`.

`src/server/content-gen/plan-365/__tests__/plan-365-io.spec.ts` (Prisma simulé, comme les autres tests `-io`)

21. La clé écrite est exactement `plan365:v1:<id>` ; une erreur `P2002` rend `deja_present` ; `queue.add` reçoit `jobId: gen-<id du job>`.
22. Le compare-and-set rend `false` quand la valeur porte déjà le jour.

`src/server/content-gen/quality/__tests__/relecture-obligatoire.spec.ts` (existant, à compléter)

23. `relectureExigeeParOrigine({ plan365: {...} })` vrai ; `{}`, `null`, chaîne → faux.

`src/server/queue/workers/__tests__/orchestrator-plan-365.test.ts`

24. Le tick de l'orchestrateur appelle `tickPlan365` **après** la lecture du kill switch et le calcul de `globalRoom`, et décrémente `globalRoom` de `placesConsommees` (sur le modèle de `orchestrator-sequential.test.ts`).
25. Kill switch actif → `tickPlan365` jamais appelé.
26. Une exception dans `tickPlan365` n'empêche pas le traitement des campagnes.

Garde de publication (test du worker de publication, sur le modèle des filets existants)

27. Job `plan365` sans `reviewedBy`, politique `publicationSansRelectureAutorisee: true` et `factoryAutoPublishAllBlogTypes: true` → `needs_review` / `relecture_humaine_plan_365`, aucun article inséré.
28. Même job avec `reviewedBy` → publication normale.

---

## 11. Livraison, allumage, contrôle, retour arrière

### 11.1 Découpage

- **PR A (une seule PR, en brouillon pendant le travail)** : script + module généré + module pur + ports + appel dans l'orchestrateur + garde de publication + tests. Interrupteur **absent** de Coolify : aucun effet en production après fusion.
- La fenêtre app/worker (D8b, `AGENTS.md`) : le tick de l'orchestrateur tourne dans le **worker**, la garde de publication dans le **worker** aussi (`content-publish-worker`). Les deux arrivent donc ensemble. Le champ `plan365` ajouté au `inputPayload` est ignoré par un worker plus ancien. Aucun contrat app↔worker n'est modifié ; la règle « tolérer les deux versions » est respectée par construction.

### 11.2 Allumage (décision de Will)

Préalables : PR A en ligne (vérifier le contenu du worker, pas l'étiquette d'image : `grep -rl "plan365" /app/src` dans le conteneur worker) ; décision prise sur la vérification des faits (§ 5) ; file `needs_review` sous 10.

Allumer : variable `CONTENT_PLAN_365=true` sur le **conteneur worker** dans Coolify, puis redémarrage du worker (la variable est relue à chaque tick, mais le conteneur doit la recevoir).

### 11.3 Contrôle après allumage

Dans l'heure (lecture seule) :

```sql
-- Exactement 0 ou 1 ligne par jour de Paris, jamais 2 :
SELECT ("createdAt" AT TIME ZONE 'Europe/Paris')::date AS jour, count(*) AS nb,
       string_agg("idempotencyKey" || ' ' || status, ', ')
FROM content_gen_jobs
WHERE "idempotencyKey" LIKE 'plan365:%' AND status <> 'cancelled'
GROUP BY 1 ORDER BY 1 DESC;
```

Le verrou du jour : lire, dans `content_gen_config`, les lignes de réglage dont le nom commence par `plan365` (le réglage `plan365_dernier_jour` porte le dernier jour enfilé), avec leur `value` et leur `updatedAt`.

(`content_gen_jobs` et `content_gen_config` sont les noms `@@map` des modèles `ContentGenJob` et `ContentGenConfig`.)

- Journal du worker : une ligne `[orchestrator] plan365 enfile E01` (ou le premier sujet dû), puis `deja_fait_aujourdhui` aux ticks suivants.
- Console : le job apparaît dans la liste des jobs de génération, `blog_from_title`, titre = la question.
- Fin de génération : statut **`needs_review`**, jamais `published` sans approbation. Si un job du plan est `published` sans `reviewedBy`, **éteindre immédiatement** et ouvrir un incident.
- Après sept jours : 7 jobs au plus (moins si la file de relecture était pleine ou le plafond pris) ; coût par job lu dans la console ; nombre de sujets écartés et leurs motifs.

### 11.4 Retour arrière

Retirer `CONTENT_PLAN_365` (ou le mettre à toute autre valeur que `"true"`) et redémarrer le worker : plus rien ne part au tick suivant. Ce qui est déjà en file finit son circuit normal et reste en relecture ; un job en file peut être annulé depuis la console. Rien n'est à défaire en base : les lignes `plan365:` restent comme mémoire de ce qui a été fait, et le verrou du jour est inerte. En urgence, le kill switch global arrête aussi le plan (il est lu avant).

Retour arrière du code (revert de PR A) : sans risque, aucune migration, aucune donnée à reprendre.

---

## 12. Risques connus

| Risque                                                                                                                                  | Effet                                                                            | Parade                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Le générateur ne reçoit que la question : **l'angle unique, la longueur cible, les liens et les sources du plan sont perdus** au lot 1. | Articles plus génériques que le plan ne le prévoit ; plus de refus en relecture. | **Lot 2** (PR séparée, après observation) : un champ `consigneSujet` dans `GeneratorBaseInput`, alimenté par `inputPayload.plan365`, ajouté au prompt de `blog_from_title` ; idem `targetSecteur`/`vertical` après vérification de leur format attendu par `prompt-augmentation.ts`. |
| `primaryKeyword` = la question entière : les contrôles de présence du mot-clé portent sur une phrase.                                   | Score SEO plus bas, boucle de qualité plus longue.                               | Comportement déjà celui de `blog_from_title` pour le plan de 40 articles ; à mesurer sur la première semaine avant le lot 2.                                                                                                                                                         |
| Le plan prend une des 3 places du jour.                                                                                                 | Moins de production de campagne.                                                 | Assumé, signalé à Will ; aucun relèvement de plafond dans cette PR.                                                                                                                                                                                                                  |
| File de relecture saturée.                                                                                                              | Le plan s'arrête seul (`file_relecture_pleine`) et prend du retard.              | Voulu. Le retard se rattrape à 1 par jour, sans rafale.                                                                                                                                                                                                                              |
| Vérification des faits éteinte.                                                                                                         | Chiffres et dates (AI Act, aides) non vérifiés automatiquement.                  | § 5 : allumer d'abord, ou relecture humaine renforcée sur les sujets listés au plan.                                                                                                                                                                                                 |
| CSV corrigé sans régénérer le module.                                                                                                   | Le worker produit l'ancienne version du sujet.                                   | Test de synchronisation n° 2.                                                                                                                                                                                                                                                        |
| Un identifiant réattribué à un autre sujet dans une refonte.                                                                            | Le nouveau sujet serait vu comme déjà fait.                                      | Préfixe versionné `plan365:v1:` ; une refonte passe à `v2`.                                                                                                                                                                                                                          |
| Deux workers démarrés par erreur.                                                                                                       | Deux ticks simultanés.                                                           | Couche 3 (compare-and-set) et couche 1 (contrainte unique).                                                                                                                                                                                                                          |
| La case « publication sans relecture » cochée un jour.                                                                                  | Publication automatique.                                                         | Garde § 8.3, indépendante de la case.                                                                                                                                                                                                                                                |

---

## 13. Hors périmètre (volontairement)

- Brancher la chaîne éditoriale C10 (`lancerJournee`) : quand elle sera câblée, le plan pourra l'alimenter par sa réserve de besoins au lieu de la file `content-gen` ; le module pur se réutilise tel quel, seul le port `enfiler` change.
- Choisir un générateur par modèle d'article (`faq` → `faq_standalone`, `comparatif` → `comparison`, `guide-pilier` → `guide_pilier`) : à évaluer après la première semaine, chaque générateur ayant ses propres contrôles.
- Augmenter la cadence : le plan dit « la cadence n'augmente que si Google, Bing et les assistants IA suivent ». `SUJETS_PLAN_PAR_JOUR` est une constante, pas un réglage de console, précisément pour qu'un changement passe par une PR.
- Écran de console dédié : la liste des jobs existante suffit au lot 1 (filtre sur le titre ou la clé `plan365:`).

L'approbation en lot par note de la console ignore les jobs du plan 365 : seule l'approbation unitaire, par une personne, les publie.

## Naissance indexable de la publication automatique (décision du propriétaire, 2026-12-05, Q2)

Un article d'origine plan 365 publié **automatiquement** (`CONTENT_PLAN_365_PUBLICATION_AUTO`, éteint par défaut) sous la double condition — vérification des faits **et** porte qualité réussies sans critère toléré — naît `tier_1_indexable` (sitemap, IndexNow). C'est le **seul** contenu non relu à naître indexable : tout autre contenu publié sans relecture reste `tier_2_noindex_follow`.

- La preuve est rejouée **côté serveur au moment de publier** (`doubleConditionPlan365Verifiee`, `plan-365/publication-auto.ts`) : marqueur de la sortie générée, drapeaux lus maintenant, verdict de la porte rendu à l'instant. L'entrée du job ne sert qu'à lire l'origine ; aucun champ d'entrée ne porte la preuve.
- `tierNaissancePublication` n'accepte l'indexation sans relecture que sur `doubleConditionPlan365Verifiee === true`.
- Aucune migration, aucun allumage : le réglage reste éteint.
