import { describe, expect, it } from "vitest";
import { publicDuJob } from "../public-du-job";
import { getPublic } from "../publics";

const ORGS = [
  "entreprise_privee",
  "ecole",
  "universite",
  "mairie",
  "collectivite",
  "hopital",
  "association",
  "comite_entreprise",
  "opco",
  "carsat",
  "etablissement_public",
  "autre",
] as const;
const TAILLES = ["TPE", "PME", "ETI", "GRANDE_ENTREPRISE"] as const;

describe("publicDuJob", () => {
  it("chaque valeur d'organisation rend un id valide ou undefined", () => {
    for (const org of ORGS) {
      const id = publicDuJob({ org });
      if (id !== undefined) expect(getPublic(id), org).toBeDefined();
    }
  });
  it("chaque taille rend un id valide", () => {
    for (const size of TAILLES) expect(getPublic(publicDuJob({ size })!), size).toBeDefined();
  });
  it("l'organisation prime sur la taille", () => {
    expect(publicDuJob({ org: "mairie", size: "TPE" })).toBe("collectivite-services");
    expect(publicDuJob({ org: "entreprise_privee", size: "ETI" })).toBe("dirigeant-pme");
    expect(publicDuJob({ size: "GRANDE_ENTREPRISE" })).toBe("dirigeant-pme");
  });
  it("rien → undefined", () => {
    expect(publicDuJob({})).toBeUndefined();
    expect(publicDuJob({ size: null, org: null })).toBeUndefined();
  });
});
