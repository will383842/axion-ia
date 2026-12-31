/** « Alertes ops » : une mise en ligne ratée se voit, une seule alerte par panne. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ETAPE_ENVOI,
  JOB_SITE,
  JOB_WORKER,
  lireAlertesCoolify,
  lireAlertesMisesEnLigne,
  viderMemoire,
} from "../pannes";

const MAINTENANT = new Date("2026-12-30T22:00:00Z");

type Run = {
  id: number;
  head_sha: string;
  created_at: string;
  conclusion: "success" | "failure";
  minutes?: number;
  /** construction : rien envoyé ; controle : site en ligne ; worker : worker en échec ; saute : rien à faire */
  genre: "construction" | "controle" | "worker" | "saute" | "en-ligne";
};

function jobs(run: Run) {
  const envoye = ["controle", "worker", "en-ligne"].includes(run.genre);
  const construction = run.genre === "construction";
  return [
    { name: "Build & push image to GHCR", conclusion: construction ? "failure" : "success" },
    {
      name: JOB_SITE,
      conclusion: construction ? "skipped" : "success",
      steps: [{ name: ETAPE_ENVOI, conclusion: envoye ? "success" : "skipped" }],
    },
    { name: JOB_WORKER, conclusion: run.genre === "worker" ? "failure" : "success" },
    {
      name: "Warm edge cache (full indexable surface)",
      conclusion: run.genre === "controle" ? "failure" : "success",
    },
  ];
}

function fauxGitHub(runs: Run[], opts: { statut?: number; jobsEnPanne?: boolean } = {}) {
  const enveloppe = (r: Run) => ({
    id: r.id,
    head_sha: r.head_sha,
    created_at: r.created_at,
    run_started_at: r.created_at,
    updated_at: new Date(Date.parse(r.created_at) + (r.minutes ?? 20) * 60_000).toISOString(),
    conclusion: r.conclusion,
    html_url: `https://github.com/x/y/actions/runs/${r.id}`,
  });
  const appels = vi.fn(async (entree: string) => {
    if (opts.statut) return new Response("", { status: opts.statut });
    const url = new URL(entree);
    const m = url.pathname.match(/\/runs\/(\d+)\/jobs$/);
    if (m) {
      if (opts.jobsEnPanne) return new Response("", { status: 500 });
      return Response.json({ jobs: jobs(runs.find((r) => r.id === Number(m[1]))!) });
    }
    const voulu = url.searchParams.get("status");
    const creation = url.searchParams.get("created") ?? "";
    const [de, a] = creation.startsWith(">=")
      ? [creation.slice(2), "9999"]
      : (creation.split("..") as [string, string]);
    const l = runs
      .filter((r) => r.conclusion === voulu)
      .filter((r) => r.created_at >= de && r.created_at <= a)
      .sort((x, y) => y.created_at.localeCompare(x.created_at));
    const parPage = Number(url.searchParams.get("per_page") ?? "30");
    const page = Number(url.searchParams.get("page") ?? "1");
    return Response.json({
      total_count: l.length,
      workflow_runs: l.slice((page - 1) * parPage, page * parPage).map(enveloppe),
    });
  });
  vi.stubGlobal("fetch", appels);
  return appels;
}

const run = (
  id: number,
  heure: string,
  genre: Run["genre"],
  conclusion: Run["conclusion"] = ["construction", "controle", "worker"].includes(genre)
    ? "failure"
    : "success",
  minutes?: number,
): Run => ({
  id,
  head_sha: `${id}`.padStart(8, "a") + "0".repeat(32),
  created_at: `2026-12-30T${heure}:00Z`,
  genre,
  conclusion,
  ...(minutes === undefined ? {} : { minutes }),
});

afterEach(() => {
  vi.unstubAllGlobals();
  viderMemoire();
});

describe("mises en ligne ratées (passages GitHub)", () => {
  it("un échec à la construction, jamais vu par Coolify, donne une alerte critique", async () => {
    fauxGitHub([run(1, "19:44", "construction")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.err).toBeNull();
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({ severity: "critical", title: "Mise en ligne en échec" });
    expect(r.alerts[0]!.detail).toContain("Build & push image to GHCR");
  });

  it("plusieurs échecs de suite, un passage sauté entre eux : une seule alerte", async () => {
    fauxGitHub([
      run(1, "19:44", "construction"),
      run(2, "19:47", "saute", "success", 1),
      run(3, "19:51", "construction"),
      run(4, "20:16", "construction"),
    ]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]!.severity).toBe("critical");
    expect(r.alerts[0]!.detail).toContain("3 passages en échec");
  });

  it("un passage long mais qui n'a rien envoyé ne rétablit pas la panne", async () => {
    fauxGitHub([run(1, "19:44", "construction"), run(2, "19:47", "saute")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts[0]!.severity).toBe("critical");
  });

  it("la panne rétablie reste visible, en information", async () => {
    fauxGitHub([run(1, "19:44", "construction"), run(2, "20:47", "en-ligne")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({
      severity: "info",
      title: "Mise en ligne ratée, puis rétablie",
    });
  });

  it("deux pannes séparées par une mise en ligne : deux alertes", async () => {
    fauxGitHub([
      run(1, "10:00", "construction"),
      run(2, "11:00", "en-ligne"),
      run(3, "12:00", "construction"),
    ]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts.map((a) => a.severity).sort()).toEqual(["critical", "info"]);
  });

  it("site en ligne mais contrôle en échec : avertissement, et la panne précédente est close", async () => {
    fauxGitHub([run(1, "19:44", "construction"), run(2, "20:54", "controle")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts.map((a) => a.severity).sort()).toEqual(["info", "warning"]);
  });

  it("worker non mis à jour : critique", async () => {
    fauxGitHub([run(1, "19:44", "worker")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts[0]).toMatchObject({
      severity: "critical",
      title: "Site en ligne, worker non mis à jour",
    });
  });

  it("détail illisible : l'échec reste signalé, sans affirmer que le site n'est pas en ligne", async () => {
    fauxGitHub([run(1, "19:44", "construction")], { jobsEnPanne: true });
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts[0]).toMatchObject({
      severity: "warning",
      title: "Passage en échec, détail non lu",
    });
    expect(r.limite).toContain("Détail de 1 passage en échec non lu");
  });

  it("la première mise en ligne est trouvée même derrière plus de 100 succès", async () => {
    const sautes = Array.from({ length: 150 }, (_, i) =>
      run(100 + i, `12:${String(Math.floor(i / 3)).padStart(2, "0")}`, "saute", "success", 1),
    );
    fauxGitHub([run(1, "10:00", "construction"), run(2, "10:46", "en-ligne"), ...sautes]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]!.severity).toBe("info");
    expect(r.alerts[0]!.detail).toContain("rétablie le 30/12/2026 12:06");
  });

  it("une panne de plusieurs jours : la recherche avance jour par jour", async () => {
    const vieux = { ...run(1, "10:00", "construction"), created_at: "2026-12-24T10:00:00Z" };
    const retour = { ...run(2, "12:46", "en-ligne"), created_at: "2026-12-26T12:46:00Z" };
    fauxGitHub([vieux, retour]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts[0]!.severity).toBe("info");
    expect(r.alerts[0]!.detail).toContain("26/12/2026");
  });

  it("retour non vérifié : dit, et jamais présenté comme rétabli", async () => {
    const douteux = Array.from({ length: 8 }, (_, i) => run(10 + i, `12:0${i}`, "saute"));
    fauxGitHub([run(1, "10:00", "construction"), ...douteux]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts[0]!.severity).toBe("critical");
    expect(r.alerts[0]!.detail).toContain("retour non vérifié");
  });

  it("worker raté puis remis à jour par un passage suivant : refermé", async () => {
    fauxGitHub([run(1, "19:44", "worker"), run(2, "20:47", "en-ligne")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({
      severity: "info",
      title: "Worker non mis à jour, puis rétabli",
    });
  });

  it("worker : la date de retour est celle du premier succès, pas d'un échec ultérieur", async () => {
    fauxGitHub([
      run(1, "05:00", "worker"),
      run(2, "05:36", "en-ligne"),
      run(3, "21:12", "controle"),
    ]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    const worker = r.alerts.find((a) => a.title.startsWith("Worker"));
    // 05:56 UTC = 06:56 à Paris.
    expect(worker?.detail).toContain("rétabli le 30/12/2026 06:56:00");
  });

  it("worker : sans succès avant lui, l'échec ultérieur au worker à jour referme", async () => {
    fauxGitHub([run(1, "05:00", "worker"), run(3, "21:12", "controle")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    const worker = r.alerts.find((a) => a.title.startsWith("Worker"));
    expect(worker?.title).toBe("Worker non mis à jour, puis rétabli");
    expect(worker?.detail).toContain("rétabli le 30/12/2026 22:32:00");
  });

  it("seuls les commits jamais mis en ligne masquent une alerte Coolify", async () => {
    fauxGitHub([run(1, "19:44", "construction"), run(2, "20:54", "controle")]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.commits).toEqual([run(1, "19:44", "construction").head_sha]);
  });

  it("la page dit que les passages annulés ne sont pas listés", async () => {
    fauxGitHub([]);
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.limite).toContain("annulés");
  });

  it("GitHub muet : la page le sait, jamais « aucun problème »", async () => {
    fauxGitHub([], { statut: 403 });
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.err).toBe("HTTP 403");
    expect(r.alerts).toEqual([]);
  });

  it("au-delà de la limite de lecture, la page le dit", async () => {
    fauxGitHub(
      Array.from({ length: 12 }, (_, i) => run(i + 1, `1${i % 10}:0${i % 6}`, "construction")),
    );
    const r = await lireAlertesMisesEnLigne(MAINTENANT);
    expect(r.limite).toContain("10");
    expect(r.limite).toContain("12");
  });

  it("deux visites rapprochées ne relisent pas GitHub", async () => {
    const f = fauxGitHub([run(1, "19:44", "construction")]);
    await lireAlertesMisesEnLigne(MAINTENANT);
    const appels = f.mock.calls.length;
    await lireAlertesMisesEnLigne(new Date(MAINTENANT.getTime() + 60_000));
    expect(f.mock.calls.length).toBe(appels);
  });

  it("les noms lus existent dans le workflow de mise en ligne", () => {
    const yml = readFileSync(
      resolve(process.cwd(), ".github/workflows/deploy-coolify.yml"),
      "utf8",
    );
    expect(yml).toContain(`name: ${JOB_SITE}`);
    expect(yml).toContain(`name: ${JOB_WORKER}`);
    expect(yml).toContain(`- name: ${ETAPE_ENVOI}`);
  });
});

describe("historique Coolify de l'application", () => {
  const cible = { url: "https://coolify.invalid", jeton: "t", appUuid: "abc" };
  const d = (status: string, heure: string, commit = "c0ffee00") => ({
    status,
    commit,
    created_at: `2026-12-30T${heure}:00Z`,
    deployment_uuid: `u-${heure}`,
  });
  const repond = (corps: unknown, status = 200) => {
    const f = vi.fn(async (_u: string) => new Response(JSON.stringify(corps), { status }));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("lit l'historique de l'application, pas la liste des déploiements en cours", async () => {
    const f = repond({ count: 1, deployments: [d("failed", "19:00")] });
    const r = await lireAlertesCoolify(cible, [], MAINTENANT);
    expect(f.mock.calls[0]![0]).toBe(
      "https://coolify.invalid/api/v1/deployments/applications/abc?skip=0&take=20",
    );
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]!.severity).toBe("critical");
  });

  it("une alerte par panne, puis information une fois rétablie", async () => {
    repond({ deployments: [d("failed", "19:30"), d("failed", "19:00")] });
    expect((await lireAlertesCoolify(cible, [], MAINTENANT)).alerts).toHaveLength(1);
    repond({ deployments: [d("finished", "20:00"), d("failed", "19:00")] });
    const r = await lireAlertesCoolify(cible, [], MAINTENANT);
    expect(r.alerts.map((a) => a.severity)).toEqual(["info"]);
  });

  it("ne répète pas un commit déjà signalé par GitHub", async () => {
    repond({ deployments: [d("failed", "19:00", "abcdef12")] });
    const r = await lireAlertesCoolify(cible, ["abcdef1234567890"], MAINTENANT);
    expect(r.alerts).toEqual([]);
  });

  it("réponse d'une forme inconnue : illisible, jamais « aucun problème »", async () => {
    repond({ message: "?" });
    const r = await lireAlertesCoolify(cible, [], MAINTENANT);
    expect(r.err).toBe("réponse illisible");
  });
});
