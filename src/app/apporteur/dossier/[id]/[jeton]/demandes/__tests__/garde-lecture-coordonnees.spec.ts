// Verdict G4 / avenant [X].18 (b) : nom, e-mail, téléphone et message du client ne sortent de la lecture de l'espace
// qu'APRÈS l'acceptation. Pendant l'offre et après la caducité, la demande n'en porte aucun (T3 a).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ligne: null as Record<string, unknown> | null,
  erreur: false,
  allume: true,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => h.allume,
}));
vi.mock("@/server/equipe/demandes/garde-repository", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/demandes/garde-repository")>()),
  lireGarde: async () => {
    if (h.erreur) throw new Error("base en panne");
    return h.ligne;
  },
}));

import { avecGardes, avecOrigineDesDoublons } from "../garde-lecture";
import type { DemandeEspace } from "../types";

const demande = (): DemandeEspace =>
  ({
    id: "d1",
    creeAt: new Date("2026-12-16T09:00:00Z"),
    avecCoordonnees: true,
    entreprise: "Atelier Démo",
    contactNom: "Camille Démo",
    telephone: "0600000000",
    email: "camille@exemple.invalid",
    ville: "Villefictive",
    message: "Mon numéro : 0600000000",
    rappelSouhaite: true,
  }) as DemandeEspace;

const ligne = (p: Record<string, unknown>) => ({
  id: "d1",
  majAt: new Date(),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
  promesseClientAt: null,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  repriseAt: null,
  repriseMotif: null,
  ...p,
});

beforeEach(() => {
  h.ligne = null;
  h.erreur = false;
  h.allume = true;
});

describe("avecGardes : coordonnées du client", () => {
  it("pendant l'offre : ni nom, ni téléphone, ni e-mail, ni message ; l'indication de rappel et la ville restent", async () => {
    h.ligne = { ...ligne({}), etat: "GARDEE" };
    const [d] = await avecGardes([demande()]);
    expect(d!.contactNom).toBeNull();
    expect(d!.telephone).toBeNull();
    expect(d!.email).toBeNull();
    expect(d!.message).toBeNull();
    expect(d!.rappelSouhaite).toBe(true);
    expect(d!.ville).toBe("Villefictive");
  });

  it("offre caduque : toujours aucune coordonnée", async () => {
    h.ligne = {
      ...ligne({ repriseAt: new Date("2026-12-16T17:00:00Z"), repriseMotif: "garde_echue" }),
      etat: "REPRISE",
    };
    const [d] = await avecGardes([demande()]);
    expect([d!.contactNom, d!.telephone, d!.email, d!.message]).toEqual([null, null, null, null]);
  });

  it("acceptée : les coordonnées apparaissent", async () => {
    h.ligne = {
      ...ligne({
        rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
        rappelPersonneIssue: "acceptee",
      }),
      etat: "RESERVEE",
    };
    const [d] = await avecGardes([demande()]);
    expect(d!.contactNom).toBe("Camille Démo");
    expect(d!.telephone).toBe("0600000000");
    expect(d!.email).toBe("camille@exemple.invalid");
  });

  // Verdict n° 2, R2 : l'erreur de lecture échoue FERMÉ (jamais la liste telle quelle, avec les coordonnées).
  it("R2 : erreur de lecture de la garde : aucune coordonnée ne sort", async () => {
    h.erreur = true;
    const [d] = await avecGardes([demande()]);
    expect([d!.contactNom, d!.telephone, d!.email, d!.message]).toEqual([null, null, null, null]);
    expect(d!.garde).toBeUndefined();
    expect(d!.entreprise).toBe("Atelier Démo");
  });

  it("R2 : une demande dont la lecture échoue perd ses coordonnées sans toucher les autres", async () => {
    h.ligne = {
      ...ligne({
        rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
        rappelPersonneIssue: "acceptee",
      }),
      etat: "RESERVEE",
    };
    const ok = demande();
    const ko = { ...demande(), id: "d2" };
    const lire = await import("@/server/equipe/demandes/garde-repository");
    const origine = vi.spyOn(lire, "lireGarde");
    origine.mockImplementation(async (id: string) => {
      if (id === "d2") throw new Error("panne");
      return h.ligne as never;
    });
    const [a, b] = await avecGardes([ok, ko]);
    origine.mockRestore();
    expect(a!.contactNom).toBe("Camille Démo");
    expect(b!.contactNom).toBeNull();
    expect(b!.email).toBeNull();
  });

  it("interrupteur éteint : la liste revient telle quelle (le masque du régime est posé à la lecture, voir lecture-masque-coordonnees)", async () => {
    h.allume = false;
    const [d] = await avecGardes([demande()]);
    expect(d!.contactNom).toBe("Camille Démo");
  });
  it("décision A : interrupteur éteint, une demande DU RÉGIME garde sa carte (l'offre déjà posée reste prenable)", async () => {
    h.allume = false;
    h.ligne = { ...ligne({ promesseClientAt: new Date("2026-12-16T18:00:00Z") }), etat: "GARDEE" };
    const [d] = await avecGardes([{ ...demande(), regimeOffre: true }]);
    expect(d!.garde?.gardeJusquAt).toEqual(new Date("2026-12-16T17:00:00Z"));
    expect(d!.contactNom).toBeNull();
  });
});

describe("avecOrigineDesDoublons", () => {
  const g = (p: Record<string, unknown>) => ({ ...ligne({ siren: "123456789", ...p }) }) as never;
  it("retrouve la demande d'origine (même SIREN, vraie offre, reçue avant) ; rien sans SIREN", () => {
    const origine = {
      ...demande(),
      id: "d0",
      creeAt: new Date("2026-12-15T10:00:00Z"),
      garde: g({ promesseClientAt: new Date() }),
    };
    const doublon = { ...demande(), id: "d1", garde: g({}) };
    const sansSiren = { ...demande(), id: "d2", garde: g({ siren: null }) };
    const [, d, s] = avecOrigineDesDoublons([origine, doublon, sansSiren]);
    expect(d!.garde?.origineRecueAt).toEqual(new Date("2026-12-15T10:00:00Z"));
    expect(s!.garde?.origineRecueAt).toBeUndefined();
  });
});
