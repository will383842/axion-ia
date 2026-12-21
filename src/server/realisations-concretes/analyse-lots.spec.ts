import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analyserLot, validerRealisations } from "./analyse-lots";

const TEXTE = readFileSync(join(__dirname, "__fixtures__", "lot-99-exemple.md"), "utf8");
const fiches = analyserLot("lot-99-exemple.md", TEXTE.replace(/\n/g, "\r\n"));
const par = (id: string) => fiches.find((f) => f.id === id)!;

describe("analyserLot", () => {
  it("garde les fiches normales et ignore la fiche fusionnée", () => {
    expect(fiches.map((f) => f.id)).toEqual(["OC-01", "OC-02", "OC-03", "OC-05", "OC-06"]);
  });
  it("renseigne le lot, la section et les champs, sans \\r", () => {
    const f = par("OC-01");
    expect(f.lot).toBe("lot-99");
    expect(f.section).toBe("Section bâtiment");
    expect(f.titre).toBe("Les devis du chantier partent le jour même");
    expect(f.vecu).not.toContain("\r");
    expect(f.ligneDevis).toContain("assistant de devis");
  });
  it("découpe les résultats", () => {
    expect(par("OC-01").resultats).toEqual(["Chiffre d'affaires", "Productivité"]);
    expect(par("OC-03").resultats).toEqual(["Charges", "Productivité"]);
    expect(par("OC-05").resultats).toEqual(["Productivité"]);
  });
  it("retire la parenthèse de renvoi", () => {
    expect(par("OC-05").vecu).toBe("Le planning de la semaine se refait à la main chaque vendredi");
  });
});

describe("validerRealisations", () => {
  it("accepte les fiches valides et signale seulement le montant en euros", () => {
    const erreurs = validerRealisations(fiches);
    expect(erreurs.map((e) => e.id)).toEqual(["OC-06"]);
  });
  it("signale doublons, champ vide, renvoi et mots interdits", () => {
    const base = par("OC-01");
    const e = validerRealisations([
      base,
      base,
      { ...base, id: "X-1", vecu: "" },
      { ...base, id: "X-2", vecu: "Voir OC-03 pour le détail" },
      { ...base, id: "X-3", vecu: "Un de nos clients a gagné 20 %" },
      { ...base, id: "X-4", vecu: "Un workflow avec une API", changement: "Sans licenciement" },
      { ...base, id: "X-5", vecu: "Un rapide tour de CRM" },
      { ...base, id: "X-6", vecu: "Une rapide api-less approche" },
    ]);
    const ids = (id: string) => e.filter((x) => x.id === id).length;
    expect(ids("OC-01")).toBe(1);
    expect(ids("X-1")).toBe(1);
    expect(ids("X-2")).toBe(1);
    expect(ids("X-3")).toBeGreaterThanOrEqual(2);
    expect(ids("X-4")).toBeGreaterThanOrEqual(2);
    expect(ids("X-5")).toBe(1);
    expect(ids("X-6")).toBe(1);
  });
});
