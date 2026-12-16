import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-ia-generative", () => ({
  deposerIaGenerative: async () => {},
}));

import { construireLectureIa } from "@/server/seo-pilotage/lecture-unique/ia-generative";
import { lireExportIa } from "@/server/seo-pilotage/ia-generative/lecture-csv";
import { IaGenerativeBloc } from "../_v2/IaGenerative";

const MAINTENANT = new Date("2026-12-08T10:00:00.000Z");
function lecture(source: "google" | "bing") {
  const csv =
    source === "google"
      ? "Date,Page,Clics,Impressions\n2026-11-01,/fr/tarifs,3,40\n2026-11-02,/fr/tarifs,2,25"
      : "Date,Page,Citations\n2026-11-01,/fr/tarifs,4\n2026-11-02,/fr/tarifs,2";
  const r = lireExportIa(source, csv);
  if (!r.ok) throw new Error("fixture");
  return construireLectureIa(
    {
      source,
      importeLe: "2026-12-01T00:00:00.000Z",
      empreinte: "x",
      nbLignes: r.nbLignes,
      nbRefusees: r.nbRefusees,
      debut: r.debut,
      fin: r.fin,
      total: r.total,
      parJour: r.parJour,
      pages: r.pages,
    },
    source,
    MAINTENANT,
  );
}

describe("IaGenerativeBloc (rendu)", () => {
  it("Google déposé : total, courbe SVG serveur, page, date de dépôt, formulaire", () => {
    const h = renderToStaticMarkup(
      <IaGenerativeBloc source="google" donnees={lecture("google")} peutDeposer />,
    );
    expect(h).toContain("<svg");
    expect(h).toContain("/fr/tarifs");
    expect(h).toContain("Déposé le 01/12/2026");
    expect(h).toContain("En règle");
    expect(h).toContain('type="file"');
  });
  it("Bing déposé : citations, pas de colonne Clics", () => {
    const h = renderToStaticMarkup(
      <IaGenerativeBloc source="bing" donnees={lecture("bing")} peutDeposer={false} />,
    );
    expect(h).toContain("citations");
    expect(h).not.toContain("Clics");
    expect(h).not.toContain('type="file"');
    expect(h).toContain("réservé aux administrateurs");
    expect(h).not.toContain("<script");
  });
  it("rien déposé : « Pas encore de dépôt », jamais un zéro ; illisible : « Indisponible »", () => {
    const vide = renderToStaticMarkup(
      <IaGenerativeBloc source="google" donnees={{ etat: "vide" }} peutDeposer />,
    );
    expect(vide).toContain("Pas encore de dépôt");
    expect(vide).not.toContain("<svg");
    const ko = renderToStaticMarkup(<IaGenerativeBloc source="bing" donnees={null} peutDeposer />);
    expect(ko).toContain("Ce n&#x27;est pas un zéro");
  });
  it("dépôt vieux de plus de 62 jours : périmé", () => {
    const l = construireLectureIa(
      {
        ...(lecture("google") as { import: object }).import,
        importeLe: "2026-09-01T00:00:00.000Z",
      },
      "google",
      MAINTENANT,
    );
    const h = renderToStaticMarkup(<IaGenerativeBloc source="google" donnees={l} peutDeposer />);
    expect(h).toContain("périmé");
  });
  it("mots bannis de l'interface absents", () => {
    const h = renderToStaticMarkup(
      <IaGenerativeBloc source="google" donnees={lecture("google")} peutDeposer />,
    );
    for (const mot of ["GSC", "HCU", "Analytics"]) expect(h).not.toContain(mot);
  });
});
