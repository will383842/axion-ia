/**
 * CI-GARDE-4 (2026-12-27) — les scripts de `garde-file-pret.yml` sont EXÉCUTÉS avec un faux `gh` :
 * le run d'une PR en brouillon ne compte pas comme CI lourde, et la reprise applique le seuil de jobs
 * en file seulement tant qu'une CI lourde en cours garantit un nouveau passage.
 */
import { describe, expect, it } from "vitest";

import { jouer, scriptDeLEtape, type Route } from "./_faux-gh";

const GARDE = () =>
  scriptDeLEtape("garde-file-pret.yml", "garde", "Mesurer la file, freiner si elle est chargée");
const REPRISE = () =>
  scriptDeLEtape(
    "garde-file-pret.yml",
    "reprise",
    "Relancer les PR en attente, une par place libre",
  );

const recent = new Date().toISOString();
const run = (id: number, sha: string) => ({ id, head_sha: sha, created_at: recent });
const runs = (liste: unknown[]) => ({ workflow_runs: liste });
const huit = (prefixe: string) => Array.from({ length: 8 }, (_, i) => run(i + 1, `${prefixe}${i}`));
const jobsEnFile = (n: number) => ({
  jobs: Array.from({ length: n }, () => ({ status: "queued" })),
});
const ouvertes = (draft: boolean) => huit("sha").map((r) => ({ draft, head: { sha: r.head_sha } }));

const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
/** Huit runs de brouillons, avec leur état et leur âge. */
const ages = (status: string, minutes: number) =>
  huit("sha").map((r) => ({ ...r, status, run_started_at: ilYA(minutes) }));

const ENV = { REPO: "o/r", SEUIL: "8", MAX_CI_LOURDES: "8" };

/** Garde : huit runs de ci.yml en cours, aucun job en file ; `prs` = réponse de `pulls?state=open`. */
function garde(prs: unknown, enCours: unknown[] = huit("sha")) {
  const routes: Route[] = [
    ["/pulls/7$", { labels: [] }],
    ["/pulls\\?state=open", prs],
    ["head_sha=moi", runs([run(99, "moi")].map((r) => ({ ...r, status: "queued" })))],
    ["ci\\.yml/runs\\?status=in_progress", runs(enCours)],
    ["ci\\.yml/runs\\?status=queued", runs([])],
    ["actions/runs\\?status=", runs([])],
    ["/comments", []],
  ];
  return jouer(GARDE(), routes, { ...ENV, PR: "7", HEAD_SHA: "moi" });
}

describe("garde : une PR en brouillon n'est pas une CI lourde", () => {
  it("huit runs de brouillons : la PR reste prête, en UN seul appel `pulls`", () => {
    const r = garde(ouvertes(true));
    expect(r.code, r.journal).toBe(0);
    expect(r.journal).toContain("0 CI lourdes");
    expect(r.journal).toContain("File libre");
    expect(r.appels.filter((a) => a.includes("pulls?state=open"))).toHaveLength(1);
    expect(r.appels.some((a) => a.startsWith("run cancel"))).toBe(false);
  });

  it("huit runs de PR prêtes : comptés, la PR est freinée", () => {
    const r = garde(ouvertes(false));
    expect(r.journal).toContain("8 CI lourdes");
    expect(r.appels).toContain("run cancel 99 -R o/r");
  });

  it("un commit porté aussi par une PR prête compte", () => {
    const r = garde([...ouvertes(true), ...ouvertes(false)]);
    expect(r.journal).toContain("8 CI lourdes");
  });

  it("remise en brouillon pendant sa CI : le run en cours depuis plus de 10 min compte", () => {
    expect(garde(ouvertes(true), ages("in_progress", 30)).journal).toContain("8 CI lourdes");
    expect(garde(ouvertes(true), ages("in_progress", 2)).journal).toContain("0 CI lourdes");
    expect(garde(ouvertes(true), ages("queued", 30)).journal).toContain("0 CI lourdes");
  });

  it("API des PR muette : tout compte, comme avant", () => {
    const r = garde(null);
    expect(r.code, r.journal).toBe(0);
    expect(r.journal).toContain("8 CI lourdes");
    expect(r.appels).toContain("run cancel 99 -R o/r");
  });
});

/** Reprise : une PR (#5) attend ; `lourdes` runs en cours ou en file ; `taches` jobs en file. */
function reprise(o: {
  enCours?: unknown[];
  enFile?: unknown[];
  taches?: number | null;
  prs?: unknown;
  autresEnFile?: unknown[];
}) {
  const routes: Route[] = [
    ["/pulls\\?state=open", o.prs ?? []],
    [
      "/issues\\?labels=attente-file",
      [{ number: 5, created_at: recent, labels: [], user: {}, pull_request: {} }],
    ],
    ["/pulls/5$", { draft: false, head: { sha: "p5" } }],
    ["head_sha=p5", runs([{ id: 500, conclusion: "cancelled" }])],
    ["ci\\.yml/runs\\?status=in_progress", runs(o.enCours ?? [])],
    ["ci\\.yml/runs\\?status=queued", runs(o.enFile ?? [])],
    ["actions/runs\\?status=in_progress", o.taches === null ? null : runs([run(1, "x")])],
    ["actions/runs\\?status=queued", runs(o.autresEnFile ?? [])],
    ["/jobs", jobsEnFile(o.taches ?? 0)],
  ];
  return jouer(REPRISE(), routes, { ...ENV, FINI: "900" });
}
const RELANCE = "run rerun 500 -R o/r";

describe("reprise : même seuil de jobs en file que le garde", () => {
  it("file pleine avec une CI lourde en cours : rien ; file vidée : relance", () => {
    const pleine = reprise({ enCours: [run(1, "a")], taches: 8 });
    expect(pleine.code, pleine.journal).toBe(0);
    expect(pleine.appels).not.toContain(RELANCE);
    // La PR garde son label : elle reste dans la liste du prochain passage.
    expect(pleine.appels.some((a) => a.includes("DELETE"))).toBe(false);

    const vide = reprise({ enCours: [run(1, "a")], taches: 7 });
    expect(vide.appels).toContain(RELANCE);
  });

  it("arrête de compter dès le seuil : un seul run interrogé, même décision", () => {
    const autresEnFile = [run(2, "y"), run(3, "z")];
    const r = reprise({ enCours: [run(1, "a")], taches: 8, autresEnFile });
    expect(r.appels.filter((a) => a.includes("/jobs"))).toHaveLength(1);
    expect(r.appels.some((a) => a.includes("actions/runs?status=in_progress"))).toBe(false);
    expect(r.appels).not.toContain(RELANCE);
  });

  it("la reprise compte aussi le run lourd d'une PR remise en brouillon", () => {
    const prs = ouvertes(true);
    expect(reprise({ enCours: ages("in_progress", 30), prs }).appels).not.toContain(RELANCE);
  });

  it("jamais bloquée : sans CI lourde en cours, la file pleine n'empêche pas la relance", () => {
    expect(reprise({ taches: 30 }).appels).toContain(RELANCE);
    // Un run seulement `queued` (fantôme possible) ne garantit aucun passage futur.
    expect(reprise({ enFile: [run(1, "a")], taches: 30 }).appels).toContain(RELANCE);
  });

  it("le run qui vient de finir, encore listé par l'API, ne retient personne", () => {
    expect(reprise({ enCours: [run(900, "a")], taches: 30 }).appels).toContain(RELANCE);
  });

  it("un brouillon en cours ne retient personne", () => {
    const prs = [{ draft: true, head: { sha: "a" } }];
    expect(reprise({ enCours: [run(1, "a")], taches: 30, prs }).appels).toContain(RELANCE);
  });

  it("file impossible à mesurer : relance comme avant", () => {
    expect(reprise({ enCours: [run(1, "a")], taches: null }).appels).toContain(RELANCE);
  });

  it("le plafond de CI lourdes reste appliqué", () => {
    expect(reprise({ enCours: huit("a") }).appels).not.toContain(RELANCE);
  });
});
