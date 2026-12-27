# Dépôt d'un article du plan 365 rédigé hors de l'application

Deux façons de produire un article du plan 365 :

1. **API Claude** (chaîne existante, `CONTENT_PLAN_365`) ;
2. **rédaction hors de l'application** (abonnement Claude de la personne), puis **dépôt** par ce
   script dans la même chaîne de relecture.

> **Chaîne éditoriale allumée (lot L6, éteinte par défaut).** Quand `CONTENT_CHAINE_EDITORIALE`, les
> six rôles `CONTENT_CHAINE_ROLE_*` et le réglage console `chaine_editoriale` sont tous allumés, le
> job déposé naît en `running_qa` (sans fiche de relecture : ni approuvable ni publiable) et le
> dépôt émet la tâche `chaine-relecture` ; le worker relit l'article (R3, R5, R6, R7, porte ; R4
> peut réécrire deux fois au plus, le texte d'avant est gardé), puis passe le job en `needs_review`
> avec sa fiche. **Ce contrat « aucun appel payant » change donc dans ce cas** : la tâche, elle, est
> payante (plafond de 3 $ par contenu). Le script reste gratuit et rapide ; sans émission possible
> (Redis absent), l'article part en relecture humaine comme avant. **Mise en ligne : le worker
> (L6a) doit être déployé AVANT ce script (L6b)** : un worker ancien ne connaît pas le nom de la tâche.

Le dépôt ne fait **aucun appel payant** par défaut (ni génération, ni Voyage ; la seule exception
est l'option explicite `--verifier`, voir plus bas), ne lit **aucun jeton d'abonnement**, **ne
publie rien** et ne met rien en file. Il crée un `ContentGenJob` dans le même
état qu'un article généré en attente : `needs_review` + fiche `ReviewQueue` en attente, visible
dans la console (relecture) avec _Publier_ / _Renvoyer_. La publication exige toujours une
approbation humaine (garde plan 365). Aucune migration.

## Lancer

Depuis le serveur, dans le conteneur **worker** (il porte `src/` et `tsx`) :

```bash
# essai à blanc (par défaut) : contrôle tout, n'écrit rien
docker exec -i <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/deposer.ts --id E01 < article.md

# écriture réelle
docker exec -i <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/deposer.ts --id E01 --ecrire < article.md
```

`--id` est l'identifiant du sujet dans le plan (`E01`, `C035`…). Code de sortie : `0` essai, dépôt
ou vérification réussis, `2` refus (rien d'écrit, rien d'appelé), `3` vérification des faits avec
réserve (le dépôt, lui, est fait), `1` erreur d'usage ou panne.

## Approuver un job déposé (comme le bouton de la console)

```bash
# essai à blanc (par défaut) : contrôle tout, n'écrit rien, ne met rien en file
docker exec <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/approuver.ts --id E01 --par prenom@axion-ia.com

# approbation réelle
docker exec <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/approuver.ts --id E01 --par prenom@axion-ia.com --ecrire
```

`--par` nomme le validateur (e-mail ou identifiant d'un compte administrateur actif, rôle
`super_admin`, `admin` ou `editor`) : il devient `ReviewQueue.reviewedBy`. Le script fait ce que
`approveReview` fait : fiche `pending → approved` (atomique), job `content-publish` mis en file
(tier-1), ligne d'activité. **Il ne publie rien et ne contourne aucune garde** : le worker rejoue
doctrine, plafond du jour et porte qualité. Il refuse si la fiche n'est pas
`pending`, si l'article existe déjà, si le validateur est inconnu ou sans droit, ou si `REDIS_URL` est
absent (la joignabilité de Redis n'est pas testée, comme pour le bouton). Code de sortie : `0` essai ou approbation, `2` refus, `1` erreur.

**Publication après validation humaine** (porte qualité, décision du 2026-12-05) : un contenu
approuvé par un humain passe le point final seulement si la vérification des faits a réussi
(`--verifier` AVANT d'approuver : il pose la preuve `factCheckClaudePasse`), si aucun critère n'est
en échec, si les seuls motifs restants sont des critères jamais écrits au registre, et si la note
reste au-dessus du seuil de blocage. La dérogation est tracée dans `content_quality_verdicts`
(`decide_par`, `motif_derogation`). Sans validation humaine, rien ne change.

## Format du fichier

Un en-tête entre deux lignes `---`, puis le corps en markdown.

```markdown
---
titre: Comment former une équipe à l'IA ?
slug: former-equipe-ia
meta_description: Une méta description de 140 à 160 caractères, avec le bénéfice et le mot-clé.
mot_cle: former équipe ia
meta_titre: Former une équipe à l'IA (facultatif, 49 car. max)
tags: formation, ia
reponse_directe: facultatif ; sinon le 1er paragraphe avant le premier ##
point_cle: facultatif
avis_expert: facultatif ; texte d'un avis, signé « Point de vue d'Axion-IA » (jamais une personne)
---

Réponse directe de 40 à 80 mots, qui contient le mot-clé (1er paragraphe avant le premier `##`).

## Première section

Paragraphes, **gras**, _italique_, [lien](https://exemple.fr), listes `- ` ou `1. `, citations `> `.

### Sous-section

## FAQ

### Une question ?

Réponse en texte (40 à 55 mots conseillés).

### Une autre question ?

Réponse.

## Sources

- [INSEE — titre](https://www.insee.fr/…)
- [DARES — titre](https://dares.travail-emploi.gouv.fr/…)
```

Règles :

- **Obligatoires** : `titre`, `slug` (minuscules, chiffres, tirets), `meta_description`, `mot_cle`,
  une réponse directe, au moins une section `## …`. Clés d'en-tête acceptées sans accent ni
  majuscule (`mot-clé` = `mot_cle`) ; toute autre clé est refusée.
- **Titre** : le titre publié est celui du **plan** (comme à la génération) ; un titre différent
  dans le fichier est remplacé et signalé.
- `## FAQ` (ou `## Questions fréquentes`) : une `### Question` par entrée, réponse en dessous.
  `## Sources` : liens `http(s)` seulement. Ces deux sections ne vont pas dans le corps ; les
  sources sont posées en section « Sources » comme à la génération.
- **Tableaux** : syntaxe markdown à barres (`| A | B |`, ligne `| --- | --- |`, puis les lignes) →
  vrai `<table>` (`thead`/`tbody`), comme un article généré ; l'alignement `:--:` est ignoré. Une
  ligne à barres sans ligne de séparation reste du texte. Les cellules acceptent gras, liens, code.
- **Apports originaux** (critère B07 de la porte) : `<!--apport:B-->…<!--/apport-->`, type `A`
  (exemple), `B` (chiffre sourcé, lien externe + année), `C` (angle PME française) ou `D`. Même
  grammaire que la génération (`porte-qualite/apports.ts`, casse et espaces libres), seul HTML brut
  accepté. La porte les lit ; ils sont **retirés avant stockage** : jamais dans `bodyHtml`,
  `bodyText`, la FAQ, ni à l'écran. Le texte entre les marqueurs reste dans l'article. Sans
  marqueur, B07 reste en défaut, comme à la génération (aucun critère modifié).
- **Encadrés** : `> [!retenir]` (« À retenir »), `> [!bref]` (« En bref »), `> [!exemple]`
  (« Exemple illustratif »), puis le contenu en lignes `> …` (paragraphes, listes ; une ligne `>`
  vide entre un paragraphe et une liste, comme dans le corps). Rendus en
  `<aside class="callout callout-info ax-encadre ax-retenir"><p class="callout-label">…</p>…</aside>`,
  exactement le balisage de la consigne de génération (`ENCADRES_LISIBILITE`) : la barrière de
  lisibilité les compte (`mesurerLisibiliteV2`) et l'assainissement les laisse intacts. Une
  citation `> …` ordinaire reste un `<blockquote>`. Un encadré peut précéder la réponse directe.
- Pas de `<h1>` : le titre est rendu par la page. HTML brut échappé ; le HTML final est assaini
  comme toute sortie du générateur.
- Conseils signalés en avertissement (sans refuser) : méta 140-160 caractères, réponse directe
  40-80 mots, FAQ de 4 questions ou plus, au moins une source.

## Contrôles (gratuits, les mêmes que la génération)

Refus (rien n'est écrit) : sujet inconnu ; clé `plan365:v1:<id>` déjà prise (**jamais deux fois**,
même annulée) ; format invalide ; sujet écarté par le pré-contrôle du plan (règles de marque,
interdits, doublon publié) ; slug déjà publié ; **interdits de publication** sur toute la surface
(titre, méta, slug, réponse, FAQ, corps…) ; doublon de titre avec un job récent.

Déposé avec **barrières de relecture** (visibles à l'écran) : section manquante, texte trop court
(< 850 mots), accroche trop proche d'un article publié, structure H2/H3 trop proche, soft-404.
Notes SEO, lisibilité, qualité calculées par les mêmes fonctions ; **verdict de la porte qualité**
consigné dans `content_quality_verdicts` (mode « ombre », comme en observation).

## Parité avec un article généré (publication depuis la console)

Ce que le dépôt pose, pour que le job se publie depuis la console comme un job généré :

| Élément                                                                               | Dépôt                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Titre, méta titre (49 car.), méta description, slug, tags, réponse directe, point clé | repris du fichier (titre du plan imposé)                                                                                                                                                                                                                                                               |
| FAQ (`faq` → `Article.faqJson`, base du JSON-LD FAQPage de la page)                   | `## FAQ`, avertissement sous 4 questions et si la FAQ n'est pas valide au sens de la complétude                                                                                                                                                                                                        |
| Avis d'expert (`expertQuote`)                                                         | `avis_expert:`, signature de la marque posée par la banque (`buildExpertQuote`)                                                                                                                                                                                                                        |
| Liens internes                                                                        | injection `injectInternalLinks` du générateur (catalogue des pages piliers) sur le titre imposé ; avertissement sous 3 liens distincts (B13) ; les liens `[x](/fr/…)` du fichier sont gardés ; à la publication, `injectDeepArticleLinks` ajoute les liens vers d'autres articles, comme pour tout job |
| Sources / citations                                                                   | section « Sources » posée comme à la génération ; les citations sont relues du corps à la publication                                                                                                                                                                                                  |
| Empreinte de structure (`outlineSimhash`, verdict)                                    | gardée dans la sortie (anti-doublon des articles suivants)                                                                                                                                                                                                                                             |
| Complétude (`validateDataQuality`, drapeau `CONTENT_QUALITY_GATE_ENABLED`)            | calculée dès le dépôt et signalée en avertissement (« complétude : … »)                                                                                                                                                                                                                                |
| Couverture                                                                            | **après l'écriture**, `selectHeroImage` (Unsplash gratuit, jamais d'image générée) est appelé avec l'identifiant du job et pose `heroImage*` dans la sortie ; aucune photo = avertissement, à poser depuis la console. Jamais en essai                                                                 |
| Images dans le corps                                                                  | posées à la publication (`injectBodyImages`), comme tout job                                                                                                                                                                                                                                           |

Volontairement **non posés** : `topicFingerprint` (embedding Voyage, payant), `kbEntryIds` (aucune
base de connaissances n'a servi), `citations` / `selectedExternalLinkIds` (propres au générateur ;
les liens du corps sont relus à la publication). Leur absence est tolérée par la publication.

## Vérification des faits : `--verifier` (appel PAYANT, explicite)

```bash
# à l'écriture : dépose puis vérifie
... deposer.ts --id E01 --ecrire --verifier < article.md
# sur un job DÉJÀ déposé : sans fichier
... deposer.ts --id E01 --verifier
```

Lance `decisionFactCheckClaude`, la vérification de la génération (Claude + recherche web), sur le
texte que le worker envoie lui-même (titre, réponse directe, corps, réponses de la FAQ). La
réservation de coût est celle de la plateforme (`assertPlafondsClaude` : plafonds jour et mois,
réserve Qualiopi, suspension) ; le coût réel est soldé au registre et ajouté à `costUsd` du job.

- **Rien n'est allumé** : si `CONTENT_GEN_FACTCHECK_CLAUDE`, `CONTENT_GEN_BLOG_CLAUDE` et
  `CONTENT_GEN_CLAUDE_TYPES` (avec `blog_from_title`) ne sont pas tous actifs, la commande refuse
  sans rien appeler.
- Refus sans appel : job inconnu, job qui n'est pas un dépôt manuel, job publié ou plus en attente
  de relecture, **preuve déjà présente** (pas de second appel payant), vérification déjà en cours
  (marqueur `verificationDepot.debutLe`, 30 minutes).
- **Verdict enregistré au même endroit que pour un job généré** (`outputJsonRaw`) : preuve
  `factCheckClaudePasse` seulement si la vérification a abouti sans réserve ; `sourcesFactCheck`,
  `coutFactCheckUsd` ; sinon barrière `fact-check-claude` dans `barrieresRelecture`. Une erreur de
  l'appel ou un plafond atteint donne une barrière, jamais une preuve (échec fermé). La fiche de
  relecture porte une note, et le journal du job une ligne.
- En essai à blanc, `--verifier` est ignoré (rien à vérifier avant l'écriture).

## Approbation humaine et point final de la porte (`CONTENT_PORTE_QUALITE`)

Trois sortes d'approbation, que le worker de publication ne traite pas pareil. Porte éteinte
(`CONTENT_PORTE_QUALITE` différent de `true`), `appliquerPointFinal` ne fait rien dans les trois cas.

**1. Approbation ordinaire** (bouton de la console, `approuver.ts`, « malgré les réserves », « malgré
le score »). Le point final est joué et **peut retenir** l'article. `appliquerPointFinal` reçoit
`reviewedBy` (`validePar`) et rejoue `evaluerPorte` sur la sortie persistée ; la décision unique
(`porte-qualite/decision-unique.ts`) tranche : seul le **fond** retient, un défaut de forme est noté
sur la fiche et l'article passe. Retiennent aussi : sortie inexploitable, verdict impossible à
enregistrer, réglages de la porte illisibles, erreur de la porte. Le coupe-circuit de la porte et le
plafond de sécurité du jour reportent. Avec un validateur, le point final n'exige ni preuve de
vérification des faits, ni contrôle de ressemblance par le sens, ni sujet non couvert. Une
dérogation « malgré les réserves » est consignée au verdict.

**2. « Approuver quand même »** (console, rôle qui peut écrire, motif obligatoire). Si le job porte
`forcer` et qu'une personne a approuvé, le worker **ne joue pas** le point final (ni son coupe-circuit,
ni son plafond de sécurité), ni la porte de complétude, ni la quarantaine sur la note de fact-check.
Restent bloquants : prix de la maison, financement, certification, texte caché, interdits de
publication, fait démenti (refusé par le bouton), adresse déjà prise et, pour un sujet du plan,
doublon (la fiche revient « à relire »), job en quarantaine critique.

**3. « Publier quand même »** (case cochée, super_admin seulement). Comme le 2, et tous les refus de
**contenu** deviennent des avertissements : interdits et points ci-dessus, faits contredits ou
démentis, quarantaine, adresse prise (adresse numérotée, de `-2` à `-20`), doublon. Le worker ne
l'honore que si la trace est en base (`derogationEnBase` : note de la fiche et journal d'activité de
la même personne, au même instant, sur le même texte).

Dans les trois cas restent en vigueur : le coupe-circuit général du worker et le plafond de
publications du jour (report), l'annulation ou la relance du job, un texte modifié pendant les
contrôles, une régénération d'article refusée. La fenêtre horaire 8 h-22 h ne s'applique pas à un
article approuvé par une personne.

La console refuse d'avance une approbation ordinaire que le worker retiendrait (porte jouée à blanc,
seuil de note, fait démenti, réécriture en cours). `approuver.ts` contrôle le seuil de note, le fait
démenti et les refus de prix, financement, certification et texte caché, mais ne joue pas la porte à
blanc.

## Réparer un job déjà déposé (B07 apports, B05 intention)

Avant le correctif de décembre 2026, le dépôt retirait les marqueurs `<!--apport:X-->` du corps
sans garder les apports (B07 « Aucun apport original marqué » au point final) et personne ne
déclarait l'intention au registre (B05 « Intention absente du registre »). Désormais :

- le dépôt et la génération posent `apportsMarques` dans la sortie du job (jamais dans le HTML
  publié) ; la porte les relit, et ne les compte que si le corps les contient (texte et liens) ;
- le dépôt (`--ecrire`) et la chaîne déclarent l'intention au registre (`reservee` pour ce job ;
  `couverte` si la carte des requêtes la sert déjà ; rien d'écrit si un autre contenu la tient :
  la porte refuse toujours le second).

Pour un job déjà déposé, relire le markdown d'origine (essai à blanc par défaut, idempotent) :

```bash
docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/reparer.ts \
  --id E01 [--ecrire] < article.md
```

Sans fichier, seule l'intention (B05) est déclarée. La commande ne change ni le corps, ni le
statut, ni la file de relecture : le job se republie ensuite comme d'habitude (`approuver.ts`).

## Publier malgré les réserves (2026-12-06)

`approuver.ts --id E01 --par will@axion-ia.com --malgre-reserves --motif "…" [--ecrire]` : mêmes règles que le
bouton de la console. Réservé au super_admin ; motif de 30 caractères au moins, consigné au journal d'activité et sur
la fiche ; accepté seulement si la vérification des faits est « avec réserve » (aucune affirmation contredite, une ou
plusieurs non vérifiées). Le marqueur `derogationReserves` est posé dans la sortie du job ; `factCheckClaudePasse`
reste faux. Le worker rejoue toutes les autres gardes.

## Remplacer le texte d'un job déjà déposé (version corrigée)

Pour corriger un article déjà déposé (dépôt manuel, `needs_review`, fiche de relecture en attente)
**sans créer de second job** (même clé `plan365:v1:<id>`) :

```bash
# essai à blanc (par défaut) : mêmes contrôles que le dépôt, n'écrit rien
docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/remplacer.ts \
  --id E02 < article-corrige.md
# remplacement réel
docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/remplacer.ts \
  --id E02 --ecrire < article-corrige.md
# puis, si la vérification des faits est allumée (appel payant, explicite)
docker exec <worker> node_modules/.bin/tsx src/server/content-gen/depot/deposer.ts --id E02 --verifier
```

- **Contrôles gratuits identiques au dépôt** (même code, `preparerDepot`) sur le nouveau texte :
  interdits de publication, format, liens internes, slug (déjà publié), doublon de titre (le job
  lui-même est écarté), barrières de relecture, scores, verdict de la porte (nouvelle ligne en mode
  ombre ; l'ancienne reste).
- **Refus** (code `2`, rien d'écrit) : sujet ou job inconnu, job qui n'est pas un dépôt manuel,
  publié ou plus `needs_review`, plus de fiche de relecture en attente, vérification des faits en
  cours (30 minutes), texte absent ou refusé par les contrôles. L'état est relu **dans la transaction
  d'écriture** : s'il a bougé entre le contrôle et l'écriture, rien n'est écrit.
- **Écrit** : le texte et ses dérivés dans `outputJsonRaw`, les scores du job, une note sur la fiche
  de relecture. **Inchangés** : statut, file, coût, couverture (`heroImage*`), provenance
  (`depotManuel.depotLe`), `chaine`. Aucune publication, aucune migration.
- **Vérification des faits invalidée** : le marqueur `factCheckClaudePasse`, `sourcesFactCheck`,
  `coutFactCheckUsd`, `verificationDepot` et la barrière `fact-check-claude` portaient sur l'ancien
  texte ; ils sont retirés, la vérification se relance sur le nouveau (`deposer.ts --id X --verifier`).
  Sans elle, la publication retombe sur les règles d'un job non vérifié.
- **Historique** : l'ancien texte (titre, méta, slug, réponse, corps, FAQ, tags, avis, apports) est
  ajouté à `outputJsonRaw.textesRemplaces` (avec `remplaceLe`), jamais publié.
- **Apports B07 / intention B05** : réécrits comme `reparer.ts` (`apportsMarques` du nouveau texte,
  intention redéclarée au registre).
- **Idempotente** : le même texte relancé répond « déjà à jour » et n'écrit rien. Le titre publié reste
  celui du plan.
