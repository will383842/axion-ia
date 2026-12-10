// DS-14 : la page /pour-moi n'existe que si le V10 ET « Pour moi » sont allumés (sinon 404 neutre, comme sur main).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async (id: string) => ({
    id,
    prenom: "Camille",
    nom: "Durand",
    statut: "signe",
  })),
}));
vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipeV2: vi.fn(async () => ({ etat: "aucune" })),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = Promise.resolve({ id: ID, jeton: "j" });
afterEach(() => vi.unstubAllEnvs());

describe("page /pour-moi", () => {
  it("éteinte (un des deux interrupteurs manque) : 404 neutre", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", "");
    await expect(Page({ params })).rejects.toThrow("NEXT_NOT_FOUND");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", "true");
    await expect(Page({ params })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("allumée : rend l'écran", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", "true");
    const el = await Page({ params });
    expect(el).toBeTruthy();
  });
});
