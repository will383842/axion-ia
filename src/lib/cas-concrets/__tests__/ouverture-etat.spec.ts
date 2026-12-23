/**
 * Ouverture automatique des vagues : lecture des réglages et règle d'ouverture (module pur).
 */
import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  CLE_OUVERTURE_AUTO,
  auPlusTot,
  cleVague,
  fusionner,
  lireMode,
  prochaineOuverture,
  type EntreeProchaine,
  type LigneReglage,
} from "../ouverture-etat";
import { VAGUES, type Vague } from "../vagues-config";

const INTERDITS = ["SA-18", "CV-32", "TR-14", "AO-42", "SP-15"];

const vague = (nom: string, publiee: boolean, date = "2027-01-01"): Vague => ({
  nom,
  publiee,
  date,
  cas: [`${nom}-cas`],
});
const PLANCHER = [
  vague("vague-1", true, "2027-01-01"),
  vague("vague-2", false, "2027-01-02"),
  vague("vague-3", false, "2027-01-03"),
];
const ligne = (nom: string, date: unknown = "2027-01-02", ouverteLe?: unknown): LigneReglage => ({
  key: cleVague(nom),
  value: { date, ouverteLe: ouverteLe ?? `${String(date)}T07:00:00.000Z` },
});
const publiees = (v: ReadonlyArray<Vague>) => v.filter((x) => x.publiee).map((x) => x.nom);

describe("auPlusTot : la date annoncée dans la console", () => {
  it("la date prévue quand elle est à venir", () => {
    expect(auPlusTot(PLANCHER, new Date("2026-12-28T10:00:00Z"))).toBe("2027-01-02");
  });
  it("jamais une date passée : aujourd'hui, ou demain après la fermeture (18 h, Paris)", () => {
    expect(auPlusTot(PLANCHER, new Date("2027-01-10T10:00:00Z"))).toBe("2027-01-10");
    expect(auPlusTot(PLANCHER, new Date("2027-01-10T17:30:00Z"))).toBe("2027-01-11");
  });
  it("le lendemain de la dernière ouverture", () => {
    const v = [vague("vague-1", true, "2027-01-31"), vague("vague-2", false, "2027-01-02")];
    expect(auPlusTot(v, new Date("2027-01-31T10:00:00Z"))).toBe("2027-02-01");
  });
  it("tout est ouvert : rien à annoncer", () => {
    expect(auPlusTot([vague("vague-1", true)], new Date())).toBeNull();
  });
});

describe("lireMode", () => {
  it("absent, illisible ou inconnu = arret", () => {
    for (const v of [undefined, null, "marche", 1, {}, { mode: "MARCHE" }, { mode: "oui" }])
      expect(lireMode(v)).toBe("arret");
    expect(lireMode({ mode: "essai" })).toBe("essai");
    expect(lireMode({ mode: "marche" })).toBe("marche");
    expect(CLE_OUVERTURE_AUTO).toBe("cas_concrets.ouverture_auto");
  });
});

describe("fusionner", () => {
  it("sans ligne, l'état est le plancher", () => {
    expect(fusionner(PLANCHER, [])).toEqual(PLANCHER);
  });

  it("ouvre la suite continue avec la date de la ligne", () => {
    const v = fusionner(PLANCHER, [ligne("vague-2", "2027-02-05")]);
    expect(publiees(v)).toEqual(["vague-1", "vague-2"]);
    expect(v[1]!.date).toBe("2027-02-05");
  });

  it("la date de la ligne l'emporte même après relèvement du plancher", () => {
    const releve = [PLANCHER[0]!, { ...PLANCHER[1]!, publiee: true }, PLANCHER[2]!];
    expect(fusionner(releve, [ligne("vague-2", "2027-02-05")])[1]!.date).toBe("2027-02-05");
  });

  it("une date illisible donne la date du code, la vague reste ouverte", () => {
    for (const value of [{ date: "demain" }, { date: "2027-02-30" }, null, "x"]) {
      const v = fusionner(PLANCHER, [{ key: cleVague("vague-2"), value }]);
      expect(v[1]).toMatchObject({ publiee: true, date: "2027-01-02" });
    }
  });

  it("un trou ou un nom inconnu est ignoré et journalisé, jamais levé", () => {
    const journal = vi.fn();
    const v = fusionner(PLANCHER, [ligne("vague-3"), ligne("vague-99")], journal);
    expect(publiees(v)).toEqual(["vague-1"]);
    expect(journal).toHaveBeenCalledTimes(2);
  });

  it("une ligne forgée n'ajoute jamais de cas", () => {
    const forgees: LigneReglage[] = [
      ...VAGUES.map((x) => ({
        key: cleVague(x.nom),
        value: { date: "2027-01-02", cas: INTERDITS },
      })),
      ...INTERDITS.map((id) => ligne(id)),
    ];
    const v = fusionner(VAGUES, forgees, () => {});
    expect(v.map((x) => x.cas)).toEqual(VAGUES.map((x) => x.cas));
    for (const id of INTERDITS) expect(v.flatMap((x) => x.cas)).not.toContain(id);
  });
});

describe("verrous sur les vagues du code", () => {
  it("SA-18, CV-32, TR-14, AO-42 et SP-15 ne sont dans aucune vague", () => {
    const tous = VAGUES.flatMap((v) => v.cas);
    for (const id of INTERDITS) expect(tous).not.toContain(id);
  });

  it("la composition des 13 vagues est figée : déplacer un cas déjà ouvert le fermerait", () => {
    expect(VAGUES.map((v) => v.nom)).toEqual(
      Array.from({ length: 13 }, (_, i) => `vague-${i + 1}`),
    );
    const empreinte = createHash("sha256")
      .update(JSON.stringify(VAGUES.map((v) => [v.nom, v.cas])))
      .digest("hex");
    expect(empreinte).toBe("281a9dc52655dda941d766d255dc0e09dfdc9356834769d92935db0f918705f5");
  });
});

describe("prochaineOuverture", () => {
  // 3 janvier 2027, 09:00 à Paris.
  const maintenant = new Date("2027-01-03T08:00:00.000Z");
  const controle = {
    debut: "2027-01-03T06:30:00.000Z",
    fin: "2027-01-03T06:35:00.000Z",
    sha: "abc",
    vert: true,
    derniereVague: "vague-2",
    pages: 40,
    defauts: [],
  };
  const base: EntreeProchaine = {
    mode: { mode: "marche" },
    maintenant,
    vagues: PLANCHER,
    lignes: [ligne("vague-2")],
    controle,
  };
  const motif = (e: Partial<EntreeProchaine>): string => {
    const d = prochaineOuverture({ ...base, ...e });
    expect(d).toHaveProperty("attendre");
    return "attendre" in d ? d.attendre : "";
  };

  it("toutes les conditions réunies : ouvre la première vague fermée", () => {
    expect(prochaineOuverture(base)).toEqual({ ouvrir: "vague-3" });
  });

  it("mode arrêt, essai, absent ou illisible : attend", () => {
    for (const mode of [{ mode: "arret" }, { mode: "essai" }, undefined, "x"]) motif({ mode });
  });

  it("hors des heures de Paris, été comme hiver", () => {
    expect(motif({ maintenant: new Date("2027-01-03T06:59:00.000Z") })).toContain("heures");
    expect(motif({ maintenant: new Date("2027-01-03T17:00:00.000Z") })).toContain("heures");
    // Après le passage à l'heure d'été, 08:00 à Paris = 06:00 UTC.
    const ete = new Date("2027-03-28T06:00:00.000Z");
    const frais = {
      ...controle,
      debut: "2027-03-28T05:00:00.000Z",
      fin: "2027-03-28T05:05:00.000Z",
    };
    expect(prochaineOuverture({ ...base, maintenant: ete, controle: frais })).toEqual({
      ouvrir: "vague-3",
    });
  });

  it("date du code pas encore atteinte", () => {
    expect(
      motif({ vagues: [PLANCHER[0]!, PLANCHER[1]!, vague("vague-3", false, "2027-01-04")] }),
    ).toContain("2027-01-04");
  });

  it("jamais deux ouvertures le même jour", () => {
    expect(motif({ lignes: [ligne("vague-2", "2027-01-03")] })).toContain("aujourd'hui");
    // Date illisible mais heure d'écriture du jour.
    expect(motif({ lignes: [ligne("vague-2", "x", "2027-01-03T07:00:00.000Z")] })).toContain(
      "aujourd'hui",
    );
    expect(
      motif({ lignes: [], vagues: [vague("vague-1", true, "2027-01-03"), PLANCHER[1]!] }),
    ).toContain("aujourd'hui");
  });

  it("un trou ne fait pas sauter l'ordre", () => {
    const d = prochaineOuverture({
      ...base,
      lignes: [ligne("vague-3")],
      controle: { ...controle, derniereVague: "vague-1" },
    });
    expect(d).toEqual({ ouvrir: "vague-2" });
  });

  it("contrôle absent, illisible, rouge, vide, périmé ou antérieur à l'ouverture : attend", () => {
    for (const c of [
      undefined,
      { vert: true },
      { ...controle, vert: false },
      { ...controle, defauts: [{ url: "/x", motif: "404" }] },
      { ...controle, pages: 0 },
      { ...controle, fin: "2027-01-03T04:00:00.000Z" },
      { ...controle, fin: "2027-01-03T09:00:00.000Z" },
      { ...controle, derniereVague: "vague-1" },
      { ...controle, debut: "2027-01-02T06:00:00.000Z" },
    ])
      motif({ controle: c });
  });

  it("plancher sans heure d'ouverture : le contrôle doit suivre le jour d'ouverture", () => {
    const e = { lignes: [], controle: { ...controle, derniereVague: "vague-1" } };
    expect(prochaineOuverture({ ...base, ...e })).toEqual({ ouvrir: "vague-2" });
  });

  it("toutes ouvertes : attend", () => {
    expect(motif({ lignes: [ligne("vague-2"), ligne("vague-3")] })).toContain("toutes");
  });
});
