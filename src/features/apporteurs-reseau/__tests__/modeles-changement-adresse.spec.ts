/**
 * Lot 4 : les cinq e-mails du changement d'adresse sont VISIBLES dans les modèles de la console et NON MODIFIABLES.
 * Les gabarits sont les VRAIS (rendu complet sur la charge d'exemple) ; seule la lecture de réglages est simulée.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import {
  GABARITS_CHANGEMENT_ADRESSE,
  lireApercusChangementAdresse,
} from "../modeles-changement-adresse";
import { GABARITS_MODELES, estGabaritDeModele } from "../modeles-emails";

describe("modèles du changement d'adresse : lisibles, jamais modifiables", () => {
  it("les cinq gabarits sont hors du périmètre fermé des modèles modifiables", () => {
    expect(GABARITS_CHANGEMENT_ADRESSE).toHaveLength(5);
    for (const g of GABARITS_CHANGEMENT_ADRESSE) {
      expect((GABARITS_MODELES as readonly string[]).includes(g), g).toBe(false);
      expect(estGabaritDeModele(g), g).toBe(false);
    }
  });

  it("chaque gabarit se rend (6 aperçus : « change » a deux versions), objet et corps non vides", async () => {
    const apercus = await lireApercusChangementAdresse();
    expect(apercus).toHaveLength(6);
    expect(new Set(apercus.map((a) => a.gabarit))).toEqual(new Set(GABARITS_CHANGEMENT_ADRESSE));
    for (const a of apercus) {
      expect(a.apercu, `${a.gabarit} ${a.variante ?? ""}`).not.toBeNull();
      expect(a.sujet).toBeTruthy();
      expect(a.apercu?.html.length).toBeGreaterThan(200);
    }
  });

  it("les deux versions de « change » sont bien différentes", async () => {
    const [ancienne, nouvelle] = (await lireApercusChangementAdresse()).filter(
      (a) => a.gabarit === "apporteur-email-change",
    );
    expect(ancienne?.apercu?.texte).toContain("Ce n'est pas moi");
    expect(nouvelle?.apercu?.texte).not.toContain("Ce n'est pas moi");
  });
});
