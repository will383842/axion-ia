import { describe, expect, it, vi } from "vitest";

// Aucune page n'est interdite aujourd'hui : on en interdit une ici pour que la règle reste éprouvée.
vi.mock("../config", async (original) => {
  const m = await original<typeof import("../config")>();
  const interdite = "primes-et-challenges-apporteur-d-affaires";
  return {
    ...m,
    JAMAIS_OUVERTES: [interdite],
    VAGUES_PAGES: m.VAGUES_PAGES.map((v) => ({
      ...v,
      slugs: v.slugs.filter((s) => s !== interdite),
    })),
  };
});

import { VAGUES_PAGES } from "../config";
import {
  CLE_CONTROLE,
  cleDePage,
  decider,
  jugerGoogle,
  lireDepart,
  lireModePages,
  lirePagesOuvertes,
  prochaineVague,
  type EntreeDecision,
  type MesureGoogle,
  type PageEnLigne,
} from "../etat";

const V2 = VAGUES_PAGES[0]!.slugs;
const V3 = VAGUES_PAGES[1]!.slugs;
const PRIMES = "primes-et-challenges-apporteur-d-affaires";
const TOUT: ReadonlySet<string> = new Set(VAGUES_PAGES.flatMap((v) => v.slugs));
const PLANCHER = Array.from({ length: 13 }, (_, i) => ({
  slug: `plancher-${i}`,
  ouverteLe: "2027-01-01T00:00:00.000Z",
}));

/** 10 h à Paris (hiver). */
const MAINTENANT = new Date("2027-01-10T09:00:00.000Z");
const DEPART = { le: "2027-01-02T09:00:00.000Z" };
const controle = (p: Record<string, unknown> = {}) => ({
  debut: "2027-01-10T07:00:00.000Z",
  fin: "2027-01-10T07:05:00.000Z",
  sha: "abc",
  vert: true,
  derniereVague: "plancher",
  pages: 13,
  defauts: [],
  ...p,
});
const mesure = (
  indexees: number,
  explorees = indexees,
  slugs: ReadonlyArray<string> = PLANCHER.map((p) => p.slug),
  p: Partial<MesureGoogle> = {},
): MesureGoogle => ({
  jour: "2027-01-10",
  etat: "ok",
  derniereReussite: "2027-01-10",
  pages: Object.fromEntries(
    slugs.map((s, i) => [
      s,
      {
        verdict: i < indexees ? "PASS" : "NEUTRAL",
        passage: i < explorees ? "2027-01-09T00:00:00.000Z" : null,
      },
    ]),
  ),
  ...p,
});

const entree = (p: Partial<EntreeDecision> = {}): EntreeDecision => ({
  mode: undefined,
  maintenant: MAINTENANT,
  lignes: [],
  controle: controle(),
  google: mesure(4),
  depart: DEPART,
  version: "abc",
  contrat: "2.13",
  ouvrables: TOUT,
  plancher: PLANCHER,
  ...p,
});

const lignesDe = (slugs: ReadonlyArray<string>, ouverteLe: string, vague = "vague-2") =>
  slugs.map((s) => ({
    key: cleDePage(s),
    value: { date: ouverteLe.slice(0, 10), ouverteLe, vague },
  }));

const attend = (p: Partial<EntreeDecision>): string => {
  const d = decider(entree(p));
  expect("attendre" in d, JSON.stringify(d)).toBe(true);
  return "attendre" in d ? d.attendre : "";
};

describe("mode", () => {
  it("clé absente = marche ; illisible = arrêt", () => {
    expect(lireModePages(undefined)).toBe("marche");
    for (const v of [null, 3, "marche", {}, { mode: "essai" }, { mode: 1 }])
      expect(lireModePages(v), JSON.stringify(v)).toBe("arret");
    expect(lireModePages({ mode: "arret" })).toBe("arret");
    expect(lireModePages({ mode: "marche" })).toBe("marche");
  });

  it("arrêté : rien ne s'ouvre", () => {
    expect(attend({ mode: { mode: "arret" } })).toMatch(/arrêt/);
    expect(attend({ mode: "illisible" })).toMatch(/arrêt/);
  });
});

describe("la décision", () => {
  it("toutes les conditions réunies : la vague 2", () => {
    expect(decider(entree())).toMatchObject({
      ouvrir: { nom: "vague-2", slugs: [...V2] },
      google: "mesure",
    });
  });

  it.each([
    ["hiver, 07 h 59", "2027-01-10T06:59:00.000Z", false],
    ["hiver, 08 h", "2027-01-10T07:00:00.000Z", true],
    ["hiver, 17 h 59", "2027-01-10T16:59:00.000Z", true],
    ["hiver, 18 h", "2027-01-10T17:00:00.000Z", false],
    ["été, 07 h 59", "2027-07-10T05:59:00.000Z", false],
    ["été, 08 h", "2027-07-10T06:00:00.000Z", true],
    ["été, 18 h", "2027-07-10T16:00:00.000Z", false],
  ])("plage à Paris : %s", (_, instant, ouvre) => {
    const maintenant = new Date(instant);
    const jour = instant.slice(0, 10);
    const avant = new Date(maintenant.getTime() - 10 * 60_000).toISOString();
    const d = decider(
      entree({
        maintenant,
        controle: controle({ debut: avant, fin: avant }),
        depart: { le: "2027-01-02T09:00:00.000Z" },
        google: mesure(4, 4, undefined, { jour, derniereReussite: jour }),
      }),
    );
    expect("ouvrir" in d, JSON.stringify(d)).toBe(ouvre);
  });

  it("contrôle : absent, rouge, trop vieux, futur, autre version, version inconnue", () => {
    expect(attend({ controle: undefined })).toMatch(/aucun contrôle/);
    expect(attend({ controle: controle({ vert: false }) })).toMatch(/pas vert/);
    expect(attend({ controle: controle({ pages: 0 }) })).toMatch(/pas vert/);
    expect(attend({ controle: controle({ defauts: [{ url: "/x", motif: "y" }] }) })).toMatch(
      /pas vert/,
    );
    expect(
      attend({
        controle: controle({
          debut: "2027-01-10T05:00:00.000Z",
          fin: "2027-01-10T05:59:00.000Z",
        }),
      }),
    ).toMatch(/plus de 3 heures/);
    expect(attend({ controle: controle({ fin: "2027-01-10T09:30:00.000Z" }) })).toMatch(
      /plus de 3 heures/,
    );
    expect(attend({ version: "def" })).toMatch(/version/);
    expect(attend({ version: null })).toMatch(/version/);
  });

  it("contrôle antérieur à la dernière ouverture", () => {
    const lignes = lignesDe(V2, "2027-01-10T07:00:00.000Z".replace("10T", "04T"));
    const vieux = controle({
      debut: "2027-01-04T06:59:00.000Z",
      fin: "2027-01-10T07:05:00.000Z",
    });
    expect(attend({ lignes, controle: vieux })).toMatch(/avant la dernière ouverture/);
  });

  it.each(["2.9", "2.11", "2.12"])("contrat %s non compatible", (contrat) => {
    expect(decider(entree({ contrat }))).toMatchObject({ code: "contrat" });
  });

  it("une seule vague par jour", () => {
    const lignes = lignesDe(V2, "2027-01-10T07:30:00.000Z");
    expect(
      attend({
        lignes,
        controle: controle({ debut: "2027-01-10T08:00:00.000Z", fin: "2027-01-10T08:05:00.000Z" }),
      }),
    ).toMatch(/déjà été ouvert aujourd'hui/);
  });

  it("sans départ noté : on attend", () => {
    expect(attend({ depart: undefined })).toMatch(/départ/);
    expect(lireDepart({ le: "hier" })).toBeNull();
  });
});

describe("Google, vague 2", () => {
  it.each([
    ["3 indexées et 9 explorées", 3, 9, false],
    ["4 indexées", 4, 4, true],
    ["10 explorées", 0, 10, true],
  ])("%s", (_, i, e, ouvre) => {
    const d = decider(entree({ google: mesure(i, e) }));
    expect("ouvrir" in d, JSON.stringify(d)).toBe(ouvre);
  });

  it("pas avant 3 jours après le départ", () => {
    expect(attend({ depart: { le: "2027-01-08T09:00:00.000Z" } })).toMatch(/3 jours/);
    expect("ouvrir" in decider(entree({ depart: { le: "2027-01-07T09:00:00.000Z" } }))).toBe(true);
  });

  it("mesure faite mais insuffisante au 20e jour : on attend, sans forcer", () => {
    expect(
      decider(entree({ depart: { le: "2026-12-21T09:00:00.000Z" }, google: mesure(0, 0) })),
    ).toMatchObject({ code: "insuffisant", jours: 20 });
  });

  it.each([
    [13, false],
    [14, true],
  ])("mesure indisponible au %ie jour", (jours, ouvre) => {
    const le = new Date(Date.parse("2027-01-10T09:00:00Z") - jours * 86_400_000).toISOString();
    const indispo: MesureGoogle = {
      jour: "2027-01-10",
      etat: "indisponible",
      derniereReussite: null,
      pages: {},
    };
    for (const google of [indispo, undefined]) {
      const d = decider(entree({ depart: { le }, google }));
      expect("ouvrir" in d, JSON.stringify(d)).toBe(ouvre);
      if (ouvre) expect(d).toMatchObject({ google: "date" });
    }
  });

  it("indisponible mais réussie il y a moins de 3 jours : pas de repli", () => {
    const google: MesureGoogle = {
      jour: "2027-01-10",
      etat: "indisponible",
      derniereReussite: "2027-01-08",
      pages: {},
    };
    expect(decider(entree({ depart: { le: "2026-12-01T09:00:00Z" }, google }))).toMatchObject({
      code: "indisponible",
    });
  });
});

describe("Google, vagues suivantes", () => {
  const ouverteLe = "2027-01-05T09:00:00.000Z";
  const tous = [...PLANCHER.map((p) => p.slug), ...V2];
  const enLigne: PageEnLigne[] = [
    ...PLANCHER.map((p) => ({ ...p, vague: "plancher" })),
    ...V2.map((slug) => ({ slug, vague: "vague-2", ouverteLe })),
  ];
  const juger = (indexees: number, exploreesV2: number, maintenant = MAINTENANT) => {
    const m = mesure(0, 0, tous);
    tous.forEach((s, i) => {
      m.pages[s] = {
        verdict: i < indexees ? "PASS" : "NEUTRAL",
        passage: V2.indexOf(s) >= 0 && V2.indexOf(s) < exploreesV2 ? "2027-01-06T00:00:00Z" : null,
      };
    });
    return jugerGoogle({ maintenant, depart: DEPART.le, ouvertes: enLigne, google: m });
  };

  it("4 jours au moins depuis la dernière ouverture", () => {
    expect(juger(27, 14, new Date("2027-01-08T09:00:00.000Z"))).toMatchObject({
      ok: false,
      code: "trop-tot",
    });
    expect(juger(27, 14)).toMatchObject({ ok: true, mode: "mesure" });
  });

  it("la moitié de la dernière vague explorée ET 40 % de tout indexé", () => {
    // 27 pages en ligne : 40 % = 10,8 ; 14 pages en dernière vague : la moitié = 7.
    expect(juger(11, 7)).toMatchObject({ ok: true });
    expect(juger(10, 7)).toMatchObject({ ok: false, code: "insuffisant" });
    expect(juger(11, 6)).toMatchObject({ ok: false, code: "insuffisant" });
  });

  it("un passage antérieur à l'ouverture ne compte pas", () => {
    const m = mesure(27, 0, tous);
    for (const s of V2) m.pages[s] = { verdict: "PASS", passage: "2027-01-05T08:00:00Z" };
    expect(
      jugerGoogle({ maintenant: MAINTENANT, depart: DEPART.le, ouvertes: enLigne, google: m }),
    ).toMatchObject({ ok: false });
  });
});

describe("prochaine vague et lecture de la base", () => {
  it("page de droit sautée, puis rattrapée", () => {
    const droit = "vdi-ou-apporteur-d-affaires";
    const sans = new Set([...TOUT].filter((s) => s !== droit));
    const v2 = prochaineVague(VAGUES_PAGES, new Set(), sans)!;
    expect(v2).toMatchObject({ nom: "vague-2", sautees: [droit] });
    expect(v2.slugs).not.toContain(droit);
    const ouvertes = new Set(v2.slugs);
    expect(prochaineVague(VAGUES_PAGES, ouvertes, sans)!.nom).toBe("vague-3");
    // Relue entre-temps : elle repasse devant.
    expect(prochaineVague(VAGUES_PAGES, new Set([...ouvertes, ...V3]), TOUT)).toEqual({
      nom: "vague-2",
      slugs: [droit],
      sautees: [],
    });
  });

  it("tout ouvert : rien", () => {
    expect(prochaineVague(VAGUES_PAGES, TOUT, TOUT)).toBeNull();
  });

  it("ligne forgée, interdite, inconnue ou illisible : ignorée et journalisée", () => {
    const journal: string[] = [];
    const lues = lirePagesOuvertes(
      [
        ...lignesDe([V2[0]!, PRIMES, "inconnu"], "2027-01-05T09:00:00.000Z"),
        { key: cleDePage(V2[1]!), value: { date: "demain" } },
        { key: CLE_CONTROLE, value: {} },
      ],
      (m) => journal.push(m),
    );
    expect([...lues.keys()]).toEqual([V2[0]]);
    expect(journal).toHaveLength(3);
  });

  it("une ligne déjà écrite, même illisible, n'est pas rouverte", () => {
    const d = decider(entree({ lignes: [{ key: cleDePage(V2[0]!), value: 1 }] }));
    expect("ouvrir" in d && d.ouvrir.slugs).not.toContain(V2[0]);
  });
});
