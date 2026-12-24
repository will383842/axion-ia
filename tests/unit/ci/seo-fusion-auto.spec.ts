/** P-autonomie-7 : le programme de fusion et son workflow. GitHub et le site sont simulés. */
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { executer } from "../../../scripts/ci/seo-fusion-auto";
import { CONTEXTES_EXIGES } from "@/server/seo-pilotage/fusion-auto/regles";

const DEPOT = "will383842/axion-ia";
const SHA = "a".repeat(40);
const AUTRE = "b".repeat(40);
const CLE = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
}).privateKey;
const ENV = {
  SEO_FUSION_AUTO: "true",
  SEO_FUSION_APP_ID: "123",
  SEO_FUSION_APP_CLE: CLE,
  SEO_EQUIPE_JETON: "jeton-equipe",
  GH_TOKEN: "jeton-lecture",
  GITHUB_REPOSITORY: DEPOT,
  GITHUB_API_URL: "https://api.test",
  GITHUB_RUN_ID: "77",
  GITHUB_REF: "refs/heads/main",
  SITE_URL: "https://site.test",
};

const pr = (o: object = {}) => ({
  number: 5,
  state: "open",
  draft: false,
  head: { ref: "seo-equipe/2026-S52-plan", sha: SHA, repo: { full_name: DEPOT } },
  base: { ref: "main", repo: { full_name: DEPOT } },
  ...o,
});
const vert = CONTEXTES_EXIGES.map((name, id) => ({
  id,
  name,
  status: "completed",
  conclusion: "success",
  app: { id: 15368 },
}));

interface Monde {
  prs?: unknown[];
  commentaire?: string;
  controles?: unknown[];
  fichiers?: unknown[];
  droits?: Record<string, string>;
  branches?: string[];
  fusion?: { status: number; corps: unknown };
  reservation?: { status: number; corps: unknown };
  enCours?: { pr: number; sha: string; perimee: boolean };
  dejaFusionnee?: boolean;
}

async function jouer(m: Monde = {}, env: Record<string, string | undefined> = ENV) {
  const appels: { methode: string; url: string; jeton: string; corps: Record<string, unknown> }[] =
    [];
  const f = (async (entree: string, init: RequestInit) => {
    const url = String(entree);
    const methode = init.method ?? "GET";
    const corps = init.body ? JSON.parse(String(init.body)) : {};
    const jeton = (init.headers as Record<string, string>)["authorization"]!.slice(7);
    appels.push({ methode, url, jeton, corps });
    const rep = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url.startsWith("https://site.test")) {
      if (methode === "GET") return rep({ ok: true, en_cours: m.enCours ?? null });
      if (corps.action === "reserver" && m.reservation)
        return rep(m.reservation.corps, m.reservation.status);
      return rep({ ok: true });
    }
    const chemin = url.replace(`https://api.test/repos/${DEPOT}`, "");
    if (chemin === "/environments/fusion-auto")
      return rep({
        deployment_branch_policy:
          m.branches?.length === 0 ? null : { custom_branch_policies: true },
      });
    if (chemin.endsWith("/deployment-branch-policies"))
      return rep({ branch_policies: (m.branches ?? ["main"]).map((name) => ({ name })) });
    if (chemin === "/installation")
      return rep({ id: 9, permissions: m.droits ?? { contents: "write", metadata: "read" } });
    if (url.endsWith("/access_tokens")) return rep({ token: "jeton-app" }, 201);
    if (chemin.startsWith("/pulls?")) return rep(m.prs ?? [pr()]);
    if (chemin.includes("/comments"))
      return rep([
        {
          body: m.commentaire ?? `VERDICT-FUSION BON ${SHA} absente_du_plan`,
          user: { login: "will383842", type: "User" },
        },
      ]);
    if (chemin.includes("/check-runs")) return rep({ check_runs: m.controles ?? vert });
    if (chemin.startsWith("/compare/"))
      return rep({
        files: m.fichiers ?? [
          {
            filename: "src/app/sitemap.ts",
            status: "modified",
            additions: 0,
            deletions: 1,
            patch: '@@ -1,3 +1,2 @@\n  a\n-  "/une-page",\n  b',
          },
        ],
      });
    if (chemin.endsWith("/merge"))
      return rep(m.fusion?.corps ?? { merged: true }, m.fusion?.status ?? 200);
    if (/^\/pulls\/\d+$/.test(chemin)) return rep({ merged: m.dejaFusionnee ?? false });
    return rep({}, 404);
  }) as unknown as typeof fetch;
  const lignes: string[] = [];
  const code = await executer(env, f, (l) => lignes.push(l));
  const actions = appels
    .filter((a) => a.url.startsWith("https://site.test") && a.methode === "POST")
    .map((a) => a.corps);
  return {
    code,
    appels,
    actions,
    dit: lignes.join("\n"),
    fusions: appels.filter((a) => a.url.endsWith("/merge")),
  };
}

describe("fusion permise", () => {
  it("fusionne le commit relu avec le seul jeton de l'App, puis conclut", async () => {
    const r = await jouer();
    expect(r.code).toBe(0);
    expect(r.fusions).toHaveLength(1);
    expect(r.fusions[0]).toMatchObject({
      jeton: "jeton-app",
      corps: { sha: SHA, merge_method: "squash", commit_title: "seo(auto): absente_du_plan (#5)" },
    });
    expect(r.actions).toEqual([
      expect.objectContaining({ action: "reserver", sha: SHA, chemins: ["/fr/une-page"] }),
      expect.objectContaining({ action: "conclure", etat: "fusionnee" }),
    ]);
    expect(r.dit).not.toContain("une-page");
  });

  it("une seule fusion par passage, même avec deux PR prêtes", async () => {
    expect((await jouer({ prs: [pr(), pr({ number: 6 })] })).fusions).toHaveLength(1);
  });

  it("le jeton demandé est borné à ce dépôt et à un droit", async () => {
    const a = (await jouer()).appels.find((x) => x.url.endsWith("/access_tokens"));
    expect(a?.corps).toEqual({ repositories: ["axion-ia"], permissions: { contents: "write" } });
  });
});

describe("rien ne fusionne", () => {
  it("éteint (absent, vide ou autre que « true ») : aucun appel", async () => {
    for (const v of [undefined, "", "1", "TRUE"]) {
      const r = await jouer({}, { ...ENV, SEO_FUSION_AUTO: v });
      expect(r.code).toBe(0);
      expect(r.appels).toEqual([]);
    }
  });

  it.each(["SEO_FUSION_APP_ID", "SEO_FUSION_APP_CLE"])(
    "App absente (%s) : le dit, aucun appel, aucun autre jeton",
    async (cle) => {
      const r = await jouer({}, { ...ENV, [cle]: "" });
      expect(r.code).toBe(1);
      expect(r.appels).toEqual([]);
      expect(r.dit).toContain("App GitHub dédiée absente");
    },
  );

  it("App trop puissante, ou sans droit d'écrire", async () => {
    for (const droits of [
      { contents: "write", metadata: "read", workflows: "write" },
      { contents: "write", metadata: "read", administration: "write" },
      { contents: "read", metadata: "read" },
    ]) {
      const r = await jouer({ droits });
      expect(r.code).toBe(1);
      expect(r.fusions).toEqual([]);
      expect(r.actions).toEqual([]);
    }
  });

  it("clé lisible depuis une autre branche que main", async () => {
    for (const branches of [[], ["main", "*"], ["seo/*"]])
      expect((await jouer({ branches })).fusions).toEqual([]);
  });

  it("lancé hors de main", async () => {
    expect((await jouer({}, { ...ENV, GITHUB_REF: "refs/heads/x" })).appels).toEqual([]);
  });

  it.each<[string, Monde]>([
    ["fork", { prs: [pr({ head: { ...pr().head, repo: { full_name: "pirate/axion-ia" } } })] }],
    ["fork", { prs: [pr({ head: { ...pr().head, repo: null } })] }],
    ["brouillon", { prs: [pr({ draft: true })] }],
    ["sans_relecture", { commentaire: "bon pour fusion" }],
    // La tête a changé depuis la relecture.
    ["sans_relecture", { prs: [pr({ head: { ...pr().head, sha: AUTRE } })] }],
    ["relecture_refus", { commentaire: `VERDICT-FUSION REFUS ${SHA}` }],
    [
      "ci_rouge",
      { controles: [...vert, { ...vert[0], id: 50, name: "x", conclusion: "failure" }] },
    ],
    ["ci_incomplete", { controles: vert.slice(1) }],
    [
      "chemin",
      {
        fichiers: [
          {
            filename: ".github/workflows/ci.yml",
            status: "modified",
            additions: 1,
            deletions: 0,
            patch: "+a",
          },
        ],
      },
    ],
  ])("%s : refus tracé, aucune fusion", async (motif, monde) => {
    const r = await jouer(monde);
    expect(r.fusions).toEqual([]);
    expect(r.actions).toEqual([expect.objectContaining({ action: "refus", motif })]);
    expect(r.dit).toContain(motif);
  });

  it("refus du site (disjoncteur, plafond…), ou site en panne", async () => {
    for (const reservation of [
      { status: 409, corps: { ok: false, motif: "disjoncteur" } },
      { status: 503, corps: {} },
      { status: 200, corps: { ok: false } },
    ])
      expect((await jouer({ reservation })).fusions).toEqual([]);
  });

  it("une autre fusion est en cours", async () => {
    const r = await jouer({ enCours: { pr: 4, sha: AUTRE, perimee: false } });
    expect(r.fusions).toEqual([]);
  });
});

describe("tête qui change entre le verdict et la fusion, issue incertaine", () => {
  it("GitHub refuse (409) : conclu « échouée », rouge", async () => {
    const r = await jouer({
      fusion: { status: 409, corps: { message: "Head branch was modified" } },
    });
    expect(r.code).toBe(1);
    expect(r.actions.at(-1)).toMatchObject({ action: "conclure", etat: "echouee" });
  });

  it("panne pendant la fusion : la réservation reste ouverte", async () => {
    const r = await jouer({ fusion: { status: 502, corps: {} } });
    expect(r.code).toBe(1);
    expect(r.actions.map((a) => a["action"])).toEqual(["reserver"]);
  });

  it("réservation ancienne : GitHub dit si la PR est fusionnée", async () => {
    for (const [dejaFusionnee, etat] of [
      [true, "fusionnee"],
      [false, "echouee"],
    ] as const) {
      const r = await jouer({
        prs: [],
        dejaFusionnee,
        enCours: { pr: 4, sha: AUTRE, perimee: true },
      });
      expect(r.actions).toEqual([expect.objectContaining({ action: "conclure", pr: 4, etat })]);
    }
  });
});

describe("workflow seo-fusion-auto.yml", () => {
  const yaml = readFileSync(".github/workflows/seo-fusion-auto.yml", "utf8");
  const actif = yaml.replace(/^\s*#.*$/gm, "");

  it("éteint sans SEO_FUSION_AUTO, depuis main, dans l'environnement limité, un seul à la fois", () => {
    expect(actif).toContain(
      "if: >-\n      vars.SEO_FUSION_AUTO == 'true' && github.ref == 'refs/heads/main'",
    );
    expect(actif).toContain("environment: fusion-auto");
    expect(actif).toMatch(/group: seo-fusion-auto\n\s+cancel-in-progress: false/);
  });

  it("ne récupère ni n'exécute rien de la PR", () => {
    expect(actif).not.toMatch(/pull_request_target|pull_request:|workflow_run|head[._](sha|ref)/);
    expect(actif.match(/ref: .*/g)).toEqual(["ref: ${{ github.sha }}"]);
    expect(actif).toContain("persist-credentials: false");
    // Le texte du commentaire ne sert qu'à la condition, jamais dans une commande.
    expect(actif.match(/comment\.body/g)).toHaveLength(1);
    expect(actif.match(/^\s+run: .*$/gm)?.map((l) => l.trim())).toEqual([
      "run: pnpm install --frozen-lockfile --ignore-scripts",
      "run: node --import tsx scripts/ci/seo-fusion-auto.ts",
    ]);
  });

  it("jeton du workflow en lecture seule ; la clé n'est donnée qu'à la dernière étape", () => {
    expect(actif).toContain("\npermissions: {}\n");
    expect(actif).not.toMatch(/: write/);
    expect(actif.match(/secrets\.SEO_FUSION_APP_CLE/g)).toHaveLength(1);
    expect(actif.indexOf("secrets.")).toBeGreaterThan(actif.indexOf("pnpm install"));
    expect(actif).not.toMatch(/ANTHROPIC|API_KEY/);
  });

  it("les contextes exigés existent dans ci.yml", () => {
    const ci = readFileSync(".github/workflows/ci.yml", "utf8");
    for (const nom of CONTEXTES_EXIGES) expect(ci).toContain(`name: ${nom}\n`);
  });
});
