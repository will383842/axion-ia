/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ actif: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: m.actif,
  CLES_EQUIPE: { chiffresPage: "equipe.chiffres_page" },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireChiffresPage, positionMoyenne } from "../chiffres-page";
import { lireVisitesPage } from "../plausible-page";

const MEMBRE = "11111111-1111-4111-8111-111111111111";
const MAINTENANT = new Date("2026-12-05T12:00:00Z");

function fauxDb(over: { agg?: unknown; count?: unknown } = {}) {
  return {
    gscPageJour: {
      aggregate: vi.fn().mockImplementation(async () => {
        if (over.agg instanceof Error) throw over.agg;
        return over.agg ?? { _sum: { clics: 12, impressions: 200, positionSum: 1000 } };
      }),
    },
    teamMemberDemande: {
      count: vi.fn().mockImplementation(async () => {
        if (over.count instanceof Error) throw over.count;
        return over.count ?? 3;
      }),
    },
  };
}
const ENV = { PLAUSIBLE_API_KEY: "k", PLAUSIBLE_SITE_ID: "s" };

beforeEach(() => {
  vi.clearAllMocks();
  m.actif.mockResolvedValue(true);
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ results: [{ metrics: [40, 55] }] }) }),
  );
});

describe("lireVisitesPage", () => {
  it("Plausible non configuré : indisponible, jamais zéro, aucun appel", async () => {
    const appel = vi.fn();
    expect(await lireVisitesPage("/fr/equipe/a", {}, appel)).toEqual({ statut: "indisponible" });
    expect(appel).not.toHaveBeenCalled();
  });
  it("appel : une page, 28 jours, filtre event:page", async () => {
    const appel = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ results: [{ metrics: [40, 55] }] }) });
    const r = await lireVisitesPage("/fr/equipe/julie-lyon", ENV, appel);
    expect(r).toEqual({ statut: "ok", visiteurs: 40, visites: 55 });
    const corps = JSON.parse(appel.mock.calls[0]![1].body as string);
    expect(corps).toMatchObject({
      metrics: ["visitors", "visits"],
      date_range: "28d",
      filters: [["is", "event:page", ["/fr/equipe/julie-lyon"]]],
    });
  });
  it("erreur HTTP ou réseau : indisponible", async () => {
    expect(
      await lireVisitesPage("/x", ENV, vi.fn().mockResolvedValue({ ok: false, status: 500 })),
    ).toEqual({ statut: "indisponible" });
    expect(await lireVisitesPage("/x", ENV, vi.fn().mockRejectedValue(new Error("délai")))).toEqual(
      { statut: "indisponible" },
    );
  });
});

describe("lireChiffresPage", () => {
  it("interrupteur éteint : rien, aucun appel Plausible ni requête", async () => {
    m.actif.mockResolvedValue(false);
    const db = fauxDb();
    expect(
      await lireChiffresPage(
        { memberId: MEMBRE, slug: "julie-lyon" },
        { db: db as never, env: ENV },
      ),
    ).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(db.gscPageJour.aggregate).not.toHaveBeenCalled();
  });
  it("position = positionSum / impressions, au format x,x", async () => {
    const r = await lireChiffresPage(
      { memberId: MEMBRE, slug: "julie-lyon" },
      { db: fauxDb() as never, env: ENV, maintenant: MAINTENANT },
    );
    expect(r?.google).toEqual({ statut: "ok", clics: 12, impressions: 200, position: "5,0" });
    expect(positionMoyenne(1234, 100)).toBe("12,3");
  });
  it("0 impression : « — »", async () => {
    const db = fauxDb({ agg: { _sum: { clics: null, impressions: null, positionSum: null } } });
    const r = await lireChiffresPage(
      { memberId: MEMBRE, slug: "julie-lyon" },
      { db: db as never, env: ENV },
    );
    expect(r?.google).toEqual({ statut: "ok", clics: 0, impressions: 0, position: "—" });
  });
  it("demandes comptées sur 28 jours pour cette seule page", async () => {
    const db = fauxDb();
    const r = await lireChiffresPage(
      { memberId: MEMBRE, slug: "julie-lyon" },
      { db: db as never, env: ENV, maintenant: MAINTENANT },
    );
    expect(r?.demandes).toEqual({ statut: "ok", total: 3 });
    const where = db.teamMemberDemande.count.mock.calls[0]![0].where;
    expect(where.memberId).toBe(MEMBRE);
    expect(where.creeAt.gte.toISOString()).toBe("2026-11-07T12:00:00.000Z");
    const whereGsc = db.gscPageJour.aggregate.mock.calls[0]![0].where;
    expect(whereGsc.chemin).toMatch(/^\/fr\/equipe\/julie-lyon$/);
    expect(whereGsc.typeRecherche).toBe("web");
    expect(whereGsc.date.gte.toISOString()).toBe("2026-11-07T12:00:00.000Z");
  });
  it("chaque source en échec : indisponible, jamais zéro", async () => {
    const db = fauxDb({ agg: new Error("base"), count: new Error("base") });
    const r = await lireChiffresPage(
      { memberId: MEMBRE, slug: "julie-lyon" },
      { db: db as never, env: {} },
    );
    expect(r).toEqual({
      visites: { statut: "indisponible" },
      google: { statut: "indisponible" },
      demandes: { statut: "indisponible" },
    });
  });
});

describe("ChiffresPage (source)", () => {
  const src = readFileSync("src/components/admin/collaborateurs/ChiffresPage.tsx", "utf8");
  it("composant serveur sans bouton", () => {
    expect(src).not.toContain('"use client"');
    expect(src).not.toMatch(/<button|<form/);
  });
  it("aucun mot de mesure de la personne", () => {
    expect(src).not.toMatch(/taux|classement|délai|moyenne des/i);
  });
  it("texte mot pour mot", () => {
    expect(src).toContain("Sa page, sur les 28 derniers jours");
    expect(src).toContain("Ces chiffres décrivent la page, pas le travail de la personne.");
  });
});
