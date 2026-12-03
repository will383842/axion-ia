import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { BlocRendezVousCalendly } from "../BlocRendezVousCalendly";

const rdv = {
  id: "r1",
  debut: new Date("2026-12-01T13:30:00Z"),
  statut: "passe" as const,
  typeNom: "Échange apporteur d'affaires",
};
const rendu = (lecture: Parameters<typeof BlocRendezVousCalendly>[0]["lecture"]) =>
  renderToStaticMarkup(
    <BlocRendezVousCalendly lecture={lecture} hrefBase="/fr/x/contacts/appels" />,
  );

describe("BlocRendezVousCalendly", () => {
  it("rattaché", () => {
    const h = rendu({ etat: "rattaches", rendezVous: [rdv] });
    expect(h).toContain("Rattaché ✔");
    expect(h).toContain("Passé");
    expect(h).toContain("14:30");
    expect(h).toContain('href="/fr/x/contacts/appels/r1"');
  });
  it("aucun", () => {
    expect(rendu({ etat: "aucun", nonRattaches: [] })).toContain("Aucun rendez-vous rattaché");
  });
  it("trouvé non rattaché, en orange", () => {
    const h = rendu({ etat: "aucun", nonRattaches: [rdv] });
    expect(h).toContain("Rendez-vous trouvé mais non rattaché");
    expect(h).toContain("--color-admin-warning-soft");
    expect(h).toContain('href="/fr/x/contacts/appels/r1"');
  });
  it("sans dossier", () => {
    expect(rendu({ etat: "sans_dossier" })).toContain(
      "Fiche sans dossier : rattachement impossible",
    );
  });
  it("panne de lecture", () => {
    expect(rendu({ etat: "lecture_impossible" })).toContain("Lecture impossible");
  });
});
