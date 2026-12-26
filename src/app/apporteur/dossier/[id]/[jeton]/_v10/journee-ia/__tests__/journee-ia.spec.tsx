/**
 * L'onglet « La Journée IA » : éteint par défaut, réservé au nouvel espace et à un contrat signé ;
 * chacun ne voit que son dossier ; aucune condition de l'offre dans les textes.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOSSIERS: Record<string, { id: string; prenom: string; statut: string; jeton: string }> = {
  "a-1": { id: "a-1", prenom: "Camille", statut: "signe", jeton: "jeton-a" },
  "b-2": { id: "b-2", prenom: "Dominique", statut: "signe", jeton: "jeton-b" },
};
const lire = vi.fn(async (id: string, jeton: string) =>
  DOSSIERS[id]?.jeton === jeton ? DOSSIERS[id] : null,
);

vi.mock("../../../lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: (id: string, jeton: string) => lire(id, jeton),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({
  etatDeLaPage: (s: string) => (s === "signe" ? "signe" : "a-signer"),
}));
vi.mock("../../CadreV10", () => ({
  CadreV10: (p: { prenom: string; children: React.ReactNode }) => (
    <main data-prenom={p.prenom}>{p.children}</main>
  ),
}));

import { VueJourneeIaV10 } from "../VueJourneeIaV10";
import { TEXTES_JOURNEE_IA } from "../textes";

const rendre = async (id: string, jeton: string, vue: string | null = "journee-ia") => {
  const e = await VueJourneeIaV10(id, jeton, Promise.resolve({ vue: vue ?? undefined }));
  return e === null ? null : renderToStaticMarkup(e);
};

beforeEach(() => {
  vi.stubEnv("APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  lire.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("onglet « La Journée IA »", () => {
  it.each(["APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "APPORTEUR_ESPACE_V10_ENABLED"])(
    "%s éteint : rien, et aucune lecture",
    async (cle) => {
      vi.stubEnv(cle, "");
      expect(await rendre("a-1", "jeton-a")).toBeNull();
      expect(lire).not.toHaveBeenCalled();
    },
  );

  it("sans la vue demandée : la page « Mes supports » continue", async () => {
    expect(await rendre("a-1", "jeton-a", null)).toBeNull();
  });

  it("deux apporteurs : chacun voit le sien, jamais avec le lien de l'autre", async () => {
    const a = await rendre("a-1", "jeton-a");
    const b = await rendre("b-2", "jeton-b");
    expect(a).toContain("Camille");
    expect(a).not.toMatch(/Dominique|jeton-b|b-2/);
    expect(b).toContain("Dominique");
    expect(b).not.toMatch(/Camille|jeton-a|a-1/);
    expect(await rendre("b-2", "jeton-a")).toBeNull();
  });

  it("contrat non signé : rien", async () => {
    lire.mockResolvedValueOnce({ id: "a-1", prenom: "Camille", statut: "autre", jeton: "jeton-a" });
    expect(await rendre("a-1", "jeton-a")).toBeNull();
  });

  it("aucune condition de l'offre ni mot interdit à l'écran", async () => {
    const texte = (await rendre("a-1", "jeton-a"))!.replace(/<[^>]+>/g, " ");
    const sansRenvoi = texte.replace(TEXTES_JOURNEE_IA.presenter.renvoi, "");
    expect(sansRenvoi).not.toMatch(
      /€|\bHT\b|\bTTC\b|\bprix\b|rembours|garantie|financ|OPCO|CPF|jours ouvrés|Diagnostic|abonnement|par mois|apporteur d/i,
    );
  });
});
