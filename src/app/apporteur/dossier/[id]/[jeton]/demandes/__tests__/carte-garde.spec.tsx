import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__garde" }) }),
  formulaireRappelGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__rappel" }) }),
}));

import { CarteGarde } from "../CarteGarde";
import { CaseRappelGarde } from "../CaseRappelGarde";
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
  repriseAt: null,
  repriseMotif: null,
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
  ).replaceAll("&#x27;", "'");

describe("CarteGarde", () => {
  it("offre en cours : l'heure, un seul bouton plein, la phrase rassurante, le lien d'appel", () => {
    const h = rendu(garde);
    expect(h).toContain("Offre ouverte jusqu'à 18 h 00");
    expect(h).toContain(TEXTES_GARDE.jePrends);
    expect(h.match(/<button/g)).toHaveLength(1);
    expect(h).toContain("min-h-[56px]");
    expect(h).toContain(
      "Si vous ne la prenez pas, Axion-IA.com s'en occupe. Rien d'autre ne change pour vous.",
    );
    expect(h).not.toContain("Et si je ne clique pas");
    expect(h).toContain('href="tel:0600000000"');
    expect(h).toContain('aria-live="polite"');
  });
  it("aucun mot de pression ni de sanction", () => {
    expect(rendu(garde)).not.toMatch(
      /il vous reste|vous devez|dernière chance|obligatoire|sanction|pénalité|blocage/i,
    );
  });
  it("console : aucun bouton", () => {
    expect(rendu(garde, null)).not.toContain("<button");
  });
  it("acceptée : réservée jusqu'à la date, aucun bouton", () => {
    const h = rendu({
      ...garde,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "acceptee",
    });
    expect(h).toContain("réservée jusqu'au 14/02/2027");
    expect(h).not.toContain("<button");
  });
  it("offre caduque : état neutre, ni date « déclarable », ni « à appeler par nous », ni blocage", () => {
    const h = rendu({ ...garde, repriseAt: garde.gardeJusquAt, repriseMotif: "garde_echue" });
    expect(h).toContain("Axion-IA.com s'est occupé de cette demande.");
    expect(h).not.toContain("<button");
    expect(h).not.toMatch(/déclarable|appeler par nous|blocage|pas de commission/i);
  });
});

describe("CaseRappelGarde", () => {
  const html = (coche?: boolean) =>
    renderToStaticMarkup(
      <CaseRappelGarde id="i" jeton="J" {...(coche === undefined ? {} : { coche })} />,
    ).replaceAll("&#x27;", "'");
  it("non cochée par défaut", () => {
    const h = html();
    expect(h).toContain("Recevoir un rappel une heure avant la fin d'une offre");
    expect(h).toContain('type="checkbox"');
    expect(h).not.toContain("checked");
  });
  it("cochée quand le choix est enregistré", () => {
    expect(html(true)).toContain("checked");
  });
});
