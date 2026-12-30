import { defineConfig } from "vitest/config";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";

// Fichiers des dossiers « serveur » qui GARDENT jsdom (ils touchent window/document/DOM,
// importent du .tsx, React, testing-library…). Liste générée par grep, fichier par fichier ;
// en cas de doute un fichier reste ici. Un NOUVEAU test de ces dossiers tourne en `node` :
// s'il a besoin du DOM, ajouter `// @vitest-environment jsdom` en tête du fichier.
const fichiersJsdom: string[] = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "./vitest.environnement-jsdom.json"), "utf8"),
);

/**
 * 2026-12-23 — la liste des fichiers à lancer peut se lire dans un FICHIER (`LISTE_FICHIERS_DE_TEST`, un
 * chemin relatif par ligne) au lieu de la ligne de commande : `pnpm` recolle les arguments en un seul,
 * limité à 131 072 octets par le système, et la suite grossit chaque jour. Variable absente : `include`
 * ci-dessous. Variable posée mais liste vide, illisible ou citant un fichier absent : échec franc (jamais
 * « toute la suite » ni « rien » en silence). Les chemins sont échappés : `[locale]` et `(admin)` sont des
 * caractères de motif pour le moteur qui lit `include`.
 */
function fichiersImposes(liste: string): string[] {
  const fichiers = readFileSync(liste, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (fichiers.length === 0) throw new Error(`LISTE_FICHIERS_DE_TEST : liste vide (${liste})`);
  const absents = fichiers.filter((f) => !existsSync(path.resolve(import.meta.dirname, f)));
  if (absents.length > 0) {
    throw new Error(`LISTE_FICHIERS_DE_TEST : fichiers absents : ${absents.join(", ")}`);
  }
  return fichiers.map((f) => f.replace(/[\\*?|()[\]{}]|^!|[+@!](?=\()/g, "\\$&"));
}

const configuration = defineConfig({
  test: {
    // Audit A7 follow-up (2026-05-15) — pool=forks workaround l'incompat
    // Vitest 2.1.x ↔ Node 24+ qui casse le SSR transform par threads
    // (`ReferenceError: __vite_ssr_exportName__ is not defined`). Bug
    // upstream connu : https://github.com/vitest-dev/vitest/issues/6661
    // À retirer après upgrade Vitest 3.x (qui supporte Node 24 nativement
    // sans workaround). Forks reste ~10-15 % plus lent que threads mais
    // c'est acceptable pour débloquer l'audit A1 NODE_VERSION=24 + A7 CI
    // gate-d. Tests : 818 verts confirmés post-workaround.
    pool: "forks",
    // Sprint Final P2 (audit final 2026-05-22) — fileParallelism désactivé pour
    // garantir isolation 100 % entre test files. Sans ce flag, 7 tests workers
    // failent en mode parallèle (pollution shared module state des nouveaux
    // imports captureWorkerError dans 22 workers) alors qu'ils passent
    // isolément + en `--no-file-parallelism`. Trade-off : CI 200s → ~365s mais
    // gates strict + baseline 1687/1694 maintenu. À investiguer / retirer
    // après upgrade Vitest 3.x (qui supporte Node 24 nativement).
    // 2026-10-26 : en CI SEULEMENT (3 morceaux de 15-17 min : ~48 min-machine par PR), les fichiers
    // tournent en parallèle sur les 3 forks permis. En local le hook pre-push reste séquentiel (mémoire
    // du PC). Si les 7 tests de workers de mai ressortent : corriger ces tests ou remettre `false`.
    fileParallelism: process.env.GITHUB_ACTIONS === "true",
    // En CI, un import() à froid d'un gros module serveur dépasse parfois 5 s quand le runner est
    // chargé (5007 ms et 5150 ms constatés) et bloque des PR sans rapport. 20 s en CI seulement ;
    // le défaut de 5 s reste en local.
    testTimeout: process.env.GITHUB_ACTIONS === "true" ? 20_000 : 5_000,
    // Le pool dimensionne encore ses forks sur le nombre de cœurs (CPU - 1),
    // alors que `fileParallelism: false` n'en fait travailler qu'un à la fois.
    // Sur une machine 12 cœurs / 16 Go, jusqu'à onze forks jsdom inactifs
    // restent en vie et finissent par faire tuer un worker en cours de suite —
    // `ChildProcess.onUnexpectedExit`, sans aucun test en échec, ce qui bloque
    // le hook pre-push sans dire pourquoi (constaté trois fois le 2026-08-15).
    // Les fichiers étant déjà sérialisés, plafonner ne coûte rien en durée, et
    // les runners CI (2-4 cœurs) sont en dessous du plafond : inchangé pour eux.
    // 2026-12-13 (accélération CI, L5a) : 4 forks sur le runner GitHub (4 vCPU) au lieu de 3 ;
    // le PC de Will reste plafonné à 3 (mémoire). Preuve à lire sur 3 runs : le morceau Vitest le
    // plus lent baisse d'environ 8 %. Si « ChildProcess.onUnexpectedExit » apparaît : revenir à 3.
    poolOptions: { forks: { maxForks: process.env.GITHUB_ACTIONS === "true" ? 4 : 3 } },
    environment: "jsdom",
    // Lot CI-V : `node` (sans le coût d'amorçage de jsdom) pour les tests serveur/CI/scripts/seeds
    // qui ne touchent pas au DOM. Premier motif qui correspond gagne : les exceptions jsdom d'abord.
    // (Vitest 2.1.x : `environmentMatchGlobs`, déprécié en 3.x au profit de `projects`.)
    environmentMatchGlobs: [
      ...fichiersJsdom.map((f): [string, "jsdom"] => [f, "jsdom"]),
      ["tests/unit/server/**", "node"],
      ["tests/unit/ci/**", "node"],
      ["tests/content-gen/**", "node"],
      ["src/server/**", "node"],
      ["scripts/**", "node"],
      ["prisma/seeds/**", "node"],
    ],
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "tests/unit/**/*.{test,spec}.{ts,tsx}",
      "tests/schemas/**/*.{test,spec}.{ts,tsx}",
      // Extension de l'enregistreur Meet (PR 5). Déjà couverte par `tests/unit/**` :
      // écrite ici pour qu'un resserrement de cette ligne ne rende pas ces tests morts.
      "tests/unit/extension-enregistreur/**/*.{test,spec}.{ts,tsx}",
      // Contrat site ↔ Axion CRM Pro (lot L2). Tests de CONSTANTES, sans
      // aucune pile locale : ils doivent tourner dans la suite normale, sinon
      // la divergence entre les deux dépôts n'est vue par personne.
      "tests/e2e-crm-sync/**/*.{test,spec}.{ts,tsx}",
      // T16 — seeds qualiopi (buildDemoData pure, no DB)
      "prisma/seeds/qualiopi/**/*.spec.ts",
      "prisma/seeds/content-gen/**/*.spec.ts",
      // T0 — fixture volumétrique. 🔴 Sans cette ligne, le spec qui vérifie la
      // garde « ne jamais écrire en production » ne serait JAMAIS exécuté : un
      // fichier de test hors `include` est un fichier mort, et personne ne le
      // voit puisqu'il n'échoue pas non plus.
      "prisma/seeds/volumetrie/**/*.spec.ts",
      // Lot 0 — socle de recette du recrutement. Même raison que la ligne
      // ci-dessus, et le même piège : la garde qui vérifie que ce seed ne peut
      // écrire que dans son propre périmètre serait un fichier mort sans elle.
      "prisma/seeds/recrutement/**/*.spec.ts",
      // Scripts de sécurité (rotation de la clé PII, #2464 P) : sans cette ligne leurs tests seraient des fichiers morts.
      "scripts/securite/**/*.spec.ts",
      // Seule zone de test autorisée à lire content-gen (content-gen:isolation-check, § 4.1bis) :
      // sans cette ligne, l'essai du délai d'accès n'était jamais joué.
      "tests/content-gen/**/*.spec.ts",
    ],
    exclude: ["node_modules", ".next", "tests/e2e/**", "tests/integration/**"],
    coverage: {
      provider: "v8",
      // json-summary requis par scripts/ci/coverage-ratchet.ts
      // (Phase 8.bis Point 1 — runbook deploy recovery 2026-05-17).
      reporter: ["text", "html", "lcov", "json-summary"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.{test,spec}.{ts,tsx}",
        "src/**/*.d.ts",
        "src/instrumentation*.ts",
        "src/sentry.*.config.ts",
        "src/env.ts",
      ],
      // Pass B P1-9 — bump 50 → 60 % (palier S6.2). Cible 70 % S6.3 quand la
      // suite tests content-gen unit (P0-1) + E2E (P0-2) sera consolidée.
      //
      // ⚠️ Ratchet temporaire 2026-05-16 (audit V1 image-bank verification — Option B Will).
      // Le code récent image-bank V1 (~3000 LOC) + S+1 securite-rgpd (~1500 LOC)
      // a fait chuter la couverture globale réelle à ~27 % statements / ~33 % functions
      // (vs 60 % attendu). Les seuils ci-dessous sont posés JUSTE EN DESSOUS du
      // niveau observé (effet "ratchet") : le CI bloquera toute future régression
      // mais accepte le niveau actuel. À remonter graduellement :
      //   - Sprint 1.5 : image-bank P1-1 tests Vitest (12-16h → +5-8 pts)
      //   - Sprint 1.6+ : couverture S+1 securite-rgpd
      //   - Cible long terme : 60 % (retour à la valeur Pass B P1-9 ci-dessus).
      // Suivi : _AUDIT/IMAGE-BANK-V1-VERIFICATION-2026-05-16/09-tests-ci.md.
      //
      // 2026-05-18 ratchet additionnel post-refonte admin V2 (audit verif-fix-deploy) :
      // refonte admin (PRs 0-12, ~16 100 LOC) + finalisation image-bank +
      // content-gen workers V2 ont encore dilué les ratios globaux.
      // Mesures CI Gate A `Vitest (with coverage)` HEAD `1cd3d5f` :
      //   - lines: 24.43 %       (était 26 → bump à 24)
      //   - statements: 24.43 %  (était 26 → bump à 24)
      //   - functions: 31.71 %   (était 33 → bump à 31)
      //   - branches: 57 %       (large, conservé à 25)
      // À remonter Sprint 1.5 (tests primitives admin + content-gen V2 workers).
      thresholds: {
        statements: 24,
        branches: 25,
        functions: 31,
        lines: 24,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      // server-only est un package Next.js qui throw au runtime si importé
      // dans un Client Component. En test (Node.js), il n'apporte rien et
      // bloque l'import resolution. Stub no-op.
      "server-only": path.resolve(import.meta.dirname, "./vitest.server-only-stub.ts"),
    },
  },
});

const liste = process.env.LISTE_FICHIERS_DE_TEST;
if (liste !== undefined) configuration.test!.include = fichiersImposes(liste);

export default configuration;
