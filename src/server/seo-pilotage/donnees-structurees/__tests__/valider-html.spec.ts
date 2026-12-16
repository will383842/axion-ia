// @vitest-environment node
import { describe, expect, it } from "vitest";
import { validerHtml, extraireJsonLd } from "../valider-html";
import { typeGoogle } from "../types-google";
import { jsonldValidateurActif, tacheJsonldValidateur } from "../tache";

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
    expect(r).toEqual({ issue: "fait", gabarits: 1, erreurs: 0 });
    expect(JSON.stringify(ecrit[0])).toContain("seo:jsonld-validateur");
  });
});
