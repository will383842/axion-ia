import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { VirementAVenirVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { ChiffreProchainVersement } from "../ChiffreProchainVersement";
import { SousOngletsCommissions } from "../SousOngletsCommissions";

const contexte = { mode: "apporteur", base: "/x", id: "d1", jeton: "j1" } as never;

describe("Mes commissions : petites corrections", () => {
  it("les sous-onglets passent à la ligne à toute largeur (tablette couchée)", () => {
    const html = renderToStaticMarkup(<SousOngletsCommissions contexte={contexte} />);
    expect(html).toContain("flex-wrap");
    expect(html).not.toContain("md:flex-nowrap");
  });

  it("virement d'une prime : la date inscrite sur la facture est écrite", () => {
    const v: VirementAVenirVue = {
      numero: "AXI-APP-2027-0001",
      factureLe: new Date("2027-05-06T10:00:00Z"),
      echeanceLe: new Date("2027-05-07T12:00:00Z"),
      montants: null,
      regime: null,
      prime: true,
    };
    const html = renderToStaticMarkup(
      <ChiffreProchainVersement v={v} contexte={contexte} principal />,
    );
    expect(html).toContain("Échéance indiquée sur la facture : 7 mai 2027");
  });
});
