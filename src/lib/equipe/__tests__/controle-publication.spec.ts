// PUB-3 : contrôle automatique de la page publique après sa mise en ligne.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  membres: vi.fn(),
  lignes: vi.fn(),
  creer: vi.fn(),
  majAlerte: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: (...a: unknown[]) => d.membres(...a) },
    teamPageControle: {
      findMany: (...a: unknown[]) => d.lignes(...a),
      create: (...a: unknown[]) => d.creer(...a),
      update: (...a: unknown[]) => d.majAlerte(...a),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../depuis-membre", () => ({
  ficheDepuisMembre: () => ({ fiche: { photo: null } }),
}));
vi.mock("../donnees/visibilite-google", () => ({
  visibiliteGoogle: () => ({ visible: true, raisons: [] }),
}));
vi.mock("../regles", () => ({ fichePublique: () => ({ slug: "camille-lyon" }) }));

import { analyserPage, controlerPagesPubliees } from "../controle-publication";

const SITE = "https://axion-ia.com";
const URL_PAGE = `${SITE}/fr/equipe/camille-lyon`;
const MAINT = new Date("2026-12-07T12:00:00.000Z");
const VALIDEE = new Date(MAINT.getTime() - 30 * 60_000);
const ID = "11111111-1111-4111-8111-111111111111";
const membre = {
  id: ID,
  slug: "camille-lyon",
  validatedAt: VALIDEE,
  apporteurReseauId: "22222222-2222-4222-8222-222222222222",
};
const html = (robots: string | null, canon = URL_PAGE) =>
  `<html><head>${robots ? `<meta name="robots" content="${robots}"/>` : ""}<link rel="canonical" href="${canon}"/></head></html>`;

function reponse(corps: string, statut = 200, type = "text/html"): Response {
  return new Response(corps, { status: statut, headers: { "content-type": type } });
}
const plan = `<urlset><url><loc>${URL_PAGE}</loc></url></urlset>`;
function faux(page: () => Response | Promise<Response>) {
  return vi.fn(async (u: string | URL | Request) => {
    const url = String(u);
    if (url.endsWith("/sitemaps/equipe.xml")) return reponse(plan, 200, "application/xml");
    return page();
  });
}

beforeEach(() => {
  process.env["NEXT_PUBLIC_SITE_URL"] = SITE;
  process.env["DATABASE_URL"] = "postgresql://reel:reel@base.exemple:5432/x";
  for (const f of Object.values(d)) f.mockReset();
  d.membres.mockResolvedValue([membre]);
  d.lignes.mockResolvedValue([]);
  d.creer.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    id: "ligne",
    ...data,
  }));
  d.majAlerte.mockResolvedValue({});
});

describe("analyserPage", () => {
  it("index + bonne canonique → ok", () => {
    expect(analyserPage(html("index, follow"), URL_PAGE, true)).toEqual({
      robotsLu: "index, follow",
      robotsOk: true,
      canoniqueOk: true,
    });
  });
  it("balise robots absente = index, follow", () => {
    const r = analyserPage(html(null), URL_PAGE, true);
    expect(r.robotsLu).toBeNull();
    expect(r.robotsOk).toBe(true);
  });
  it("noindex alors qu'attendu indexable → robotsOk faux", () => {
    expect(analyserPage(html("noindex, follow"), URL_PAGE, true).robotsOk).toBe(false);
  });
  it("attendu non indexable : noindex attendu", () => {
    expect(analyserPage(html("noindex, follow"), URL_PAGE, false).robotsOk).toBe(true);
    expect(analyserPage(html("index, follow"), URL_PAGE, false).robotsOk).toBe(false);
  });
  it("canonique d'une autre adresse → faux ; absente → faux", () => {
    expect(analyserPage(html("index", `${SITE}/fr/equipe/autre`), URL_PAGE, true).canoniqueOk).toBe(
      false,
    );
    expect(analyserPage("<html></html>", URL_PAGE, true).canoniqueOk).toBe(false);
  });
});

describe("controlerPagesPubliees", () => {
  it("200 conforme → ligne ok, aucune alerte", async () => {
    const alerter = vi.fn();
    const r = await controlerPagesPubliees(MAINT, {
      fetch: faux(() => reponse(html("index, follow"))),
      alerter,
    });
    expect(r).toEqual({ controlees: 1, echecs: 0 });
    expect(d.creer.mock.calls[0]![0].data).toMatchObject({
      memberId: ID,
      publieLe: VALIDEE,
      essai: 1,
      statutHttp: 200,
      robotsOk: true,
      canoniqueOk: true,
      planDuSiteOk: true,
      attenduIndexable: true,
      resultat: "ok",
    });
    expect(alerter).not.toHaveBeenCalled();
  });

  it("404 : trois passages espacés de 15 min → une seule alerte, jobId sans « : »", async () => {
    const alerter = vi.fn(async () => true);
    const f = faux(() => reponse("", 404));
    const lignes: Array<Record<string, unknown>> = [];
    d.lignes.mockImplementation(async () => [...lignes]);
    d.creer.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      lignes.push(data);
      return { id: `l${lignes.length}`, ...data };
    });
    for (let i = 0; i < 4; i++) {
      await controlerPagesPubliees(new Date(MAINT.getTime() + i * 15 * 60_000), {
        fetch: f,
        alerter,
      });
      for (const l of lignes) l["controleLe"] ??= MAINT;
    }
    expect(lignes).toHaveLength(3);
    expect(lignes.map((l) => l["essai"])).toEqual([1, 2, 3]);
    expect(alerter).toHaveBeenCalledTimes(1);
    const a = (alerter.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(a["jobId"]).toBe(`equipe-controle-publication-${ID}-${VALIDEE.getTime()}`);
    expect(String(a["jobId"])).not.toContain(":");
    expect(a).toMatchObject({
      code: "equipe_controle_publication",
      cibleType: "TeamMember",
      cibleId: ID,
      niveau: "important",
      chemin: `apporteurs/${membre.apporteurReseauId}`,
    });
    expect(JSON.stringify(a)).not.toContain("camille");
    expect(String(a["message"])).toContain("la page ne répond pas normalement (code 404)");
    expect(d.majAlerte).toHaveBeenCalledTimes(1);
  });

  it("dernier essai il y a moins de 15 min → on attend", async () => {
    d.lignes.mockResolvedValue([
      { essai: 1, resultat: "echec", controleLe: new Date(MAINT.getTime() - 5 * 60_000) },
    ]);
    const f = faux(() => reponse(html("index")));
    const r = await controlerPagesPubliees(MAINT, { fetch: f, alerter: vi.fn() });
    expect(r.controlees).toBe(0);
    expect(d.creer).not.toHaveBeenCalled();
  });

  it("une ligne ok existe → arrêt", async () => {
    d.lignes.mockResolvedValue([
      { essai: 1, resultat: "ok", controleLe: new Date(MAINT.getTime() - 60 * 60_000) },
    ]);
    const r = await controlerPagesPubliees(MAINT, {
      fetch: faux(() => reponse(html("index"))),
      alerter: vi.fn(),
    });
    expect(r.controlees).toBe(0);
    expect(d.creer).not.toHaveBeenCalled();
  });

  it("erreur réseau → indisponible, aucune alerte, pas d'échec compté", async () => {
    const alerter = vi.fn();
    const r = await controlerPagesPubliees(MAINT, {
      fetch: vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
      alerter,
    });
    expect(r.echecs).toBe(0);
    expect(d.creer.mock.calls[0]![0].data.resultat).toBe("indisponible");
    expect(alerter).not.toHaveBeenCalled();
  });

  it("3e essai indisponible → pas d'alerte", async () => {
    d.lignes.mockResolvedValue([
      { essai: 1, resultat: "echec", controleLe: new Date(MAINT.getTime() - 40 * 60_000) },
      { essai: 2, resultat: "echec", controleLe: new Date(MAINT.getTime() - 20 * 60_000) },
    ]);
    const alerter = vi.fn();
    await controlerPagesPubliees(MAINT, {
      fetch: vi.fn(async () => {
        throw new Error("délai");
      }),
      alerter,
    });
    expect(alerter).not.toHaveBeenCalled();
  });

  it("la requête ignore une fiche validée il y a moins de 5 min (fenêtre de lecture)", async () => {
    await controlerPagesPubliees(MAINT, {
      fetch: faux(() => reponse(html("index"))),
      alerter: vi.fn(),
    });
    const where = d.membres.mock.calls[0]![0].where;
    expect(where.status).toBe("publie");
    expect(where.erasureRequestedAt).toBeNull();
    expect(where.validatedAt.lte).toEqual(new Date(MAINT.getTime() - 5 * 60_000));
    expect(where.validatedAt.gte).toEqual(new Date(MAINT.getTime() - 24 * 3600_000));
  });

  it("table absente (P2021) → rien, sans bruit", async () => {
    d.membres.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    await expect(
      controlerPagesPubliees(MAINT, { fetch: vi.fn(), alerter: vi.fn() }),
    ).resolves.toEqual({ controlees: 0, echecs: 0 });
  });

  it("base stub → rien", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    await expect(
      controlerPagesPubliees(MAINT, { fetch: vi.fn(), alerter: vi.fn() }),
    ).resolves.toEqual({ controlees: 0, echecs: 0 });
    expect(d.membres).not.toHaveBeenCalled();
  });
});
