// Avenant n° 2 : les trois e-mails d'avenant lisent `versionCible` (« 2.11 ») ; sans elle, ou illisible, le texte
// d'avant (« 2.8 ») est rendu À L'IDENTIQUE. Mutation qui fait rougir : ignorer `versionCible`.
import { describe, expect, it } from "vitest";

import { SITE_URL as SITE_URL_BRUT } from "@/lib/site-url";
import { renderEmailTemplate } from "../index";

const SITE_URL = `https://${new URL(SITE_URL_BRUT).host}`;
const CHARGE = {
  prenom: "Camille",
  versionSignee: "2.8",
  lienAvenant: `${SITE_URL}/apporteur/dossier/D1/JETON-FICTIF/avenant`,
  dateEffet: "1 mars 2027",
};
const rendre = async (nom: string, extra: Record<string, unknown> = {}) => {
  const r = await renderEmailTemplate(nom as never, "fr", { ...CHARGE, ...extra });
  return { html: r.html, t: r.text.replace(/\s+/g, " ") };
};

describe("e-mails de l'avenant n° 2", () => {
  it("proposé et relance : « vous avez signé la version 2.8, et nous vous proposons la version 2.11 »", async () => {
    for (const nom of ["apporteur-avenant-propose", "apporteur-avenant-relance"]) {
      const r = await rendre(nom, { versionCible: "2.11" });
      expect(r.t).toContain(
        "vous avez signé la version 2.8, et nous vous proposons la version 2.11.",
      );
      expect(r.t).not.toContain("la version 2.8.");
    }
  });

  it("enregistré : version 2.11, date d'effet, pièces du n° 2", async () => {
    const r = await rendre("apporteur-avenant-enregistre", { versionCible: "2.11" });
    expect(r.t).toContain("La version 2.11 s'applique à partir du 1 mars 2027.");
    expect(r.t).toContain("Vous trouvez ci-joint l'avenant, le contrat 2.11 et la preuve");
    expect(r.t).not.toContain("2.8");
  });

  it("sans `versionCible`, ou valeur illisible : rendu identique à celui d'avant", async () => {
    for (const nom of [
      "apporteur-avenant-propose",
      "apporteur-avenant-relance",
      "apporteur-avenant-enregistre",
    ]) {
      const avant = await rendre(nom);
      expect((await rendre(nom, { versionCible: "<b>9</b>" })).html).toBe(avant.html);
      expect((await rendre(nom, { versionCible: "2.8" })).html).toBe(avant.html);
    }
    expect((await rendre("apporteur-avenant-enregistre")).t).toContain(
      "Vous trouvez ci-joint l'avenant, le contrat 2.8 et la preuve",
    );
  });
});
