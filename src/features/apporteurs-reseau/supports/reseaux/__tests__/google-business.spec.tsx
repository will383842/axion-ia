// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));

import { kitDe } from "../catalogue-reseaux";
import { GOOGLE_BUSINESS } from "../google-business";
import { garderVocabulaire } from "../textes/vocabulaire";
import { descriptifDe } from "../textes/descriptif";
import { OCTETS_MIN_GOOGLE, specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";
import { delaiRendu, testsVisuelsV41 } from "./__fixtures__/controles-v41";

delaiRendu();

const IDS = ["gbp-logo", "gbp-couverture", "gbp-photo"] as const;

describe("Google : la fiche d'Axion-IA.com, jamais une fiche de collaborateur", () => {
  it("le parcours ne propose jamais de créer une fiche", () => {
    const tout = [
      GOOGLE_BUSINESS.pourquoi,
      ...GOOGLE_BUSINESS.avertissements,
      ...GOOGLE_BUSINESS.etapes.flatMap((e) => [e.titre, e.texte, e.repereEcran ?? ""]),
    ].join(" ");
    expect(tout).not.toMatch(
      /Créer un profil|Créez votre fiche|business\.google\.com|Je me déplace/i,
    );
    expect(tout).not.toMatch(/je vous présente|nos services|consultant/i);
    expect(garderVocabulaire(tout)).toEqual([]);
    expect(tout).not.toMatch(/obligatoire|vous devez/i);
  });

  it("5 étapes, sans champ de texte à coller, avertissement en tête", () => {
    expect(GOOGLE_BUSINESS.etapes.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(GOOGLE_BUSINESS.champs).toEqual([]);
    expect(GOOGLE_BUSINESS.nom).toBe("Google (fiche d’Axion-IA.com)");
    expect(GOOGLE_BUSINESS.dureeEstimee).toBe("5 minutes");
    expect(GOOGLE_BUSINESS.avertissements[0]).toMatch(/Ne créez pas de fiche Google à votre nom/);
    for (const e of GOOGLE_BUSINESS.etapes) {
      expect(e.titre.length).toBeLessThanOrEqual(60);
      expect(e.texte.length).toBeLessThanOrEqual(220);
    }
  });

  it("seul gbp-photo est montré à la personne ; les trois gabarits existent pour la console", () => {
    expect(GOOGLE_BUSINESS.visuels.map((v) => v.id)).toEqual(["gbp-photo"]);
    for (const id of IDS) expect(specVisuel("google-business", id)).not.toBeNull();
    expect(specVisuel("google-business", "gbp-couverture")).toMatchObject({
      largeur: 1024,
      hauteur: 576,
    });
  });

  it("carte masquée par défaut (sans interrupteur ni lien) ; montrée seulement si l'appelant passe la fiche", () => {
    for (const p of PERSONNES) {
      expect(kitDe(p).reseaux.map((r) => r.cle)).not.toContain("google-business");
      expect(kitDe(p, { fiche: "", avis: "x" }).reseaux.map((r) => r.cle)).not.toContain(
        "google-business",
      );
      expect(kitDe(p, { fiche: "https://x", avis: "" }).reseaux.map((r) => r.cle)).toContain(
        "google-business",
      );
    }
  });

  it("plus de descriptif Google : ni longSansLien, ni « nos services »", () => {
    for (const p of PERSONNES) {
      const d = descriptifDe(p);
      expect(Object.keys(d)).toEqual(["titre", "court", "moyen", "long"]);
      expect(Object.values(d).join(" ")).not.toMatch(/nos services|je vous présente/i);
    }
  });
});

describe("Google : visuels de la fiche officielle", () => {
  testsVisuelsV41("google-business", IDS, { variantesSansMetier: false });

  it("poids : au-dessus du plancher de Google (10 Ko)", async () => {
    const { rendreVisuel } = await import("../rendu/rendu");
    for (const id of IDS) {
      const f = await rendreVisuel(PERSONNES[0], "google-business", id);
      expect(f!.octets.length).toBeGreaterThanOrEqual(OCTETS_MIN_GOOGLE);
    }
  });
});
