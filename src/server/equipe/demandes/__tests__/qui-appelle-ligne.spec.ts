import { describe, expect, it } from "vitest";

import { A_VERIFIER } from "../qui-appelle";
import {
  lireQuiAppelleDeLaDemande,
  phraseQuiAppelle,
  type LigneQuiAppelleLue,
} from "../qui-appelle-ligne";

const MAINTENANT = new Date("2026-12-07T10:00:00.000Z");
const DANS_2H = new Date("2026-12-07T12:00:00.000Z");

const base: LigneQuiAppelleLue = {
  regime: "appel_v4",
  informe: "avec_coordonnees",
  apporteurId: "a1",
  appelEtat: null,
  appelJusquAt: null,
  gardeJusquAt: DANS_2H,
  repriseAt: null,
  repriseMotif: null,
};

describe("phraseQuiAppelle", () => {
  it("régime éteint : aucune ligne", () => {
    expect(phraseQuiAppelle({ ...base, regime: null }, "Camille", MAINTENANT)).toBeNull();
    expect(phraseQuiAppelle({ ...base, regime: "garde_v3" }, "Camille", MAINTENANT)).toBeNull();
  });

  it("offre en cours : le collaborateur a la main jusqu'à l'heure limite", () => {
    const t = phraseQuiAppelle(base, "Camille", MAINTENANT)!;
    expect(t).toContain("Camille");
    expect(t).toContain("Ne pas appeler avant");
  });

  it("option ou essai : l'heure limite est celle de l'option", () => {
    const t = phraseQuiAppelle(
      { ...base, appelEtat: "option", gardeJusquAt: null, appelJusquAt: DANS_2H },
      "Camille",
      MAINTENANT,
    )!;
    expect(t).toContain("Ne pas appeler avant");
  });

  it("entreprise déjà suivie : Axion-IA.com appelle, sans nommer l'autre collaborateur", () => {
    const t = phraseQuiAppelle(
      { ...base, repriseAt: MAINTENANT, informe: "sans_coordonnees_deja_suivie" },
      "Camille",
      MAINTENANT,
    )!;
    expect(t).toContain("Axion-IA.com");
    expect(t).not.toContain("Camille");
  });

  it("offres en pause : Axion-IA.com appelle", () => {
    const t = phraseQuiAppelle(
      { ...base, repriseAt: MAINTENANT, informe: "non_envoye_pause" },
      "Camille",
      MAINTENANT,
    )!;
    expect(t).toContain("Axion-IA.com");
  });

  it("dans le doute : à vérifier dans la fiche, jamais « ne pas appeler »", () => {
    const doutes: Array<[LigneQuiAppelleLue, string | null]> = [
      [{ ...base, gardeJusquAt: null }, "Camille"],
      [{ ...base, apporteurId: null }, "Camille"],
      [{ ...base, informe: "sans_coordonnees_sans_siret" }, "Camille"],
      [{ ...base, repriseAt: MAINTENANT, informe: "avec_coordonnees" }, "Camille"],
      [base, null],
      [{ ...base, gardeJusquAt: new Date("2026-12-07T09:00:00.000Z") }, "Camille"],
    ];
    for (const [l, prenom] of doutes) {
      const t = phraseQuiAppelle(l, prenom, MAINTENANT);
      expect(t).toBe(A_VERIFIER);
      expect(t).not.toMatch(/ne pas appeler/i);
    }
  });
});

describe("lireQuiAppelleDeLaDemande", () => {
  const db = (ligne: unknown, membre: unknown = { firstName: "Camille" }) =>
    ({
      teamMemberDemande: { findUnique: async () => ligne },
      teamMember: { findUnique: async () => membre },
    }) as never;

  it("aucune ligne ou régime éteint : null (texte inchangé)", async () => {
    expect(await lireQuiAppelleDeLaDemande("s", MAINTENANT, db(null))).toBeNull();
    expect(
      await lireQuiAppelleDeLaDemande(
        "s",
        MAINTENANT,
        db({ ...base, regime: null, memberId: "m" }),
      ),
    ).toBeNull();
  });

  it("régime d'appel : la phrase", async () => {
    const t = await lireQuiAppelleDeLaDemande("s", MAINTENANT, db({ ...base, memberId: "m" }));
    expect(t).toContain("Camille");
  });

  it("lecture en échec : à vérifier dans la fiche", async () => {
    const casse = {
      teamMemberDemande: {
        findUnique: async () => {
          throw new Error("base muette");
        },
      },
      teamMember: { findUnique: async () => null },
    } as never;
    expect(await lireQuiAppelleDeLaDemande("s", MAINTENANT, casse)).toBe(A_VERIFIER);
  });
});
