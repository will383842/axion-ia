# Verdict de relecture F (une passe, 16/12)

## seo/o3 — CORRIGEE

Commit O3 conforme (fichiers autorisés, étape Gate B non bloquante, référence lue sur main, témoin retiré = « page manquante »). Défauts corrigés (373cae989), chacun avec un test qui rougit sans le correctif : les deux témoins d'offre pointaient la candidature spontanée et le configurateur (pages fixes de /fr/carrieres exclues du motif) ; hôte qui commençait seulement par le domaine compté interne ; règle de l'étiquette `seo-reduction-voulue` non testée (fonction pure `verdict`). Reste : aucune `scripts/seo/reference-gabarits.json` sur main (la garde ne compare rien tant qu'un humain ne la commite pas, et ce fichier n'est pas dans la liste autorisée) ; une réduction voulue bloquera les PR suivantes jusqu'à mise à jour de la référence ; l'étiquette ne relance pas la CI (`labeled` absent) ; garde contournable par la PR (pas de CODEOWNERS) ; date du passage en bloquant non notée. Non joué : build, tsc complet, garde contre un vrai serveur, CI.

## seo/o1-r — CORRIGEE

Interrupteur `SEO_ROBOTS_DIFF_ENABLED` éteint sauf `"true"`, présent dans `coolify-drapeau.yml` (worker seulement), R37 et le test des drapeaux ; aucune migration ; dernière version saine gardée sous `seo:robots:dernier`, jamais écrasée sur échec ; 5xx = « illisible », jamais « changé » ; rien au premier passage. Défaut corrigé (47edc1338) : second parseur robots.txt au lieu de `hote/robots-txt.ts` (exigé par la consigne) ; il coupait le groupe sur une ligne inconnue (`Crawl-delay`) entre deux `User-agent`, d'où une adresse du plan bloquée sans alerte (test « ligne inconnue entre deux User-agent ») ; ajouts testés : lignes `Sitemap` comptées dans le diff, requête gardée pour `Disallow: /*?…`. Reste : échantillon plafonné du plan (5 plans enfants, 5 000 adresses) ; recoupement partiel avec `coherence-plan` ; référence remplacée même si l'alerte échoue ; critère de fin à vérifier en prod. Non joué : tsc complet, build, suite entière, CI.

## seo/p-autonomie-6 — CORRIGEE

71a0ac629 conforme : verrou atomique (création unique, P2002, reprise par compare-and-swap sur `updatedAt`), bail de 3 h testé aux bornes, `depuis` illisible = échec fermé, base indisponible = 500 sans verrou, route derrière le jeton, ancienne forme `{semaine}` acceptée, rien de privé. Défaut corrigé (9df237fbe) : la forme `{passage, type}` concluait sans `run_id`, donc un passage repris pouvait libérer le verrou du nouveau détenteur ; `run_id` désormais obligatoire et comparé (3 tests rougissent sans le correctif). Reste : `seo-equipe-api.yml` envoie toujours `{semaine}` sans `run_id` (bascule repoussée après L7) ; bail de 3 h jamais prolongé (une routine > 3 h peut être reprise par le secours : à arbitrer) ; ancienne forme tolérée sans `run_id`. Non joué : tsc complet, build, vraie base Postgres, essai de deux `workflow_dispatch` simultanés.

## seo/p-mesure-4 — CORRIGEE

`SEO_ALERTES_VALEUR_ENABLED` éteint sauf `"true"` (worker, R37) ; alertes de valeur seulement dans `tacheAlertes` sous `CONTENT_PILOTAGE_ALERTES` ; seuils, fenêtre décalée de 3 jours, « SHA a..b », feu « Valeurs » et registre P-ia-8 conformes. Défauts corrigés (b500f2d67), testés (7 tests rougissent avec l'ancien `valeurs.ts`) : détecteur 404 muet en prod (lisait des colonnes que rien n'écrit ; lit désormais la série datée `introuvable_404`, J contre J-7) ; 404 voulues jamais exclues (contexte vide, interrupteur des avis désormais lu) ; fausse alerte sur les totaux `indexe`/`non_indexe` ; fenêtre de 7 jours incomplète qui faisait alerter tous les gabarits ; relevé écrasé par une liste vide en cas d'échec de collecte (sans test dédié). Reste : 404 des sondes non utilisées (aucune source écrite) ; 404 Markdown noindex comptées ; détecteurs dans `alertes/valeurs.ts` et non `detecteurs.ts` (écart à la consigne) ; relecture Opus due au titre de `.github`. Non joué : tsc complet, build, suite entière.

## seo/l7 — CORRIGEE

Échec fermé conforme : aucun appel sans réservation acceptée, refus/erreur réseau/réponse illisible = arrêt, solde final en `if: always()`, réservation ouverte comptée au maximum ; clé d'idempotence rejouée refusée (8eb2bc1c1) ; jeton retiré de l'environnement du CLI ; aucune migration nouvelle. Défauts corrigés (b98f06f26), testés : après le CLI (qui peut écrire dans la copie de travail), `depense.sh` et `verifier-cles.sh` étaient relus depuis le disque avec jeton et secrets Telegram (un script réécrit pouvait inventer une réservation ou lire le jeton) : empreinte prise avant tout CLI, script chargé en mémoire, solde refusé si modifié ; le journal public et le résumé affichaient cumul, budget, coût et plafond : retirés, test qui refuse toute ligne affichée interpolant un montant. Reste (hérité) : un processus laissé en fond par l'agent pourrait lire l'environnement des étapes suivantes. Non joué : tsc complet, build, actionlint, run réel.

## seo/p-autonomie-4 — A REPRENDRE (corrections poussées)

P-autonomie-4 conforme : schéma fermé `extraction-non-fiable/v1` (zod strict, motifs en liste fermée, extrait borné sur une ligne, `non_fiable: true`), lecteurs R6/R11/R12 limités à Read/Grep/Glob, GARDE-FOUS § 4 bis. Point P-autonomie-3 (94ee31871) levé : le job de l'agent n'a plus aucun `uses:` (donc aucune étape « post »), l'étape qui suit l'agent ne tient ni jeton ni secret, rapport/verrou/poussée partent de jobs neufs. Défauts corrigés (2e6358387), testés : rôle `.claude/agents/seo-extracteur.md` jamais commité (ignoré par `.claude/*`, 5 tests rouges hors poste de l'auteur ; exception `.gitignore` + test `git check-ignore`) ; aucun cadre autour du texte des tiers (`encadrerPourPrompt`, balise à identifiant aléatoire, chevrons échappés, 3 tests d'évasion) ; jq lancé après l'agent dans l'étape qui tient les clés des autres comptes chargeait `~/.jq` écrit par l'agent (clé sortie au journal en test) : `HOME=/nonexistent`, `err.txt` plus affiché, résumé en valeurs fermées. **Reste, bloquant avant allumage** : l'agent peut probablement lire les clés des autres comptes (`/proc/<parent>/environ`, Read hors bac à sable) et les pousser dans le contenu d'une branche (la liste blanche contrôle les chemins, pas le contenu) : un job par compte serait le correctif sûr ; coût du passage falsifiable (seul `--max-budget-usd` borne) ; l'extracteur garde Read. Non joué : passage à blanc avec page piégée, tsc, build.

## seo/p-produit-4 — CORRIGEE

Refactor sans changement de comportement : les fichiers de l'adaptateur relaient les modules d'origine (`export *`), valeurs, tables, formes de job et code client inchangés ; plus aucun import statique `@/` hors adaptateur et tests. Défauts corrigés (b35ddddaa), testés : la règle ESLint refusait aussi `@/lib/prisma` et `@/server/queue` autorisés (négation gitignore sous un parent exclu ; motif `regex`) ; sept imports dynamiques `import("@/…")` contournaient la frontière (passés par l'adaptateur, refusés par `no-restricted-syntax`) ; test exigé absent (`frontiere-adaptateur.spec.ts`, joue la vraie configuration ESLint, rouge avec la règle d'origine). Reste : pas d'`adaptateur/axion.ts` ni d'interface typée `AdaptateurSite` (à faire avant P-produit-7) ; imports relatifs vers le reste du site non contrôlés. Non joué : suite seo-pilotage entière (délai), `pnpm lint` complet, tsc, build.

## seo/r10 — FICHE CODÉE (branche neuve, pas de PR)

Partie de pc/seo-k10 ; la fusion de pc/seo-k5 est sans effet (déjà incluse dans pc/seo-k10, « Already up to date »). Commit b14b4d8e7 : analyse pure `site-explorer/titres-descriptions.ts` (absents, longueurs, année passée, bourrage titre/H1, titres micro-gabarit par gabarit de route ; doublons repris des anomalies existantes, orphelines laissées à R9), instantané `seo:titres-descriptions` écrit par le worker d'anomalies sous `CONTENT_PILOTAGE_ALERTES="true"`, détecteur en fin de `detecteurs.ts` (absents/doublons = alerte hebdomadaire, le reste = info), 5 recettes O4 classe B, action K10 `reecrire_titres` par gabarit affichée dans À valider. Aucune migration, aucun nouvel interrupteur. 233 tests ciblés verts, tsc complet vert, Prettier/ESLint verts. **Prérequis absents** : K10 et K5 non fusionnées (#3405, #3404 en brouillon : R10 doit fusionner après elles) ; O6 (mesure du taux de clic à J+28) et P-autonomie-9 (apprentissage) non faites : « 1 recette mesurée J+28 » non atteignable. À relire (Opus) ; non joué : build, données réelles.

Non joué partout : build, passage à blanc, CI. Tests ciblés, Prettier et ESLint verts sur chaque branche ; corrections poussées sur la même branche, aucune PR ouverte.

---

# Passe 2 (seconde relecture indépendante des correctifs de la passe 1, 16/12 au soir)

## seo/o3 — CORRIGEE

Hôte (casse, port, `axion-ia.com.exemple.test`, `@`), JSON-LD (`@graph`, tableaux, JSON invalide) et référence (aucun montant ni trafic) conformes. Corrigé (e989e9b93) : `kill $SERVEUR` ne tuait que pnpm, `next start` restait vivant pendant Playwright (lancé sous `setsid`, arrêt du groupe) ; étape d'artefact sans `continue-on-error`, qui pouvait rougir Gate B pendant la période non bloquante. Test `garde-jsonld-non-bloquante.spec.ts` rouge sans le correctif. Reste : nombre de blocs illisibles non comparé ; `//axion-ia.com/x` non compté (identique base et PR). Non joué : 6 specs `tests/unit/ci` rouges aussi sans la modification (cause non vérifiée), CI.

## seo/o1-r — CORRIGEE

Interrupteur exact, rien sur le réseau sans lui, référence gardée sur échec, Allow à égalité, `$` et `*` conformes. Corrigé (d242ac510) dans le parseur commun : groupe choisi par sous-chaîne (`User-agent: bot` ou vide appliqué à Googlebot ; désormais jeton exact, RFC 9309) ; `%xx` et UTF-8 non normalisés ; corps lu sans borne de temps ni de taille (`corpsBorne`, dernière ligne coupée retirée, sinon `Disallow: /` fantôme). 4 tests rouges sans le correctif. Non joué : `alertes/__tests__` (client Prisma), CI.

## seo/p-produit-4 — CORRIGEE

Frontière, adaptateur, export par défaut (`app/robots`) et absence de cycle conformes. Corrigé (bfe05b88b) : `import(\`@/…\`)`par gabarit et`typeof import("@/…")`contournaient la règle ; deux sélecteurs ajoutés, test rouge sans eux. Reste :`require()`couvert seulement par`no-require-imports`. Non joué : `citabilite/score.spec.ts` ne se termine pas (aussi avant la branche), dossiers dépendant de Prisma.

## seo/p-mesure-4 — CORRIGEE

UTC, jour manquant, plancher avant pourcentage, interrupteur exact, registre ancré conformes. Corrigé (e9a74a83f) : 404 voulues retirées aussi de J-7 (fausse hausse sur une vague nouvelle ; retirées du jour J seulement, limite écrite) ; faux vert restant : collecte en échec écrivait `[]` (rend `null`, rien écrit ; test dédié ajouté) ; erreurs de types qui auraient rougi Gate A (`CleDomaine` sans `"valeurs"`, `exactOptionalPropertyTypes`). tsc complet vert. Reste : slash final de `/fr/galerie/?…`. Non joué : pre-pr, build.

## seo/l7 — CORRIGEE

Empreinte avant tout CLI, exécution depuis la copie en mémoire (pas de `source`), aucun montant au journal, solde `always()` sans double comptage : conformes. Corrigé (6264f1fb3) : le solde final s'arrêtait dès qu'un des deux scripts était modifié (réservations non soldées ou alerte perdue) ; chaque script jugé à part, puis échec visible ; 3 tests rouges sans le correctif. Reste : garantie dépendante du bac à sable du CLI (aucun réglage versionné ne l'active ; sans lui, `/proc/<ppid>/environ` et `GITHUB_ENV` accessibles) ; diagnostic stderr du CLI non filtré. Non joué : tests `src/server` avec le client Prisma de la branche, CI.

## seo/p-autonomie-6 — BONNE

Prise atomique, `run_id` comparé puis écriture conditionnée par `updatedAt`, bail exact aux bornes, jeton en temps constant, entrée bornée : rien à corriger. Reste : `seo-equipe-api.yml` conclut encore en `{semaine}` sans `run_id` ; bail jamais prolongé ; `RE_PASSAGE` admet des dates impossibles (sans danger). Non joué : client Prisma de la branche.

## seo/p-autonomie-3 — A REPRENDRE (corrections poussées)

94ee31871 conforme : plus aucun `uses:` dans le job de l'agent, sel aléatoire à chaque chiffrement, GITHUB_ENV/OUTPUT/STEP_SUMMARY vidés. Corrigé (a5755df95), 6 tests rouges sans le correctif : la faille jq/HOME existait sur p-autonomie-3 seule (correctif de 2e6358387 reporté) ; l'agent pouvait imposer une `cle-transport` connue et rendre lisible le paquet affiché dans le journal public (empreinte gardée hors de sa portée) ; paquet > ~96 Ko = E2BIG au démarrage de « pousser » (borné à 120 000 caractères). **Reste, bloquant avant allumage** : même utilisateur que le shell qui tient les clés des autres comptes (`/proc/<pid>/environ`, peut-être écriture dans le journal) : un job par compte ou un utilisateur distinct ; coût falsifiable ; Node et claude-code non épinglés (somme SHA-256 du même serveur). Non joué : run réel, actionlint.

## seo/p-autonomie-4 — A REPRENDRE (corrections poussées)

Identifiant du cadre tiré par `crypto.getRandomValues` après le contenu, `<>&` échappés, test `git check-ignore` juste. Corrigé (c37368057) : U+2028/U+2029 bruts dans les `url` encadrées ; fusion de p-autonomie-3 (3119d8728). Reste : mêmes points bloquants que p-autonomie-3 ; `lecture-unique/__tests__/plafonds-equipe.spec.ts` rouge sur 2 tests sur les deux branches (cherche les plafonds dans le workflow, passés en secrets) — à aligner avant PR.

## seo/r10 — CORRIGEE

Longueur en points de code, année injectée, gabarits, interrupteur exact, fixtures inventées, clé Redis et TTL conformes. Corrigé (a1f027639) : entités HTML non décodées (faux « titre trop long » sur chaque apostrophe) ; « 2016/679 », « 2018-771 », « 42001:2023 » pris pour des années passées ; K10 reproposait un instantané périmé (ignoré au-delà de 3 jours). tsc complet vert. Reste : « contenu mince » annoncé mais non branché (`thin_content`) ; champs R10 de `diagnostic/moteur.ts` jamais remplis (causes O4 jamais sorties) ; clé d'alerte instable quand une nature change ; O6 (J+28) à faire ; K5/K10 à fusionner avant.

Non joué partout (passe 2) : build, pre-pr, CI, passage à blanc. Tests ciblés, ESLint et Prettier verts sur chaque branche touchée ; aucune PR, aucune migration.
