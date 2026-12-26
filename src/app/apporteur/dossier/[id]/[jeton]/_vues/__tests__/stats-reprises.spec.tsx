// Les écrans qui disent « Versé » après une reprise : net, détail, mois négatif en toutes lettres.
// Montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { assemblerStats, type CommissionStat } from "@/features/apporteurs-reseau/stats-espace";

import { BarresMois } from "../../BarresMois";
import { VueActiviteV10 } from "../../_v10/VueActiviteV10";
import type { ContexteEspace } from "../contexte";
import { VueStats } from "../VueStats";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-15T12:00:00Z");

const ligne = (o: Partial<CommissionStat>): CommissionStat => ({
  presentationId: null,
  presentationApporteurId: null,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  verseeAt: new Date("2026-10-05T10:00:00Z"),
  releveMois: "2026-10",
  ...o,
});

const vue = assemblerStats(
  MOI,
  NOW,
  6,
  [],
  [],
  [
    ligne({}),
    ligne({
      activite: "reprise",
      statut: "reprise",
      montantCents: -3_000,
      verseeAt: new Date("2026-11-05T10:00:00Z"),
      releveMois: "2026-11",
    }),
  ],
  false,
);

describe("barres par mois après une reprise", () => {
  const html = renderToStaticMarkup(
    <BarresMois mois={vue.mois} valeur="verseCents" max={vue.maxVerseCents} couleur="c" />,
  );

  it("le mois négatif est écrit, visible, avec une barre de hauteur positive", () => {
    expect(html).toContain("moins 30,00 €");
    expect(html).toContain('aria-hidden="true">moins 30,00 €');
    expect(html).toContain("height:30%");
    expect(html).not.toContain("height:-");
  });
});

const DOSSIER = { id: MOI, prenom: "Camille" };
const CONTEXTE: ContexteEspace = {
  mode: "apporteur",
  id: MOI,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${MOI}/jeton-valide`,
};
const lisible = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("les deux pages d'activité après une reprise", () => {
  it.each([
    [
      "actuelle",
      <VueStats key="a" dossier={DOSSIER} contexte={CONTEXTE} vue={vue} periode={6} />,
      "100,00 € avant déductions, moins 30,00 € déduits",
    ],
    [
      "nouvelle",
      <VueActiviteV10
        key="n"
        dossier={DOSSIER}
        contexte={CONTEXTE}
        vue={vue}
        vueAvant={null}
        periode="6"
        avant={false}
        arriveeLe={null}
      />,
      "100 € HT avant déductions, moins 30 € HT déduits",
    ],
  ])("page %s : net, détail et mois négatif en toutes lettres", (_nom, element, detail) => {
    const html = lisible(renderToStaticMarkup(element));
    expect(html).toContain(detail);
    expect(html).toContain("70");
    expect(html).toContain("moins 30");
    expect(html).not.toMatch(/\breprises?\b/i);
  });
});
