import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  LISTES,
  extraireLiensFiches,
  verifierListesPleines,
} from "../../../scripts/ci/verifier-listes-pleines.mjs";

const pleine = (section: string) =>
  `<a href="/fr/${section}/une-fiche">x</a><a href="/fr/${section}/page/2">suite</a>`;
const coquille = `<a href="/fr/appel">RDV</a><a href="/fr/connaissances/page/2">2</a><a href="/fr/blog/categorie/ia">cat</a>`;

function faux(etat: Record<string, string>, onPost?: (chemins: string[]) => void) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST" && url.endsWith("/api/internal/revalidate")) {
      const { paths } = JSON.parse(String(init.body)) as { paths: string[] };
      onPost?.(paths);
      return new Response("{}", { status: 200 });
    }
    if (url.includes("cloudflare.com")) return new Response("{}", { status: 200 });
    const chemin = new URL(url).pathname;
    return new Response(etat[chemin] ?? "", { status: etat[chemin] === undefined ? 404 : 200 });
  });
}
const toutPlein = () =>
  Object.fromEntries(
    LISTES.map((l: { chemin: string; section: string }) => [l.chemin, pleine(l.section)]),
  );
const base = { pause: async () => {}, log: () => {}, tentatives: 3 };

describe("extraireLiensFiches", () => {
  it("compte les fiches, pas la pagination, les taxonomies ni les flux", () => {
    expect(extraireLiensFiches(coquille, "connaissances")).toEqual([]);
    expect(extraireLiensFiches(coquille, "blog")).toEqual([]);
    expect(extraireLiensFiches(pleine("blog"), "blog")).toEqual(["une-fiche"]);
    expect(extraireLiensFiches(`<a href="/fr/actualites/feed.xml">`, "actualites")).toEqual([]);
  });
  it("couvre les 8 listes touchées", () => {
    expect(LISTES.map((l: { chemin: string }) => l.chemin)).toEqual([
      "/fr/connaissances",
      "/fr/connaissances/page/2",
      "/fr/connaissances/page/3",
      "/fr/connaissances/page/4",
      "/fr/connaissances/page/5",
      "/fr/blog",
      "/fr/blog/page/2",
      "/fr/actualites",
    ]);
  });
});

describe("verifierListesPleines", () => {
  it("réussit sans rien relancer quand tout est plein", async () => {
    const f = faux(toutPlein());
    const r = await verifierListesPleines({ ...base, secret: "s", fetchImpl: f as never });
    expect(r.ok).toBe(true);
    expect(f.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toBe(
      false,
    );
  });

  it("revalide les seules listes vides puis réussit une fois repeuplées", async () => {
    const etat = { ...toutPlein(), "/fr/blog": coquille, "/fr/actualites": coquille };
    const postes: string[][] = [];
    const f = faux(etat, (p) => {
      postes.push(p);
      etat["/fr/blog"] = pleine("blog");
      etat["/fr/actualites"] = pleine("actualites");
    });
    const r = await verifierListesPleines({
      ...base,
      secret: "s",
      fetchImpl: f as never,
      cf: { token: "t", zone: "z" } as never,
    });
    expect(r.ok).toBe(true);
    expect(r.reparees).toBe(true);
    expect(postes).toEqual([["/fr/blog", "/fr/actualites"]]);
    expect(f.mock.calls.some(([u]) => String(u).includes("cloudflare.com"))).toBe(true);
  });

  it("échoue clairement si une liste reste vide, 404 compris", async () => {
    const etat = { ...toutPlein(), "/fr/connaissances/page/3": coquille };
    delete (etat as Record<string, string>)["/fr/blog/page/2"];
    const r = await verifierListesPleines({ ...base, secret: "s", fetchImpl: faux(etat) as never });
    expect(r.ok).toBe(false);
    expect(r.vides.map((v: { chemin: string }) => v.chemin)).toEqual([
      "/fr/connaissances/page/3",
      "/fr/blog/page/2",
    ]);
  });

  it("sans secret : échoue sans tenter de réparer", async () => {
    const f = faux({ ...toutPlein(), "/fr/blog": coquille });
    const r = await verifierListesPleines({ ...base, secret: "", fetchImpl: f as never });
    expect(r.ok).toBe(false);
    expect(r.sansSecret).toBe(true);
    expect(f.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toBe(
      false,
    );
  });

  it("une erreur réseau compte comme liste vide, sans lever", async () => {
    const f = vi.fn(async () => {
      throw new Error("réseau");
    });
    const r = await verifierListesPleines({
      ...base,
      secret: "",
      fetchImpl: f as never,
    });
    expect(r.ok).toBe(false);
    expect(r.vides).toHaveLength(LISTES.length);
  });
});

describe("deploy-coolify.yml", () => {
  const wf = readFileSync(path.join(process.cwd(), ".github/workflows/deploy-coolify.yml"), "utf8");
  it("lance le contrôle dans le job warm, sans sauter les étapes suivantes, et rend l'échec en dernière étape", () => {
    const i = wf.indexOf("Contrôler que les listes portent des fiches");
    expect(i).toBeGreaterThan(wf.indexOf("  warm:"));
    const etape = wf.slice(i, wf.indexOf("# ── Hubs villes pré-rendus"));
    expect(etape).toContain("node /tmp/verifier-listes-pleines.mjs");
    expect(etape).toContain("id: listes");
    expect(etape).toContain("continue-on-error: true");
    expect(etape).toContain("timeout-minutes: 8");
    const debutWarm = wf.indexOf("\n  warm:");
    const finWarm = wf.indexOf("\n  notify:");
    const warm = wf.slice(debutWarm, finWarm);
    const derniere = warm.lastIndexOf("      - name: ");
    const bloc = warm.slice(derniere);
    expect(bloc).toContain("name: Echec si listes vides");
    expect(bloc).toContain("if: ${{ !cancelled() && steps.listes.outcome == 'failure' }}");
    expect(bloc).toContain("run: exit 1");
  });
});
