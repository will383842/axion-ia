// @vitest-environment node
// « Bien démarrer » : la page. Éteint = 404 neutre SANS aucune lecture ; jeton faux ou dossier restreint = 404 neutre ;
// lien d'exemple de l'aperçu de la console = écran d'exemple, jamais un 404 ; allumé = la vue reçoit le dossier lu.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  lireDossierOuAccueil: vi.fn(),
  lireDemarrage: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: vi.fn(),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: h.lireDossierOuAccueil,
}));
vi.mock("@/features/apporteurs-reseau/demarrage/lecture", () => ({
  lireDemarrage: h.lireDemarrage,
}));
vi.mock("@/features/apporteurs-reseau/demarrage/actions", () => ({
  cocherEtapeDemarrage: async () => {},
  repondreGoogleBusiness: async () => {},
  rangerParcoursDemarrage: async () => {},
  rouvrirParcoursDemarrage: async () => {},
}));
vi.mock("../_v10/VueDemarrerV10", () => ({
  VueDemarrerV10: (p: { lecture: unknown; ouvrir: string | null; googleOui: boolean }) => (
    <div
      data-vue="demarrer"
      data-lecture={p.lecture === null ? "null" : "ok"}
      data-ouvrir={p.ouvrir ?? ""}
    />
  ),
}));

import { renderToStaticMarkup } from "react-dom/server";

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import DemarrerPage from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
const params = (id = ID) => Promise.resolve({ id, jeton: JETON });
const requete = (o: { ouvrir?: string; google?: string } = {}) => Promise.resolve(o);

beforeEach(() => {
  vi.clearAllMocks();
  h.lireDossierOuAccueil.mockResolvedValue({
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
  });
  h.lireDemarrage.mockResolvedValue({ parcours: {}, premiereEntrepriseFaite: false, accord: "m" });
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
});

describe("la page demarrer", () => {
  it("interrupteur ÉTEINT : 404 neutre, ni le dossier ni la table ne sont lus", async () => {
    await expect(DemarrerPage({ params: params(), searchParams: requete() })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(h.lireDossierOuAccueil).not.toHaveBeenCalled();
    expect(h.lireDemarrage).not.toHaveBeenCalled();
  });

  it("allumé, jeton faux : 404 neutre et aucune lecture de la table", async () => {
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
    h.lireDossierOuAccueil.mockResolvedValue(null);
    await expect(DemarrerPage({ params: params(), searchParams: requete() })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(h.lireDemarrage).not.toHaveBeenCalled();
  });

  it("allumé, dossier non signé ou restreint : 404 neutre", async () => {
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
    for (const d of [
      { id: ID, statut: "dossier_en_cours", restreint: false },
      { id: ID, statut: "signe", restreint: true },
    ]) {
      h.lireDossierOuAccueil.mockResolvedValueOnce(d);
      await expect(DemarrerPage({ params: params(), searchParams: requete() })).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
    }
    expect(h.lireDemarrage).not.toHaveBeenCalled();
  });

  it("le lien d'EXEMPLE de l'aperçu de la console n'est jamais un 404", async () => {
    const r = await DemarrerPage({ params: params(ID_DOSSIER_EXEMPLE), searchParams: requete() });
    expect(r).toBeTruthy();
    expect(h.lireDemarrage).not.toHaveBeenCalled();
  });

  it("allumé : la vue reçoit la lecture ; une étape inconnue dans ?ouvrir= est ignorée", async () => {
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
    const ok = renderToStaticMarkup(
      await DemarrerPage({ params: params(), searchParams: requete({ ouvrir: "linkedin" }) }),
    );
    expect(ok).toContain('data-ouvrir="linkedin"');
    const inconnu = renderToStaticMarkup(
      await DemarrerPage({ params: params(), searchParams: requete({ ouvrir: "<script>" }) }),
    );
    expect(inconnu).toContain('data-ouvrir=""');
  });

  it("allumé, lecture qui échoue : la vue reçoit null (état d'erreur), jamais une page blanche", async () => {
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
    h.lireDemarrage.mockRejectedValue(new Error("table absente"));
    const html = renderToStaticMarkup(
      await DemarrerPage({ params: params(), searchParams: requete() }),
    );
    expect(html).toContain('data-lecture="null"');
  });
});
