// Espace actuel : un nom d'entreprise très long et sans espace revient à la ligne. Données INVENTÉES.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { VueMesCommissions } from "./VueMesCommissions";

const NOM = "ENTREPRISEINVENTEE".repeat(14);
const vue: EspaceCommissionsVue = {
  entreprises: [
    {
      cle: "e1",
      denomination: NOM,
      presenteeLe: new Date("2027-01-04T10:00:00Z"),
      valideeLe: null,
      etat: "reservee",
      jusquAu: null,
      joursRestants: null,
      rendezVousPris: false,
      droitGarde: false,
      commissions: [],
    } as unknown as EspaceCommissionsVue["entreprises"][number],
  ],
  horsEntreprise: [],
  virements: [],
  pieces: [],
  tronque: false,
};

describe("Mes commissions : nom d'entreprise très long", () => {
  it("le titre coupe le mot et la carte peut rétrécir", () => {
    const html = renderToStaticMarkup(
      <VueMesCommissions
        dossier={{ id: "a1", prenom: "Camille" }}
        contexte={{ mode: "apporteur", id: "a1", jeton: "j", base: "/x" }}
        vue={vue}
        releves={[]}
        sousContrat
      />,
    );
    expect(html).toMatch(new RegExp(`<h3 class="[^"]*\\[overflow-wrap:anywhere\\][^"]*">${NOM}`));
    expect(html).toMatch(/<li class="[^"]*\bmin-w-0\b/);
  });
});
