/**
 * @vitest-environment node
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/demandes", () => ({
  noterRappelForm: vi.fn(),
  reprendreLaMainForm: vi.fn(),
}));

import { FileRappel } from "@/components/admin/collaborateurs/FileRappel";
import { construireCarte } from "@/server/equipe/demandes/file-rappel";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const ligne = {
  informe: "avec_coordonnees",
  creeAt: paris("2026-12-08T09:30"),
  transmiseAt: paris("2026-12-08T09:31"),
  fenetreRappelFinAt: paris("2026-12-08T13:31"),
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
} as const;

function html(maintenant: string) {
  const c = construireCarte(
    {
      id: "d1",
      entreprise: "Atelier Test",
      prenom: "Marie",
      lieu: "Lyon",
      recueAt: paris("2026-12-08T09:30"),
      rappelSouhaite: true,
      telephone: "01 02 03 04 05",
      emailNonRemis: false,
      ligne: { ...ligne },
    },
    paris(maintenant),
  );
  return renderToStaticMarkup(
    <FileRappel
      base="/fr/admin/collaborateurs"
      file={{ cartes: [c], tuiles: { maintenant: 0, nonRecontactes: 0, fenetres: 1 } }}
    />,
  );
}

describe("file de rappel : rendu [DEM-1i]", () => {
  it("tuiles, étiquette, gestes de la fenêtre, pictogramme et téléphone cliquable", () => {
    const h = html("2026-12-08T11:00");
    expect(h).toContain("À rappeler maintenant");
    expect(h).toContain("Clients non recontactés");
    expect(h).toContain("Fenêtres en cours");
    expect(h).toContain("À rappeler par Marie · encore 2 h 31");
    expect(h).toContain("Reprendre la main");
    expect(h).toContain("Rappelé · joint");
    expect(h).toContain("Rappelé · pas joint");
    expect(h).toContain('href="tel:0102030405"');
    expect(h).toContain("<svg");
    expect(h).toContain("Rappel souhaité par Marie : oui");
  });
  it("Axion-IA.com doit rappeler : pas de « Reprendre la main »", () => {
    const h = html("2026-12-08T14:00");
    expect(h).toContain("Axion-IA.com doit rappeler MAINTENANT");
    expect(h).not.toContain("Reprendre la main");
  });
});
