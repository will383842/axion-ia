import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__garde" }) }),
}));

import { CarteGarde } from "../CarteGarde";
import type { GardeEspace } from "../garde-vue";
import { TEXTES_GARDE } from "../textes-garde";

const garde: GardeEspace = {
  id: "d1",
  majAt: new Date(),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
  promesseClientAt: new Date("2026-12-16T18:00:00Z"),
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAvantAt: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  repriseAt: null,
  repriseMotif: null,
  verification: null,
  derogationAt: null,
  declarableLe: null,
};
const rendu = (g: GardeEspace, jeton: string | null = "J") =>
  renderToStaticMarkup(
    <CarteGarde
      garde={g}
      creeAt={new Date("2026-12-16T09:05:00Z")}
      maintenant={new Date("2026-12-16T13:45:00Z")}
      id="i"
      jeton={jeton}
      demandeId="d1"
      telephone="0600000000"
    />,
  );

describe("CarteGarde", () => {
  it("gardée : l'heure, « dans 3 h 15 », deux vrais boutons, le lien d'appel", () => {
    const h = rendu(garde).replaceAll("&#x27;", "'");
    expect(h).toContain("18 h 00");
    expect(h).toContain("dans 3 h 15");
    expect(h).toContain(TEXTES_GARDE.jeLAiEu);
    expect(h).toContain(TEXTES_GARDE.messageLaisse);
    expect(h.match(/<button/g)).toHaveLength(2);
    expect(h).toContain('href="tel:0600000000"');
    expect(h).toContain('aria-current="step"');
  });
  it("l'heure limite est annoncée en aria-live polite", () => {
    expect(rendu(garde)).toContain('aria-live="polite"');
  });
  it("aucune formule de pression", () => {
    expect(rendu(garde)).not.toMatch(/il vous reste|vous devez|dernière chance/i);
  });
  it("console : aucun bouton", () => {
    expect(rendu(garde, null)).not.toContain("<button");
  });
  it("reprise : date de déclaration et aucun bouton", () => {
    const h = rendu({
      ...garde,
      repriseAt: garde.gardeJusquAt,
      repriseMotif: "garde_echue",
      declarableLe: new Date("2027-02-14T12:00:00Z"),
    });
    expect(h).toContain("Reprise par Axion-IA.com");
    expect(h).toContain("14/02/2027");
    expect(h).not.toContain("<button");
  });
  it("absence : texte dédié", () => {
    const h = rendu({
      ...garde,
      repriseAt: garde.gardeJusquAt,
      repriseMotif: "indisponible",
    }).replaceAll("&#x27;", "'");
    expect(h).toContain(TEXTES_GARDE.absence);
  });
});
