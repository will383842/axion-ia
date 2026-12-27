// Indicateur des présentations : règle de jugement et réglage éteint. Montants inventés.
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lectures: 0 }));
vi.mock("@/lib/prisma", () => ({
  // Toute lecture se compte, puis échoue.
  prisma: new Proxy(
    {},
    {
      get: () => {
        h.lectures += 1;
        throw new Error("lecture");
      },
    },
  ),
}));

import {
  jugerPresentes,
  lireIndicateurPresentations,
  mesurerPresentations,
  PRESENTES_MINIMUM,
  type ChiffresPresentes,
} from "../presentations-mesure";

const juger = (p: Partial<ChiffresPresentes>, nbAQualifier = 0) =>
  jugerPresentes({
    chiffres: {
      avecJournee: PRESENTES_MINIMUM,
      avecDeuxJournees: 0,
      nbJournees: 10,
      resultatJourneesCents: -1_000,
      primesCents: 0,
      complementairesHtCents: 0,
      ...p,
    },
    nbAQualifier,
  }).etat;

afterEach(() => vi.unstubAllEnvs());

describe("indicateur des présentations", () => {
  it("rouge seulement quand tout le chiffre d'affaires complémentaire ne couvre pas le manque", () => {
    expect(juger({ complementairesHtCents: 999 })).toBe("rouge");
    expect(juger({ complementairesHtCents: 1_000 })).toBe("a_trancher");
    expect(juger({ resultatJourneesCents: 0 })).toBe("vert");
  });

  it("données insuffisantes : ni vert ni rouge", () => {
    expect(juger({ avecJournee: PRESENTES_MINIMUM - 1 })).toBe("pas_assez_de_recul");
    expect(juger({ avecJournee: PRESENTES_MINIMUM - 1, resultatJourneesCents: 5 })).toBe(
      "pas_assez_de_recul",
    );
    expect(juger({ resultatJourneesCents: null })).toBe("pas_assez_de_recul");
    // Un montant manquant : jamais un « vert » ; un « rouge » reste certain.
    expect(juger({ resultatJourneesCents: 5 }, 1)).toBe("pas_assez_de_recul");
    expect(juger({ complementairesHtCents: 5_000 }, 1)).toBe("pas_assez_de_recul");
    expect(juger({}, 1)).toBe("rouge");
  });

  it("réglage éteint : aucune requête", async () => {
    h.lectures = 0;
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(await mesurerPresentations()).toBeNull();
    expect(await lireIndicateurPresentations()).toBeNull();
    expect(h.lectures).toBe(0);
  });
});
