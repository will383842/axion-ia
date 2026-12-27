import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

import { LIENS_SITE, cheminPage, estOfficiel, hrefAppel } from "../liens";
import { REGISTRE } from "../registre";
import { RACINE } from "./essais";

describe("adresses", () => {
  it("la règle de proxy.ts (un seul segment) ne capture pas nos adresses", () => {
    // Expression recopiée de `src/proxy.ts`, bloc « 0ter. Recrutement commercial ».
    const regle = /^\/(fr|en)\/devenir-commercial-ia\/([^/]+)\/?$/;
    expect(readFileSync(join(RACINE, "src/proxy.ts"), "utf8")).toContain(regle.source);
    for (const e of REGISTRE) {
      expect(regle.test(cheminPage(e.slug))).toBe(false);
      expect(regle.test(`${cheminPage(e.slug)}/`)).toBe(false);
    }
    expect(regle.test("/fr/devenir-commercial-ia/un-sujet")).toBe(true);
  });

  it("chaque étiquette `depuis` passe le format du rendez-vous", () => {
    for (const e of REGISTRE) expect(lireDepuis(e.depuis)).toBe(e.depuis);
    expect(hrefAppel("aa-commission")).toBe("/fr/appel/apporteur?depuis=aa-commission");
  });

  it("le format refuse une étiquette fautive", () => {
    expect(lireDepuis("aa_commission !")).toBeNull();
    expect(lireDepuis(`aa-${"x".repeat(60)}`)).toBeNull();
  });

  it("la liste fermée ne contient ni la grille ni la vidéo", () => {
    for (const l of LIENS_SITE) expect(l).not.toMatch(/commissions|video/);
  });

  it("sites officiels : https et domaine exact", () => {
    expect(estOfficiel("https://www.urssaf.fr/accueil.html")).toBe(true);
    expect(estOfficiel("http://www.urssaf.fr/")).toBe(false);
    expect(estOfficiel("https://faux-urssaf.fr/")).toBe(false);
    expect(estOfficiel("pas une adresse")).toBe(false);
  });
});
