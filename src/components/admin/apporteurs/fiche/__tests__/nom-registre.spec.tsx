import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ registre: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireRegistre: (...a: unknown[]) => h.registre(...a),
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
}));

import { NomRegistre } from "../NomRegistre";

const rendre = async () =>
  renderToStaticMarkup(await NomRegistre({ siren: "732829320", siret: null }));
const ent = (over: Record<string, unknown>) => ({
  ok: true,
  entreprise: { siren: "732829320", denomination: "X", active: true, ...over },
});

beforeEach(() => vi.clearAllMocks());

describe("NomRegistre", () => {
  it("société : raison sociale, active, date de création", async () => {
    h.registre.mockResolvedValue(
      ent({ nomRegistre: "ACME SAS", dateCreationRegistre: "2015-03-02" }),
    );
    const html = await rendre();
    expect(html).toContain("Nom enregistré au registre");
    expect(html).toContain("ACME SAS");
    expect(html).toContain("active, créée le 02/03/2015");
  });

  it("EI sans raison sociale : nom_complet", async () => {
    h.registre.mockResolvedValue(ent({ nomRegistre: "PRENOM NOM", denomination: "PRENOM NOM" }));
    expect(await rendre()).toContain("PRENOM NOM");
  });

  it("SIREN cessé : cessée le JJ/MM/AAAA", async () => {
    h.registre.mockResolvedValue(
      ent({ active: false, nomRegistre: "ACME SAS", dateCessationRegistre: "2022-12-31" }),
    );
    expect(await rendre()).toContain("cessée le 31/12/2022");
  });

  it("registre indisponible : message, pas d'erreur", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
    expect(await rendre()).toContain("Registre indisponible");
  });
});
