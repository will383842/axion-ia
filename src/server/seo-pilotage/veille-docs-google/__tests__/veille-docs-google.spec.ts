import { describe, expect, it, vi } from "vitest";
import {
  dateDuTitre,
  debutFenetre,
  lireEntreesDocs,
  relancerAlerteVeilleDocs,
  tablesTouchees,
  tacheVeilleDocsGoogle,
} from "../index";

const ENV = { SEO_VEILLE_GOOGLE_ENABLED: "true" };
const MAINTENANT = () => new Date("2027-01-01T07:22:00Z");
// Pages inventées : 7 entrées de décembre, 2 touchent nos tables (types, plafonds).
const entree = (j: number, titre: string, texte: string) =>
  `<h2>December ${j}, 2026</h2><p>${titre}. ${texte}</p>`;
const PAGE_UPDATES = `<html><body><h1>Journal</h1>${[
  entree(1, "Mise à jour A", "Texte sans rapport."),
  entree(2, "Mise à jour B", "Texte sans rapport."),
  entree(3, "Mise à jour C", "Une retouche d'interface."),
  entree(4, "Mise à jour D", "Texte neutre."),
  entree(5, "Mise à jour E", "Texte neutre."),
  entree(6, "Structured data", "The Course rich result is simplified."),
  entree(7, "Plans", "A sitemap file size limit changes."),
].join("")}</body></html>`;

const reponse = (corps: string, statut = 200) =>
  vi.fn(async () => new Response(corps, { status: statut })) as unknown as typeof fetch;
function prismaFactice(initial: unknown = null) {
  let valeur: unknown = initial;
  const upsert = vi.fn(async (a: { create: { value: unknown } }) => {
    valeur = a.create.value;
    return {};
  });
  return {
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async () => (valeur ? { value: valeur } : null)),
        upsert,
      },
    } as never,
    upsert,
  };
}

describe("lecture des pages", () => {
  it("dates de titres", () => {
    expect(dateDuTitre("December 8, 2026")).toBe("2026-12-08");
    expect(dateDuTitre("8 December 2026")).toBe("2026-12-08");
    expect(dateDuTitre("2026-12-08")).toBe("2026-12-08");
    expect(dateDuTitre("Sommaire")).toBeNull();
  });
  it("7 entrées, 2 touchent nos tables", () => {
    const e = lireEntreesDocs(PAGE_UPDATES)!;
    expect(e).toHaveLength(7);
    expect(e.filter((x) => tablesTouchees(x).length > 0).map((x) => tablesTouchees(x))).toEqual([
      ["types-google"],
      ["plafonds-plans"],
    ]);
  });
  it("page non vide sans entrée datée : format inconnu", () => {
    expect(lireEntreesDocs("<html><h2>Intro</h2><p>x</p></html>")).toBeNull();
  });
});

describe("tacheVeilleDocsGoogle", () => {
  it("éteinte par défaut : aucun appel réseau", async () => {
    const f = reponse(PAGE_UPDATES);
    const { prisma } = prismaFactice();
    expect(await tacheVeilleDocsGoogle({ prisma, env: {}, fetcher: f })).toEqual({
      issue: "saute",
      motif: "eteint",
    });
    expect(f).not.toHaveBeenCalled();
  });
  it("signale le neuf une seule fois (empreinte de page) et n'altère aucune table", async () => {
    const { prisma, upsert } = prismaFactice();
    const alerter = vi.fn(async () => true);
    const f = vi.fn(
      async (u: string | URL | Request) =>
        new Response(String(u).includes("/search/updates") ? PAGE_UPDATES : "", { status: 200 }),
    ) as unknown as typeof fetch;
    const deps = { prisma, env: ENV, fetcher: f, alerter, maintenant: MAINTENANT };
    const r = await tacheVeilleDocsGoogle(deps);
    expect(r).toMatchObject({ issue: "fait", entrees: 7, touchent: 2 });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledTimes(2); // « à alerter », puis attente vidée
    const r2 = await tacheVeilleDocsGoogle(deps);
    expect(r2).toMatchObject({ issue: "fait", nouvelles: 0, touchent: 0 });
    expect(alerter).toHaveBeenCalledTimes(1);
  });
  it("pages illisibles ou format inconnu : saut, jamais d'exception", async () => {
    const { prisma, upsert } = prismaFactice();
    expect(await tacheVeilleDocsGoogle({ prisma, env: ENV, fetcher: reponse("", 500) })).toEqual({
      issue: "saute",
      motif: "sources_illisibles",
    });
    // Les deux pages lues mais plus reconnues : saut avec motif, jamais un « fait » muet.
    const r = await tacheVeilleDocsGoogle({
      prisma,
      env: ENV,
      fetcher: reponse("<html><h2>Intro</h2><p>x</p></html>"),
    });
    expect(r).toEqual({ issue: "saute", motif: "format_inconnu" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("une page lue, l'autre au format inconnu : fait, et le format inconnu est compté", async () => {
    const { prisma } = prismaFactice();
    const f = vi.fn(
      async (u: string | URL | Request) =>
        new Response(
          String(u).includes("/search/updates") ? PAGE_UPDATES : "<html><h2>Intro</h2></html>",
          { status: 200 },
        ),
    ) as unknown as typeof fetch;
    expect(
      await tacheVeilleDocsGoogle({ prisma, env: ENV, fetcher: f, maintenant: MAINTENANT }),
    ).toMatchObject({ issue: "fait", entrees: 7, formatsInconnus: 1 });
  });
  it("ne lit que le mois écoulé et le mois courant, jamais l'historique de la page", async () => {
    expect(debutFenetre(new Date("2027-01-01T07:22:00Z"))).toBe("2026-12-01");
    expect(debutFenetre(new Date("2026-03-31T23:00:00Z"))).toBe("2026-02-01");
    const ancienne = `<h2>June 3, 2024</h2><p>A sitemap file size limit changes.</p>`;
    const { prisma } = prismaFactice();
    const alerter = vi.fn(async () => true);
    const r = await tacheVeilleDocsGoogle({
      prisma,
      env: ENV,
      fetcher: reponse(`<html>${ancienne}</html>`),
      alerter,
      maintenant: MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", entrees: 0, nouvelles: 0, touchent: 0 });
    expect(alerter).not.toHaveBeenCalled();
  });
  describe("alerte jamais perdue", () => {
    const pages = vi.fn(
      async (u: string | URL | Request) =>
        new Response(String(u).includes("/search/updates") ? PAGE_UPDATES : "", { status: 200 }),
    ) as unknown as typeof fetch;

    it.each([
      ["refusée", async () => false],
      [
        "en erreur",
        async () => {
          throw new Error("panne");
        },
      ],
    ])("envoi %s : la même alerte repart, puis plus rien après le succès", async (_, echec) => {
      const { prisma } = prismaFactice();
      const alerter = vi.fn(async (_a: { cle: string; detail: string }) => true);
      alerter.mockImplementationOnce(echec);
      const deps = { prisma, env: ENV, fetcher: pages, alerter, maintenant: MAINTENANT };
      expect(await tacheVeilleDocsGoogle(deps)).toMatchObject({ issue: "fait", touchent: 2 });
      await tacheVeilleDocsGoogle(deps);
      await tacheVeilleDocsGoogle(deps);
      expect(alerter).toHaveBeenCalledTimes(2);
      expect(alerter.mock.calls[1]![0]).toEqual(alerter.mock.calls[0]![0]);
    });

    it("repart même si les pages sont devenues illisibles", async () => {
      const { prisma } = prismaFactice();
      const alerter = vi.fn(async () => true);
      alerter.mockResolvedValueOnce(false);
      const deps = { prisma, env: ENV, alerter, maintenant: MAINTENANT };
      await tacheVeilleDocsGoogle({ ...deps, fetcher: pages });
      await tacheVeilleDocsGoogle({ ...deps, fetcher: reponse("", 500) });
      expect(alerter).toHaveBeenCalledTimes(2);
    });

    it("la relance seule (passage quotidien) envoie l'attente sans aucun appel réseau", async () => {
      const { prisma } = prismaFactice();
      const alerter = vi.fn(async () => true);
      alerter.mockResolvedValueOnce(false);
      await tacheVeilleDocsGoogle({
        prisma,
        env: ENV,
        fetcher: pages,
        alerter,
        maintenant: MAINTENANT,
      });
      expect(await relancerAlerteVeilleDocs({ prisma, env: ENV, alerter })).toBe(true);
      expect(await relancerAlerteVeilleDocs({ prisma, env: ENV, alerter })).toBe(false);
      expect(alerter).toHaveBeenCalledTimes(2);
    });
  });
});
