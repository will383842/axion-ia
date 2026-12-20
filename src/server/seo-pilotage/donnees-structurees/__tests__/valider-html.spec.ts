// @vitest-environment node
import { describe, expect, it } from "vitest";
import { validerHtml, extraireJsonLd } from "../valider-html";
import { typeGoogle } from "../types-google";
import { jsonldValidateurActif, resoudrePrefixes, tacheJsonldValidateur } from "../tache";
import { TEMOINS } from "../temoins";

const page = (...blocs: string[]): string =>
  `<html><head>${blocs.map((b) => `<script type="application/ld+json">${b}</script>`).join("")}<script>var x=1</script></head></html>`;

const regles = (h: string, o = {}) => validerHtml(h, o).constats.map((c) => c.regle);

describe("validerHtml — une règle, un test", () => {
  it("n'extrait que les scripts application/ld+json", () => {
    expect(extraireJsonLd(page('{"@type":"Organization"}'))).toHaveLength(1);
  });
  it("JSON non analysable = erreur", () => {
    const r = validerHtml(page("{pas du json"));
    expect(r.verdict).toBe("erreur");
    expect(regles(page("{pas du json"))).toContain("json-illisible");
  });
  it("type retiré = avertissement (FAQPage, HowTo)", () => {
    const faq = validerHtml(page('{"@type":"FAQPage","mainEntity":[{"@type":"Question"}]}'));
    expect(faq.verdict).toBe("avertissement");
    expect(regles(page('{"@type":"HowTo","name":"a","step":[{}]}'))).toContain("type-retire");
  });
  it("QAPage hors forum = erreur, en forum = pas d'erreur de cette règle", () => {
    const h = page('{"@type":"QAPage","mainEntity":{"@type":"Question"}}');
    expect(regles(h)).toContain("qapage-hors-forum");
    expect(regles(h, { forum: true })).not.toContain("qapage-hors-forum");
  });
  it("JobPosting sans jobLocation ni TELECOMMUTE = erreur", () => {
    const base =
      '"@type":"JobPosting","title":"t","description":"d","datePosted":"2026-12-01","hiringOrganization":{"name":"o"}';
    expect(regles(page(`{${base}}`))).toContain("jobposting-sans-lieu");
    expect(regles(page(`{${base},"jobLocationType":"TELECOMMUTE"}`))).not.toContain(
      "jobposting-sans-lieu",
    );
    expect(regles(page(`{${base},"jobLocation":{"@type":"Place"}}`))).not.toContain(
      "jobposting-sans-lieu",
    );
  });
  it("propriété requise absente = erreur", () => {
    expect(regles(page('{"@type":"BreadcrumbList"}'))).toContain("champ-requis");
  });
  it("type attendu absent = erreur, sauf absence voulue", () => {
    const h = page('{"@type":"WebPage"}');
    expect(regles(h, { attendus: ["BreadcrumbList"] })).toContain("type-attendu-absent");
    expect(
      regles(h, { attendus: ["BreadcrumbList"], absencesVoulues: ["BreadcrumbList"] }),
    ).toEqual([]);
  });
  it("lit les @graph et un HTML propre est ok", () => {
    const r = validerHtml(page('{"@graph":[{"@type":"Organization"},{"@type":"WebPage"}]}'));
    expect(r.verdict).toBe("ok");
    expect(r.types).toEqual(["Organization", "WebPage"]);
  });
});

describe("types Google", () => {
  it("FAQPage retiré en 2026, HowTo en 2023, QAPage restreint", () => {
    expect(typeGoogle("FAQPage")).toMatchObject({
      statut: "retire",
      date: "2026",
      afficheParGoogle: false,
    });
    expect(typeGoogle("HowTo")).toMatchObject({ statut: "retire", date: "2023" });
    expect(typeGoogle("QAPage")?.statut).toBe("restreint");
    expect(typeGoogle("constructor")).toBeUndefined();
  });
});

describe("tâche jsonld-validateur", () => {
  it("éteinte par défaut : saute sans requête", async () => {
    let appels = 0;
    const r = await tacheJsonldValidateur({
      prisma: {} as never,
      env: {},
      fetchImpl: (async () => {
        appels++;
        return new Response("");
      }) as typeof fetch,
    });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(appels).toBe(0);
    expect(jsonldValidateurActif({ JSONLD_VALIDATEUR_ENABLED: "TRUE" })).toBe(false);
  });
  it("écrit l'instantané clé/valeur", async () => {
    const ecrit: unknown[] = [];
    const r = await tacheJsonldValidateur({
      prisma: { contentGenConfig: { upsert: async (a: unknown) => ecrit.push(a) } } as never,
      env: { JSONLD_VALIDATEUR_ENABLED: "true" },
      pause: async () => {},
      temoins: [{ gabarit: "accueil", chemin: "/fr", attendus: ["BreadcrumbList"] }],
      fetchImpl: (async () =>
        new Response(page('{"@type":"WebPage"}'), { status: 200 })) as typeof fetch,
    });
    expect(r).toEqual({ issue: "fait", gabarits: 1, erreurs: 0, pagesNonLues: 0 });
    expect(JSON.stringify(ecrit[0])).toContain("seo:jsonld-validateur");
  });
});

describe("resoudrePrefixes — un motif par témoin, faux index de plans", () => {
  const B = "https://exemple.test";
  const urls = (...c: string[]) => c.map((p) => `<url><loc>${B}${p}</loc></url>`).join("");
  const plans: Record<string, { statut: number; corps: string }> = {
    "/sitemap-index.xml": {
      statut: 200,
      corps: `<loc>${B}/p1.xml</loc><loc>${B}/p2.xml</loc><loc>${B}/p3.xml</loc>`,
    },
    "/p1.xml": {
      statut: 200,
      corps: urls(
        "/fr/blog",
        "/fr/blog/categorie",
        "/fr/blog/categorie/ia",
        "/fr/blog/mon-article",
        "/fr/blog/mon-article/annexe",
        "/fr/formations/metiers",
        "/fr/formations/par-ville",
        "/fr/formations/metiers/x",
        "/fr/formations/ia-pour-tous",
      ),
    },
    "/p2.xml": { statut: 500, corps: "" },
    "/p3.xml": {
      statut: 200,
      corps: urls(
        "/fr/implantations/auvergne",
        "/fr/implantations/auvergne/lyon/centre",
        "/fr/implantations/auvergne/lyon",
      ),
    },
  };
  const faux = (async (u: string) => {
    const p = plans[new URL(u).pathname];
    return new Response(p?.corps ?? "", { status: p?.statut ?? 404 });
  }) as unknown as typeof fetch;
  const motifs = new Map(
    TEMOINS.filter((t) => ["article", "formation", "ville"].includes(t.gabarit)).map(
      (t) => [t.gabarit, t.motif!] as const,
    ),
  );

  it("choisit un seul segment hors exclusions, et exactement région/ville", async () => {
    const pauses: number[] = [];
    const r = await resoudrePrefixes(faux, B, motifs, async (ms) => void pauses.push(ms));
    expect(r.trouves.get("article")).toBe("/fr/blog/mon-article");
    expect(r.trouves.get("formation")).toBe("/fr/formations/ia-pour-tous");
    expect(r.trouves.get("ville")).toBe("/fr/implantations/auvergne/lyon");
    expect(r.nonLus).toBe(1);
    expect(pauses.length).toBe(3);
  });
});
