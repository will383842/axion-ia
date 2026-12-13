import { describe, expect, it, vi } from "vitest";

import { deciderDepotIa } from "../depot";
import { lireExportIa, lireNombre, PAGES_GARDEES, TAILLE_MAX_OCTETS } from "../lecture-csv";
import { CLES_IA, empreinteDe, importerIa } from "../stockage";
import {
  construireLectureIa,
  lireIaGenerative,
  PEREMPTION_IA_JOURS,
} from "../../lecture-unique/ia-generative";

const GOOGLE = [
  "Date,Page,Clics,Impressions",
  "2026-11-01,https://axion-ia.com/fr/tarifs?utm=x,3,40",
  "2026-11-01,/fr/appel,1,10",
  "2026-11-02,/fr/tarifs,2,25",
  "pas-une-date,/fr/tarifs,9,9",
  "2026-11-03,/fr/tarifs,abc,",
].join("\n");

const BING = [
  "Date;Page citée;Citations;Grounding query",
  "01/11/2026;/fr/tarifs;4;combien coûte une formation IA chez Dupont Jean 0612345678",
  "02/11/2026;/fr/tarifs;2;autre phrase libre confidentielle",
  "02/11/2026;/fr/appel;1;",
].join("\n");

describe("lireExportIa : Google « IA générative »", () => {
  it("somme par jour et par page, refuse les lignes illisibles, chemin seul", () => {
    const r = lireExportIa("google", GOOGLE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.nbLignes).toBe(3);
    expect(r.nbRefusees).toBe(2);
    expect(r.total).toEqual({ clics: 6, impressions: 75, citations: null });
    expect(r.parJour).toEqual([
      { jour: "2026-11-01", clics: 4, impressions: 50, citations: null },
      { jour: "2026-11-02", clics: 2, impressions: 25, citations: null },
    ]);
    expect(r.pages[0]).toMatchObject({ page: "/fr/tarifs", clics: 5, impressions: 65 });
    expect(r.debut).toBe("2026-11-01");
    expect(r.fin).toBe("2026-11-02");
    expect(JSON.stringify(r)).not.toContain("utm=x");
  });
  it("en-têtes français, accents et séparateur point-virgule tolérés", () => {
    const r = lireExportIa(
      "google",
      "Jour;Pages les plus populaires;Clics;Affichages\n2026-11-01;/fr/a;1 200;5",
    );
    expect(r.ok && r.total.clics).toBe(1200);
  });
});

describe("lireExportIa : Bing « AI Performance »", () => {
  it("lit citations par jour et par page ; jamais le texte des requêtes", () => {
    const r = lireExportIa("bing", BING);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.total.citations).toBe(7);
    expect(r.parJour.map((p) => p.citations)).toEqual([4, 3]);
    expect(r.pages[0]).toMatchObject({ page: "/fr/tarifs", citations: 6 });
    const sortie = JSON.stringify(r);
    for (const interdit of ["Dupont", "0612345678", "confidentielle", "combien coûte"]) {
      expect(sortie).not.toContain(interdit);
    }
  });
});

describe("lireExportIa : refus explicites", () => {
  it("vide, trop gros, colonnes absentes, aucune ligne valide", () => {
    expect(lireExportIa("google", "  ")).toEqual({ ok: false, raison: "vide" });
    expect(lireExportIa("google", "x".repeat(TAILLE_MAX_OCTETS + 1))).toEqual({
      ok: false,
      raison: "trop_gros",
    });
    expect(lireExportIa("google", "Foo,Bar\n1,2")).toMatchObject({
      ok: false,
      raison: "colonnes_manquantes",
    });
    // Un export Bing déposé comme Google : pas de colonne Clics/Impressions → refusé, jamais deviné.
    expect(lireExportIa("google", BING)).toMatchObject({
      ok: false,
      raison: "colonnes_manquantes",
    });
    expect(lireExportIa("bing", GOOGLE)).toMatchObject({
      ok: false,
      raison: "colonnes_manquantes",
    });
    expect(lireExportIa("google", "Date,Clics\nx,y")).toEqual({
      ok: false,
      raison: "aucune_ligne_valide",
    });
  });
  it("au plus PAGES_GARDEES pages gardées", () => {
    const lignes = Array.from({ length: PAGES_GARDEES + 30 }, (_, i) => `/fr/p${i},${i + 1},5`);
    const r = lireExportIa("google", ["Page,Clics,Impressions", ...lignes].join("\n"));
    expect(r.ok && r.pages).toHaveLength(PAGES_GARDEES);
  });
});

function faussePrisma(initial: unknown = null) {
  const valeurs = new Map<string, unknown>();
  for (const k of Object.values(CLES_IA)) if (initial !== null) valeurs.set(k, initial);
  const upsert = vi.fn(async (a: { where: { key: string }; update: { value: unknown } }) => {
    valeurs.set(a.where.key, a.update.value);
  });
  return {
    valeurs,
    upsert,
    prisma: {
      contentGenConfig: {
        findUnique: async (a: { where: { key: string } }) =>
          valeurs.has(a.where.key) ? { value: valeurs.get(a.where.key) } : null,
        upsert,
      },
    } as never,
  };
}
const MAINTENANT = new Date("2026-12-08T10:00:00.000Z");

describe("importerIa / deciderDepotIa", () => {
  it("écrit une ligne par source ; le même fichier n'est pas réimporté", async () => {
    const f = faussePrisma();
    expect(await importerIa(f.prisma, "google", GOOGLE, MAINTENANT)).toMatchObject({
      issue: "fait",
    });
    expect(f.upsert).toHaveBeenCalledTimes(1);
    expect(f.valeurs.get(CLES_IA.google)).toMatchObject({ empreinte: empreinteDe(GOOGLE) });
    expect(await importerIa(f.prisma, "google", GOOGLE, MAINTENANT)).toEqual({
      issue: "deja_importe",
    });
    expect(f.upsert).toHaveBeenCalledTimes(1);
  });
  it("un fichier refusé n'écrit rien", async () => {
    const f = faussePrisma();
    expect(await importerIa(f.prisma, "bing", "Foo\n1", MAINTENANT)).toMatchObject({
      issue: "refuse",
    });
    expect(f.upsert).not.toHaveBeenCalled();
  });
  it("colonnes inconnues → un message qui dit lesquelles sont attendues, selon le type déclaré", async () => {
    const f = faussePrisma();
    const depot = (source: string) =>
      deciderDepotIa({
        role: "admin",
        source,
        texte: "Foo,Bar\n1,2",
        prisma: f.prisma,
        maintenant: MAINTENANT,
      });
    expect(await depot("google")).toBe("ia_colonnes_google");
    expect(await depot("bing")).toBe("ia_colonnes_bing");
    expect(f.upsert).not.toHaveBeenCalled();
  });
  it("rôle non administrateur → interdit, sans lecture du fichier ni écriture", async () => {
    const f = faussePrisma();
    for (const role of ["editor", "reader", ""]) {
      expect(
        await deciderDepotIa({
          role,
          source: "google",
          texte: GOOGLE,
          prisma: f.prisma,
          maintenant: MAINTENANT,
        }),
      ).toBe("ia_interdit");
    }
    expect(f.upsert).not.toHaveBeenCalled();
  });
  it("type déclaré inconnu → refus ; panne de stockage → « indisponible », pas « refusé »", async () => {
    const f = faussePrisma();
    expect(
      await deciderDepotIa({
        role: "admin",
        source: "yahoo",
        texte: GOOGLE,
        prisma: f.prisma,
        maintenant: MAINTENANT,
      }),
    ).toBe("ia_type_inconnu");
    const casse = {
      contentGenConfig: {
        findUnique: async () => {
          throw new Error("db");
        },
        upsert: vi.fn(),
      },
    } as never;
    expect(
      await deciderDepotIa({
        role: "super_admin",
        source: "bing",
        texte: BING,
        prisma: casse,
        maintenant: MAINTENANT,
      }),
    ).toBe("ia_indisponible");
    expect(
      await deciderDepotIa({
        role: "admin",
        source: "bing",
        texte: BING,
        prisma: f.prisma,
        maintenant: MAINTENANT,
      }),
    ).toBe("ia_deposee");
  });
});

describe("lireIaGenerative", () => {
  it("rien déposé → vide ; dépôt récent → ok ; trop ancien → périmé ; valeur corrompue → null", async () => {
    const vide = faussePrisma();
    expect(await lireIaGenerative(vide.prisma, MAINTENANT)).toEqual({
      google: { etat: "vide" },
      bing: { etat: "vide" },
    });
    const f = faussePrisma();
    await importerIa(f.prisma, "google", GOOGLE, new Date("2026-12-01T00:00:00Z"));
    const lu = await lireIaGenerative(f.prisma, MAINTENANT);
    expect(lu.google).toMatchObject({ etat: "ok", perime: false });
    const vieux = new Date(MAINTENANT.getTime() - (PEREMPTION_IA_JOURS + 1) * 86_400_000);
    const v = faussePrisma();
    await importerIa(v.prisma, "bing", BING, vieux);
    expect((await lireIaGenerative(v.prisma, MAINTENANT)).bing).toMatchObject({ perime: true });
    expect(construireLectureIa({ n: "importe quoi" }, "google", MAINTENANT)).toBeNull();
    const ko = {
      contentGenConfig: {
        findUnique: async () => {
          throw new Error("x");
        },
      },
    } as never;
    expect(await lireIaGenerative(ko, MAINTENANT)).toEqual({ google: null, bing: null });
  });
});

describe("lireNombre : décimales et milliers", () => {
  it.each([
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["0,125", 0.125],
    ["1 234", 1234],
    ["1\u202f234", 1234],
    ["1.234", 1234],
    ["1,234", 1234],
    ["1.234.567", 1234567],
    ["1.234,5", 1234.5],
    ["1,234.5", 1234.5],
    ["42", 42],
  ])("%s → %s", (brut, attendu) => {
    expect(lireNombre(brut)).toBe(attendu);
  });
  it.each(["", "abc", "-3", "1,2,3", "12,", "1.2.3,4", "12%"])("%j → null", (brut) => {
    expect(lireNombre(brut)).toBeNull();
  });
  it("une décimale n'est plus gonflée en entier dans les totaux", () => {
    const r = lireExportIa(
      "bing",
      'Date,Page,Citations\n2026-11-01,/fr/a,"12,5"\n2026-11-01,/fr/a,"2,5"',
    );
    expect(r.ok && r.total.citations).toBe(15);
  });
});

describe("lireExportIa : en-têtes en variantes", () => {
  it.each([
    "Total des clics;Total des impressions;Date\n3;40;2026-11-01",
    "Clics (30 j);Impressions IA;Jour\n3;40;01/11/2026",
    "CLICS;AFFICHAGES;DATE\n3;40;2026-11-01",
  ])("Google « %s » est reconnu", (csv) => {
    expect(lireExportIa("google", csv).ok).toBe(true);
  });
  it("Bing « Nombre de citations » et « Pages citées » reconnus ; « Page citée » n'est pas prise pour la mesure", () => {
    expect(lireExportIa("bing", "Pages citées;Nombre de citations\n/fr/a;3").ok).toBe(true);
    expect(lireExportIa("bing", "Date;Page citée\n2026-11-01;/fr/a")).toMatchObject({
      ok: false,
      raison: "colonnes_manquantes",
    });
  });
  it("une colonne de requêtes n'est jamais prise pour la page", () => {
    const r = lireExportIa("google", "Requête,Clics\nprix formation,3");
    expect(r).toMatchObject({ ok: false, raison: "colonnes_manquantes" });
  });
});
