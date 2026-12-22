# Plan : import automatique des nouvelles images (22/12/2026)

Statut : **plan, rien n'est appliqué**. Aucun fichier de code n'est modifié par cette PR.
Références de lignes : `main` à `3e0e69e2`. PR #4498 lue à `0994b4a8e`.

## 1. En bref

- **Cause** : le nom surveillé contient un `+`. Dans le filtre `workflow_run.workflows`, `+` n'est pas une lettre mais un caractère spécial. Le filtre ne reconnaît donc jamais « Build & Deploy · GHCR + Coolify (axion-ia.com) », et GitHub ne lance rien, sans erreur.
- **À ne pas faire** : échapper simplement le `+`. L'ancien déclencheur partirait enfin, mais avec la portée `toutes`.
- **Correctif** : supprimer ce déclencheur. Un petit job de `deploy-coolify.yml` lance un workflow séparé, limité à `nouvelles-seulement`, avec essai à blanc et plafond.
- **Préalables** : PR #4498 fusionnée, secret `HETZNER_HOST` posé.

## 2. Cause prouvée

### Le code en faute

`.github/workflows/image-bank-seed.yml:39-42` :

```yaml
workflow_run:
  workflows: ["Build & Deploy · GHCR + Coolify (axion-ia.com)"]
  types: [completed]
  branches: [main]
```

`.github/workflows/deploy-coolify.yml:1` porte exactement ce nom. La comparaison à l'œil est bonne, ce qui explique que l'audit d'août n'ait pas trouvé la cause.

La documentation GitHub ([syntaxe des workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)) dit que ce filtre accepte des motifs, que `+` signifie « une ou plusieurs fois le caractère précédent », et qu'il faut écrire `\+` pour un vrai `+`. Ici, le motif `GHCR + Coolify` attend « GHCR », des espaces, puis « Coolify ». Le `+` réel du nom ne correspond à rien.

### Les mesures (API GitHub, 22/12/2026)

| Mesure                                                                 | Résultat                       |
| ---------------------------------------------------------------------- | ------------------------------ |
| Exécutions de `image-bank-seed.yml` depuis sa création                 | 28, toutes `workflow_dispatch` |
| Exécutions `workflow_run` dans **tout le dépôt**                       | **0**                          |
| `content-gen-seed.yml:42-45`, même nom surveillé                       | 2 exécutions, toutes manuelles |
| `garde-file-pret.yml:44-46`, surveille `CI · Gates A + B` (autre `+`)  | 0 exécution `workflow_run`     |
| Motif traduit en expression régulière, avec `+` puis avec `\+` (essai) | non reconnu, puis reconnu      |

Les trois workflows du dépôt qui utilisent ce déclencheur surveillent un nom contenant `+`, et aucun n'est jamais parti.

### Les autres pistes, écartées

| Piste                    | Pourquoi ce n'est pas la cause                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Condition ou job `porte` | Un job refusé laisse une exécution `skipped`. Il n'y a aucune exécution.                                                          |
| Permissions              | Même raison : elles jouent après le démarrage.                                                                                    |
| Workflow désactivé       | État `active`, et les lancements manuels passent.                                                                                 |
| Branche                  | Le fichier est sur `main`, les mises en ligne aussi. `garde-file-pret.yml` n'a pas de filtre de branche et ne part pas non plus.  |
| Filtre de chemins        | Il n'y en a pas.                                                                                                                  |
| Jeton du robot           | Sur les 60 derniers passages, 5 mises en ligne réussies viennent d'un `push` d'une personne. Elles non plus n'ont rien déclenché. |

**Limite de la preuve** : la seule preuve directe serait de fusionner le motif échappé et de voir l'exécution partir. Ce n'est pas souhaitable (§ 3), et le correctif proposé n'en dépend pas.

**Second risque, non tranché** : 17 des 22 mises en ligne réussies de ces 60 passages sont lancées par le robot (job `relance`, `deploy-coolify.yml:1117`). GitHub limite les événements créés par le jeton automatique. Je n'ai pas trouvé de source disant si `workflow_run` part dans ce cas. Un motif corrigé pourrait donc encore manquer la plupart des mises en ligne. `workflow_dispatch`, lui, est autorisé, et `relance` le prouve chaque jour.

## 3. Pourquoi ne pas simplement échapper le `+`

Sur `workflow_run`, `inputs.portee` est vide. Dans `image-bank-seed.yml` :

- ligne 277 : la portée devient `toutes`, donc les 133 anciennes images sont réécrites et leur traduction repasse à `isPublished: true` ;
- ligne 149 : le nettoyage disque part sur le serveur ;
- lignes 293 et 311 : l'enrichissement payant part aussi.

Tout cela à chaque mise en ligne. **La panne protégeait la base.** Renommer `deploy-coolify.yml` sans `+` aurait le même effet, et réveillerait en plus `content-gen-seed.yml`.

## 4. Correctif proposé

```text
mise en ligne finie (site_fini)
  └─ job import_images : le lot touche-t-il docs/image-bank/** ou public/images/** ?
       ├─ non : fin
       └─ oui : lance image-bank-import-auto.yml avec le commit mis en ligne
             ├─ essai à blanc : compte les créations
             ├─ 0 création : fin
             ├─ plus de 40, ou anomalie : arrêt et alerte
             └─ sinon : création de ces images seulement
```

| Exigence                              | Comment elle est tenue                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Seulement si le lot touche les images | Comparaison entre le commit servi avant (`prod_avant`) et le commit mis en ligne. Un lot de plusieurs PR est couvert. |
| Toujours `nouvelles-seulement`        | Portée écrite en dur. Aucune entrée ne permet de la changer.                                                          |
| Images cachées intactes               | Un slug déjà en base n'est jamais modifié. Un slug listé dans `images-masquees.ts` n'est pas créé.                    |
| Essai à blanc puis plafond            | Plafond de 40. Le passage réel est limité au nombre annoncé par l'essai.                                              |
| Jamais deux passages à la fois        | Groupe `image-bank-ecriture`, partagé avec le semis manuel, avec file d'attente et sans annulation.                   |
| Aucun effet sur la mise en ligne      | Workflow séparé. Le job qui le lance est en `continue-on-error`, et aucun job ne dépend de lui.                       |
| Alerte lisible                        | Issue `import-images-alerte` (même procédé que `lhci-alerte`, déjà prouvé par l'issue #4290) et message Telegram.     |
| `ci.yml` et `dockerfile_location`     | Non touchés.                                                                                                          |

**Pourquoi 40** : le dépôt compte 75 fiches. Un plafond sous 75 arrête une création totale sur une base vide ou erronée. Un gros lot voulu (68 images le 22/12) s'arrêtera aussi : c'est un choix, il se lance alors à la main (§ 8).

### Étape 0. Préalables

1. Fusionner #4498 (§ 9).
2. Poser le secret `HETZNER_HOST`. Il semble absent : `galerie-textes-images.yml` et `galerie-reecriture.yml` utilisent leur valeur de repli. Le nouveau workflow n'a volontairement pas de repli, pour ne pas écrire l'adresse dans un dépôt public.

### Étape 1. PR A : `scripts/seed-images.cjs`

⚠️ **Piège** : avec #4498 seule, `--portee=nouvelles-seulement --a-blanc` **écrit vraiment**. L'option n'y sert qu'à `maj-textes-lots`. Essai sur une fausse base vide : 75 créations. Le workflow de l'étape 2 ne doit donc jamais arriver avant ce changement.

Différence à appliquer par-dessus #4498 :

```diff
diff --git a/scripts/seed-images.cjs b/scripts/seed-images.cjs
index f1eb72232..1af8fe5b0 100644
--- a/scripts/seed-images.cjs
+++ b/scripts/seed-images.cjs
@@ -1521,12 +1521,84 @@ async function semerFiches(db, fiches, journal = console) {
   return bilan;
 }

+/**
+ * Plan de la portée « nouvelles-seulement » : LECTURE SEULE. Ne retient que les slugs totalement
+ * absents de la base, dont le fichier est servi et qui ne figurent pas parmi les images cachées.
+ */
+async function planifierCreations(db, fiches, masquees, journal = console) {
+  const plan = { aCreer: [], presentes: 0, cachees: 0, attente: 0, erreurs: 0 };
+  for (const entree of fiches) {
+    try {
+      const existant = await db.imageAsset.findUnique({
+        where: { slug: entree.slug },
+        select: { id: true },
+      });
+      if (existant) plan.presentes++;
+      else if (masquees.has(entree.slug)) plan.cachees++;
+      else if (
+        fs.existsSync(RACINE_PUBLIC) &&
+        !fs.existsSync(path.join(RACINE_PUBLIC, `images/${entree.slug}.webp`))
+      ) {
+        plan.attente++;
+        journal.log(`  … ${entree.slug} (en attente : fichier absent)`);
+      } else {
+        plan.aCreer.push(entree);
+        journal.log(`  + ${entree.slug} (à créer)`);
+      }
+    } catch (err) {
+      plan.erreurs++;
+      journal.error(`  ✗ ${entree.slug}: ${err.message}`);
+    }
+  }
+  return plan;
+}
+
+/** « nouvelles-seulement » contrôlée : plan, refus éventuel, puis création des seuls slugs du plan. */
+async function semerNouvellesControle(db, fiches, options = {}) {
+  const {
+    aBlanc = false,
+    plafond = null,
+    masquees = lireSlugsMasques(),
+    journal = console,
+  } = options;
+  const plan = await planifierCreations(db, fiches, masquees, journal);
+  const n = plan.aCreer.length;
+  journal.log(
+    `PLAN creations=${n} presentes=${plan.presentes} cachees=${plan.cachees} attente=${plan.attente} erreurs=${plan.erreurs}`,
+  );
+  const defauts = n > 0 ? defautsDesLots(plan.aCreer) : [];
+  if (plan.erreurs > 0) defauts.push(`${plan.erreurs} lecture(s) en erreur`);
+  if (plan.presentes === 0)
+    defauts.push("aucune fiche connue en base : base vide ou mauvaise base");
+  if (plafond !== null && n > plafond) defauts.push(`${n} créations, plafond ${plafond}`);
+  if (defauts.length > 0) throw new RefusLots(defauts);
+  if (aBlanc || n === 0) return { ...plan, crees: 0 };
+  const bilan = await semerFiches(db, plan.aCreer, journal);
+  if (bilan.erreurs > 0 || bilan.crees !== n) {
+    throw new Error(
+      `import incomplet : ${bilan.crees} créées sur ${n}, ${bilan.erreurs} erreur(s)`,
+    );
+  }
+  journal.log(`IMPORT creations=${bilan.crees}`);
+  return { ...plan, crees: bilan.crees };
+}
+
+/** `--plafond=N` : nombre maximal de créations. Absent = null. Illisible = refus. */
+function lirePlafond(argv = process.argv) {
+  const arg = argv.find((a) => a.startsWith("--plafond="));
+  if (!arg) return null;
+  const valeur = arg.slice("--plafond=".length);
+  if (!/^[1-9][0-9]{0,3}$/.test(valeur)) throw new Error(`plafond illisible : « ${valeur} »`);
+  return Number(valeur);
+}
+
 async function main() {
   const { PrismaClient } = require("/app/prisma/generated/client");
   const prisma = new PrismaClient();
   try {
     await seed(prisma, lirePortee(), {
       aBlanc: lireABlanc(),
+      plafond: lirePlafond(),
       sauvegardeSeule: lireSauvegardeSeule(),
     });
   } finally {
@@ -1567,8 +1639,18 @@ function lireABlanc(env = process.env, argv = process.argv) {
   return argv.includes("--a-blanc") || env.SEED_A_BLANC === "true";
 }

-async function seed(prisma, portee = "toutes", { aBlanc = false, sauvegardeSeule = false } = {}) {
+async function seed(
+  prisma,
+  portee = "toutes",
+  { aBlanc = false, sauvegardeSeule = false, plafond = null } = {},
+) {
   if (portee === "maj-textes-lots") return seedMajTextesLots(prisma, aBlanc, sauvegardeSeule);
+  if (portee === "nouvelles-seulement" && (aBlanc || plafond !== null)) {
+    return semerNouvellesControle(prisma, lireToutesLesFiches(), { aBlanc, plafond });
+  }
+  // « toutes » n'a ni essai à blanc ni plafond : refuser plutôt qu'écrire en silence.
+  if (aBlanc || plafond !== null)
+    throw new Error("--a-blanc et --plafond : refusés avec « toutes »");
   console.log("🌱 Axion-IA Image Bank — Seeder CJS 133 images\n");
   let upserted = 0,
     errors = 0;
@@ -1729,6 +1811,9 @@ async function seedMajTextesLots(prisma, aBlanc, sauvegardeSeule = false) {
 }

 module.exports = {
+  planifierCreations,
+  semerNouvellesControle,
+  lirePlafond,
   geometrie,
   majTextesLots,
   ecartsDeTextes,
```

Sans `--a-blanc` ni `--plafond`, les trois portées gardent leur comportement.

### Étape 2. PR A (suite) : nouveau `.github/workflows/image-bank-import-auto.yml`

```yaml
name: Image Bank · Import des nouvelles images

# Création SEULE des fiches absentes de la base. Lancé par le job `import_images` de
# deploy-coolify.yml quand le lot mis en ligne touche les images ; lançable à la main.
# La portée est écrite en dur (`nouvelles-seulement`) : aucune entrée ne permet « toutes ».
# Interrupteur : variable de dépôt IMPORT_IMAGES_AUTO (absente = éteint, essai, actif).

on:
  workflow_dispatch:
    inputs:
      sha:
        description: "Commit mis en ligne (40 caractères)"
        required: true
        type: string
      mode:
        description: "essai = compte sans écrire ; reel = essai puis création"
        required: true
        default: "essai"
        type: choice
        options: ["essai", "reel"]

permissions:
  contents: read

# Même groupe que image-bank-seed.yml : jamais deux semis à la fois, aucun perdu.
concurrency:
  group: image-bank-ecriture
  cancel-in-progress: false
  queue: max

env:
  PLAFOND: "40"

jobs:
  importer:
    name: Essai à blanc puis import
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - name: Contrôler le commit demandé
        env:
          SHA: ${{ inputs.sha }}
        run: |
          [[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "::error::Commit illisible."; exit 1; }

      - name: Checkout du commit mis en ligne
        uses: actions/checkout@v6
        with:
          ref: ${{ inputs.sha }}
          fetch-depth: 0
          filter: blob:none
          persist-credentials: false

      - name: Le commit est sur main et la prod le sert
        env:
          SHA: ${{ inputs.sha }}
        run: |
          set -euo pipefail
          git merge-base --is-ancestor "$SHA" origin/main \
            || { echo "::error::Commit absent de main."; exit 1; }
          for i in $(seq 1 10); do
            prod=$(curl -fsSI --max-time 20 https://axion-ia.com/fr | tr -d '\r' \
              | awk -F': ' 'tolower($1)=="x-axion-build-sha" {print $2}' || true)
            # La prod sert ce commit, ou un commit plus récent qui le contient.
            if [[ "$prod" =~ ^[0-9a-f]{7,40}$ ]] && git merge-base --is-ancestor "$SHA" "$prod"; then
              echo "Prod : $prod"; exit 0
            fi
            echo "[$i/10] prod « ${prod:-illisible} », attente 15 s"; sleep 15
          done
          echo "::error::La prod ne sert pas ce commit : rien n'est importé."; exit 1

      - name: Rassembler le script et les lots
        run: |
          set -euo pipefail
          mkdir import
          cp scripts/seed-images.cjs src/content/galerie/images-masquees.ts import/
          cp docs/image-bank/williams/fiches.json import/fiches-williams-8.json
          # La liste des lots vient du script : jamais une seconde liste à tenir.
          node -e '
            const fs = require("fs");
            const { LOTS_SUPPLEMENTAIRES: lots } = require("./scripts/seed-images.cjs");
            const base = "docs/image-bank/";
            for (const l of lots) fs.copyFileSync(`${base}${l.dossier}/fiches.json`, `import/${l.nom}`);
            const connus = new Set(["williams", ...lots.map((l) => l.dossier)]);
            const oublies = fs.readdirSync(base).filter(
              (d) => fs.existsSync(`${base}${d}/fiches.json`) && !connus.has(d));
            if (oublies.length) {
              console.error(`::error::Lot(s) non déclaré(s) dans seed-images.cjs : ${oublies.join(", ")}`);
              process.exit(1);
            }'

      - name: Préparer la connexion
        env:
          CLE: ${{ secrets.HETZNER_SSH_KEY }}
          HOTE: ${{ secrets.HETZNER_HOST }}
        run: |
          set -euo pipefail
          [ -n "$CLE" ] && [ -n "$HOTE" ] \
            || { echo "::error::Secret HETZNER_SSH_KEY ou HETZNER_HOST absent."; exit 1; }
          mkdir -p ~/.ssh && chmod 700 ~/.ssh
          (umask 077; printf '%s\n' "$CLE" > ~/.ssh/id_rsa)
          ssh-keyscan -H -T 8 "$HOTE" >> ~/.ssh/known_hosts 2>/dev/null
          printf 'Host prod\n  HostName %s\n  User root\n  BatchMode yes\n  ConnectTimeout 10\n  HostKeyAlias %s\n' \
            "$HOTE" "$HOTE" > ~/.ssh/config

      - name: Trouver le conteneur sain et attendre la base
        id: conteneur
        env:
          APP: ${{ secrets.COOLIFY_APP_UUID }}
        run: |
          set -euo pipefail
          [ -n "$APP" ] || { echo "::error::Secret COOLIFY_APP_UUID absent."; exit 1; }
          compte="const{PrismaClient}=require('/app/prisma/generated/client');new PrismaClient().imageAsset.count().then(()=>process.exit(0),()=>process.exit(1))"
          for i in $(seq 1 18); do
            # `docker ps` liste le plus récent d'abord : le nouveau conteneur, une fois sain.
            nom=$(ssh prod 'docker ps --filter health=healthy --format "{{.Names}}"' \
              | awk -v u="$APP" 'index($0, u) == 1 && !n {n = $0} END {print n}') || nom=""
            if [ -n "$nom" ] && ssh prod "docker exec '$nom' node -e \"$compte\""; then
              echo "nom=$nom" >> "$GITHUB_OUTPUT"; exit 0
            fi
            echo "[$i/18] conteneur ou base pas prêts, attente 10 s"; sleep 10
          done
          echo "::error::Aucun conteneur sain avec une base joignable."; exit 1

      - name: Copier dans le conteneur
        env:
          NOM: ${{ steps.conteneur.outputs.nom }}
          DOSSIER: /tmp/import-images-${{ github.run_id }}
        run: |
          set -euo pipefail
          tar -C import -cf - . \
            | ssh prod "docker exec -i '$NOM' sh -c 'mkdir -p $DOSSIER && tar -xf - -C $DOSSIER'"

      - name: Essai à blanc
        id: essai
        env:
          NOM: ${{ steps.conteneur.outputs.nom }}
          DOSSIER: /tmp/import-images-${{ github.run_id }}
        run: |
          set -euo pipefail
          ssh prod "docker exec '$NOM' node $DOSSIER/seed-images.cjs --portee=nouvelles-seulement --a-blanc --plafond=$PLAFOND 2>&1" \
            | tee essai.txt
          plan=$(grep -E '^PLAN creations=[0-9]+ ' essai.txt) \
            || { echo "::error::Plan illisible : rien n'est importé."; exit 1; }
          n=$(printf '%s\n' "$plan" | sed -E 's/^PLAN creations=([0-9]+) .*/\1/')
          echo "creations=$n" >> "$GITHUB_OUTPUT"
          echo "$plan" >> "$GITHUB_STEP_SUMMARY"
          case "$plan" in *" attente=0 "*) ;; *) echo "::warning::Fiches sans fichier image servi : $plan" ;; esac

      - name: Import réel
        if: inputs.mode == 'reel' && steps.essai.outputs.creations != '0'
        env:
          NOM: ${{ steps.conteneur.outputs.nom }}
          DOSSIER: /tmp/import-images-${{ github.run_id }}
          ATTENDU: ${{ steps.essai.outputs.creations }}
        run: |
          set -euo pipefail
          # Le plafond du passage réel est le nombre annoncé par l'essai : jamais plus.
          ssh prod "docker exec '$NOM' node $DOSSIER/seed-images.cjs --portee=nouvelles-seulement --plafond=$ATTENDU 2>&1" \
            | tee reel.txt
          grep -qx "IMPORT creations=$ATTENDU" reel.txt \
            || { echo "::error::Le nombre créé diffère de l'essai ($ATTENDU)."; exit 1; }
          echo "$ATTENDU image(s) importée(s)." >> "$GITHUB_STEP_SUMMARY"

      - name: Nettoyer le conteneur
        if: always() && steps.conteneur.outputs.nom != ''
        env:
          NOM: ${{ steps.conteneur.outputs.nom }}
          DOSSIER: /tmp/import-images-${{ github.run_id }}
        run: ssh prod "docker exec '$NOM' rm -rf $DOSSIER" || true

  alerte:
    name: Alerte si l'import a échoué
    needs: importer
    if: ${{ always() && needs.importer.result != 'success' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      issues: write
    env:
      SHA: ${{ inputs.sha }}
      MODE: ${{ inputs.mode }}
      LIEN: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
    steps:
      - name: Issue import-images-alerte
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
        run: |
          set -euo pipefail
          corps="Import des nouvelles images arrêté (mode $MODE, commit ${SHA:0:9}). Le site est en ligne. Lire l'étape rouge : $LIEN"
          gh label create import-images-alerte --force --color B23F16 \
            --description "Import automatique des images en échec"
          numero=$(gh issue list --label import-images-alerte --state open --json number --jq '.[0].number // empty')
          if [ -n "$numero" ]; then
            gh issue comment "$numero" --body "$corps"
          else
            gh issue create --title "Import des nouvelles images arrêté" --label import-images-alerte --body "$corps"
          fi

      - name: Telegram
        if: always()
        env:
          SECRET: ${{ secrets.REVALIDATE_SECRET }}
        run: |
          set -uo pipefail
          [ -n "$SECRET" ] || { echo "::warning::Secret absent, pas de Telegram."; exit 0; }
          # deployResult « skipped » : la route n'inscrit pas de faux échec au journal des mises en ligne.
          charge=$(jq -nc --arg sha "${SHA:0:8}-images" --arg lien "$LIEN" \
            '{success:false,sha:$sha,branch:"main",actor:"import-images",subject:"Site EN LIGNE. Import des nouvelles images arrêté : voir le lien.",buildResult:"import images",deployResult:"skipped",runUrl:$lien}')
          curl -fsS -o /dev/null -m 20 -X POST https://axion-ia.com/api/internal/deploy-notify \
            -H "Content-Type: application/json" -H "X-Revalidate-Secret: $SECRET" --data "$charge" \
            || echo "::warning::Telegram non délivré, l'issue fait foi."
```

### Étape 3. PR A (suite) : retirer l'ancien déclencheur

Dans `image-bank-seed.yml`, retirer `workflow_run` et ajouter le verrou partagé. Le job `porte` reste : il laisse passer les lancements manuels, et `seed-images-declencheur.spec.ts` le vérifie. Corriger aussi le commentaire d'en-tête, lignes 8 à 12.

```diff
diff --git a/.github/workflows/image-bank-seed.yml b/.github/workflows/image-bank-seed.yml
index 22fcec836..3e9e2eea2 100644
--- a/.github/workflows/image-bank-seed.yml
+++ b/.github/workflows/image-bank-seed.yml
@@ -37,9 +37,4 @@ on:
         options: ["toutes", "nouvelles-seulement", "maj-textes-lots"]

-  workflow_run:
-    workflows: ["Build & Deploy · GHCR + Coolify (axion-ia.com)"]
-    types: [completed]
-    branches: [main]
-
 permissions:
   contents: read
@@ -49,4 +44,9 @@ permissions:
   actions: read

+concurrency:
+  group: image-bank-ecriture
+  cancel-in-progress: false
+  queue: max
+
 jobs:
   # ── Porte de déclenchement — GEO-089 (audit GEO/AEO 2026-08-14, lot 18) ──────
```

### Étape 4. PR B : le job dans `deploy-coolify.yml`

À placer juste avant le bloc de commentaire du job `indexnow`. PR séparée, pour pouvoir la retirer seule.

```yaml
# Import des nouvelles images : ne fait que LANCER image-bank-import-auto.yml. Aucun job n'en
# dépend et `continue-on-error` garde le passage vert : un échec ici ne touche pas la mise en ligne.
import_images:
  name: Lancer l'import des nouvelles images
  needs: deploy
  if: >-
    ${{ !cancelled() && needs.deploy.outputs.site_fini == 'true'
    && (vars.IMPORT_IMAGES_AUTO == 'essai' || vars.IMPORT_IMAGES_AUTO == 'actif') }}
  continue-on-error: true
  runs-on: ubuntu-latest
  timeout-minutes: 5
  permissions:
    contents: read
    actions: write
    issues: write
  steps:
    - uses: actions/checkout@v6
      with:
        fetch-depth: 0
        filter: blob:none
    - name: Le lot touche-t-il les images ?
      env:
        GH_TOKEN: ${{ github.token }}
        GH_REPO: ${{ github.repository }}
        AVANT: ${{ needs.deploy.outputs.prod_avant }}
        MODE: ${{ vars.IMPORT_IMAGES_AUTO == 'actif' && 'reel' || 'essai' }}
      run: |
        set -euo pipefail
        if [ -z "$AVANT" ] || ! git merge-base --is-ancestor "$AVANT" "$GITHUB_SHA"; then
          echo "::error::Commit précédent illisible : lot inconnu, import non lancé."; exit 1
        fi
        touches=$(git diff --name-only --no-renames --diff-filter=AM "$AVANT" "$GITHUB_SHA" -- \
          docs/image-bank public/images)
        if [ -z "$touches" ]; then echo "Aucune image dans ce lot."; exit 0; fi
        printf '%s\n' "$touches" | head -50
        gh workflow run image-bank-import-auto.yml --ref main -f sha="$GITHUB_SHA" -f mode="$MODE"
    - name: Alerte si le lancement a échoué
      if: failure()
      env:
        GH_TOKEN: ${{ github.token }}
        GH_REPO: ${{ github.repository }}
      run: |
        gh label create import-images-alerte --force --color B23F16 \
          --description "Import automatique des images en échec"
        gh issue create --title "Import des nouvelles images non lancé" --label import-images-alerte \
          --body "Commit ${GITHUB_SHA:0:9}. Le site est en ligne. ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}"
```

### Étape 5. Mise en service

1. Fusionner la PR A. Lancer à la main en mode `essai` : attendu `creations=0 presentes=75` si aucune fiche n'a été ajoutée entre-temps.
2. Fusionner la PR B. La variable `IMPORT_IMAGES_AUTO` n'existe pas encore : tout reste éteint.
3. Poser `IMPORT_IMAGES_AUTO=essai`. Au prochain lot d'images, vérifier que le workflow part seul et que son compte est juste.
4. Passer à `actif`.

## 5. Tests

Déjà joués sur un prototype, hors de cette PR, à partir de #4498 :

- 22 fichiers de tests existants (mise en ligne, déclencheurs, semis, disque) : 220 tests verts avec les étapes 1 à 4 appliquées ;
- nouveau test ci-dessous et tests du semis : 78 verts ;
- filtre du lot sur l'historique : `9f8d6564..3e0e69e2` donne 0 fichier, le lot #4381 en donne 119 ;
- lot non déclaré dans `LOTS_SUPPLEMENTAIRES` : arrêt avec message ;
- `actionlint` : seule la clé `queue` est signalée (version trop ancienne de l'outil), alors qu'elle sert déjà dans `deploy-coolify.yml:548` ; `shellcheck` ne donne que des remarques d'information.

**Non testé** : connexion au serveur, vraie base, envoi des alertes, lancement réel depuis GitHub. Le mode `essai` sert à cela.

À ajouter dans la PR A sous `tests/unit/ci/import-images-automatique.spec.ts` (le test « la mise en ligne ne dépend pas de l'import » va dans la PR B) :

```ts
// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(process.cwd(), ".github/workflows", f), "utf8");
const IMPORT = lire("image-bank-import-auto.yml");
const SEED = lire("image-bank-seed.yml");
const DEPLOY = lire("deploy-coolify.yml");
const JOB = /\n {2}import_images:\n[\s\S]*?(?=\n {2}(?:#|[a-z_]+:))/.exec(DEPLOY)?.[0] ?? "";

type Plan = { aCreer: unknown[]; crees: number };
const script = createRequire(import.meta.url)(join(process.cwd(), "scripts/seed-images.cjs")) as {
  lireToutesLesFiches: () => { slug: string }[];
  semerNouvellesControle: (db: unknown, f: unknown[], o: object) => Promise<Plan>;
  seed: (db: unknown, portee: string, o: object) => Promise<void>;
};
const muet = { log() {}, error() {} };

function base(presents: string[]) {
  const ecritures: string[] = [];
  const connus = new Set(presents);
  const interdit = async () => void ecritures.push("INTERDIT");
  return {
    ecritures,
    imageAsset: {
      findUnique: async ({ where }: { where: { slug: string } }) =>
        connus.has(where.slug) ? { id: where.slug } : null,
      create: async ({ data }: { data: { slug: string } }) => void ecritures.push(data.slug),
      update: interdit,
      upsert: interdit,
    },
    imageAssetTranslation: {
      findUnique: async () => null,
      create: interdit,
      update: interdit,
      upsert: interdit,
    },
  };
}

describe("import automatique : câblage", () => {
  it("la portée est en dur, jamais « toutes », et l'essai précède l'écriture", () => {
    const portees = [...IMPORT.matchAll(/--portee=(\S+)/g)].map((m) => m[1]);
    expect(portees).toEqual(["nouvelles-seulement", "nouvelles-seulement"]);
    expect(IMPORT.indexOf("--a-blanc")).toBeLessThan(IMPORT.indexOf("- name: Import réel"));
    expect(IMPORT).toContain("--plafond=$PLAFOND");
    expect(IMPORT).toContain("--plafond=$ATTENDU");
  });

  it("un seul semis à la fois, manuel compris, sans annulation", () => {
    for (const y of [IMPORT, SEED]) {
      expect(y).toMatch(
        /^concurrency:\n {2}group: image-bank-ecriture\n {2}cancel-in-progress: false\n {2}queue: max$/m,
      );
    }
  });

  it("l'ancien déclencheur muet n'existe plus : le réparer lancerait « toutes »", () => {
    expect(SEED).not.toMatch(/^ {2}workflow_run:/m);
  });

  it("la mise en ligne ne dépend pas de l'import", () => {
    expect(JOB).toContain("continue-on-error: true");
    expect(JOB).toContain("needs.deploy.outputs.site_fini == 'true'");
    expect(JOB).toContain("docs/image-bank public/images");
    expect(DEPLOY).not.toMatch(/needs:.*import_images/);
  });
});

describe("import automatique : script", () => {
  const fiches = script.lireToutesLesFiches();
  const slugs = fiches.map((f) => f.slug);

  it("à blanc : compte, n'écrit rien", async () => {
    const db = base(slugs.slice(3));
    const o = { aBlanc: true, plafond: 40, masquees: new Set(), journal: muet };
    expect((await script.semerNouvellesControle(db, fiches, o)).aCreer).toHaveLength(3);
    expect(db.ecritures).toEqual([]);
  });

  it("réel : crée les seuls absents ; une image connue n'est jamais touchée", async () => {
    const db = base(slugs.slice(3));
    const o = { plafond: 3, masquees: new Set(), journal: muet };
    await script.semerNouvellesControle(db, fiches, o);
    expect(db.ecritures).toEqual(slugs.slice(0, 3));
  });

  it.each([
    ["au-delà du plafond", slugs.slice(41), 40],
    ["base vide", [], 1000],
  ])("%s : refus, rien n'est écrit", async (_nom, presents, plafond) => {
    const db = base(presents);
    const o = { plafond, masquees: new Set(), journal: muet };
    await expect(script.semerNouvellesControle(db, fiches, o)).rejects.toThrow(/REFUS/);
    expect(db.ecritures).toEqual([]);
  });

  it("image cachée : jamais créée", async () => {
    const db = base(slugs.slice(1));
    const o = { plafond: 40, masquees: new Set(slugs.slice(0, 1)), journal: muet };
    expect((await script.semerNouvellesControle(db, fiches, o)).crees).toBe(0);
    expect(db.ecritures).toEqual([]);
  });

  it("« toutes » refuse l'essai à blanc au lieu d'écrire", async () => {
    const db = base([]);
    await expect(script.seed(db, "toutes", { aBlanc: true })).rejects.toThrow(/refusés/);
    expect(db.ecritures).toEqual([]);
  });
});
```

## 6. Risques

| Risque                                          | Réponse                                                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Import coupé au milieu                          | Chaque image et sa traduction sont créées ensemble. Relancer crée seulement celles qui manquent.                                          |
| Nouvelle mise en ligne pendant l'import         | Le conteneur peut s'arrêter : échec, alerte, relance. L'import dure environ 2 minutes, une construction environ 13.                       |
| Lot perdu après un échec                        | Pas de relance automatique. Le prochain lot d'images rattrape tout, car toutes les fiches sont relues. Sinon, commande du § 8.            |
| Commit d'avant illisible                        | Import non lancé, avec alerte. On ne devine pas le contenu du lot.                                                                        |
| Fiche fusionnée sans son image                  | Elle n'est pas créée. Un avertissement apparaît dans l'exécution, sans alerte.                                                            |
| Image existante sans traduction française       | Laissée telle quelle, contrairement au semis manuel qui la crée publiée. Choix prudent : elle peut être cachée.                           |
| Pages en 404 après l'import                     | Le script ne vide pas le cache. Les pages se rafraîchissent en 1 heure environ, comme aujourd'hui.                                        |
| `galerie-reecriture` et `galerie-textes-images` | Ils gardent leur propre verrou. Ils modifient des fiches existantes, l'import n'en crée que de nouvelles.                                 |
| Message Telegram                                | Il réutilise la route des mises en ligne et peut donc s'afficher comme un échec de déploiement. Son texte commence par « Site EN LIGNE ». |

## 7. Retour arrière

1. **Immédiat, sans code** : supprimer la variable `IMPORT_IMAGES_AUTO`. Plus rien ne part.
2. **Code** : annuler la PR B. Le lancement manuel reste possible.
3. **Images importées à tort** : les slugs créés sont listés dans l'exécution. Les masquer dans la console, sans supprimer de ligne : un slug supprimé serait recréé à l'import suivant.

Ne jamais remettre l'ancien `workflow_run`, même « réparé ».

## 8. Lancement à la main

```bash
gh workflow run image-bank-import-auto.yml --ref main -f sha=<commit servi, 40 caractères> -f mode=essai
gh workflow run image-bank-import-auto.yml --ref main -f sha=<commit servi, 40 caractères> -f mode=reel
```

Au-delà de 40 créations, ces deux commandes s'arrêtent. Pour un gros lot voulu, après lecture de l'essai :

```bash
gh workflow run image-bank-seed.yml --ref main -f portee=nouvelles-seulement -f skip_enrich=true
```

Toujours écrire `portee` : sa valeur par défaut est `toutes`. L'option `dry_run` de ce workflow ne compte rien pour `nouvelles-seulement`, elle liste seulement un dossier (ligne 204).

## 9. Ce qui dépend de #4498

| Élément                                                         | Lien avec #4498                                                                                               |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `lireABlanc`, `RefusLots`, `defautsDesLots`, `lireSlugsMasques` | Créés par #4498 et réutilisés à l'étape 1. **Elle doit être fusionnée avant.**                                |
| `image-bank-seed.yml`                                           | Modifié des deux côtés, à des endroits différents. Partir de `main` après sa fusion.                          |
| Correction de textes existants                                  | Reste **manuelle** avec `maj-textes-lots`. L'import automatique ne modifie jamais une fiche existante.        |
| Fusion de #4498 elle-même                                       | Elle touche `docs/image-bank/**`. Si l'import était déjà actif, l'essai donnerait 0 création et s'arrêterait. |
| Cause (§ 2) et job de l'étape 4                                 | Indépendants de #4498.                                                                                        |

Si #4498 est abandonnée, reprendre ces quatre fonctions dans la PR A.

## 10. Hors périmètre, à décider

- `garde-file-pret.yml:45` a le même défaut : son job `reprise` n'est jamais parti, donc les PR marquées `attente-file` ne sont pas relancées seules. Correctif possible : `'CI · Gates A \+ B'`.
- `content-gen-seed.yml:43` aussi. **Ne pas le réveiller sans examen** : il sèmerait le contenu après chaque mise en ligne.
- La valeur par défaut `toutes` du semis manuel reste risquée.
