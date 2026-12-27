/**
 * Lot 7-B2 : derniers défauts de recette du parcours (M1, Q3, Q5). Données inventées.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  stats: vi.fn(),
  dossier: null as unknown,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: (...a: unknown[]) => h.stats(...a),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/demande-aide", () => ({ envoyerDemandeAide: vi.fn() }));
vi.mock("../VueActiviteV10", () => ({ VueActiviteV10: () => null }));
vi.mock("../../actions-lien-expire", () => ({
  demanderNouveauLien: async () => ({ envoye: true, message: "C'est fait." }),
}));

import AidePage from "../../aide/page";
import { LienExpire } from "../../LienExpire";
import { PageActiviteV10 } from "../PageActiviteV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = null;
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});
afterEach(() => {
  cleanup();
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

describe("M1 : « Mon activité » sans aucune déclaration", () => {
  const page = async (periode?: string) =>
    (
      await PageActiviteV10({
        dossier: { id: ID, prenom: "Camille", signeParSocieteAt: new Date() },
        jeton: "x",
        recherche: periode ? { periode } : {},
      })
    ).props as { jamaisRien: boolean };

  it("jamais rien eu : état vide complet, quelle que soit la période", async () => {
    h.stats.mockResolvedValue({ vide: true });
    expect((await page("6")).jamaisRien).toBe(true);
  });
  it("rien sur la période, mais une activité avant : la phrase de la période reste", async () => {
    h.stats
      .mockResolvedValueOnce({ vide: true })
      .mockResolvedValueOnce({ vide: false })
      .mockResolvedValue({ vide: false });
    expect((await page("3")).jamaisRien).toBe(false);
  });
  it("des chiffres sur la période : aucune lecture de plus", async () => {
    h.stats.mockResolvedValue({ vide: false });
    expect((await page("6")).jamaisRien).toBe(false);
    expect(h.stats).toHaveBeenCalledTimes(2);
  });
});

describe("Q3 : le conseil « écran d'accueil »", () => {
  it("n'apparaît qu'après l'envoi du nouveau lien", async () => {
    render(<LienExpire id={ID} jeton="x" integre astuce="Conseil inventé." />);
    expect(screen.queryByText("Conseil inventé.")).toBeNull();
    await act(async () => {
      fireEvent.submit(screen.getByRole("button").closest("form")!);
    });
    expect(screen.getByText("Conseil inventé.")).toBeTruthy();
  });
});

describe("Q5 : page Aide fermée", () => {
  const aide = () => AidePage({ params: Promise.resolve({ id: ID, jeton: "x" }) });

  it("nouvel espace allumé : la page neutre des autres pages", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    await expect(aide()).rejects.toThrow("NEXT_NOT_FOUND");
  });
  it("éteint : l'écran d'avant, sans 404", async () => {
    await expect(aide()).resolves.toBeTruthy();
  });
});
