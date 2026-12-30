// Prime en un clic : la ligne et le tiroir du nouvel espace disent la même chose que la carte d'accord.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { CommissionVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { texteDeLaLigne } from "../commissions/LigneCommission";
import { TiroirPourquoi } from "../commissions/TiroirPourquoi";

const c = {
  id: "c1",
  etat: "facture_a_envoyer",
  montantCents: 60_000,
  prime: true,
  accordPossible: true,
  numeroFacture: null,
  factureLe: null,
  echeanceLe: null,
  verseeLe: null,
  numeroAvoir: null,
  piecesAttendues: false,
  versementSansDate: false,
  nature: "Prime",
} as unknown as CommissionVue;

describe("accord pour la facture de prime, nouvel espace", () => {
  it("la ligne propose l'accord, pas seulement l'envoi d'une facture", () => {
    expect(texteDeLaLigne(c)).toContain("Donnez votre accord plus haut");
  });
  it("le tiroir aussi", () => {
    const html = renderToStaticMarkup(<TiroirPourquoi c={c} entreprise={null} />);
    expect(html).toContain("Donnez votre accord plus haut");
  });
  it("sans accord possible : le texte d'avant", () => {
    const { accordPossible: _a, ...sans } = c;
    expect(texteDeLaLigne(sans as CommissionVue)).not.toContain("Donnez votre accord");
  });
});
