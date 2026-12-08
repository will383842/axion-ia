import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProspectsEcran } from "@/server/seo-pilotage/ecran/prospects";
import { Prospects } from "../_v2/Prospects";

const vide: ProspectsEcran = {
  arrivees: { statut: "indisponible" },
  rendezVous: { statut: "eteint" },
  contacts: { statut: "ok", total: 0, parType: { statut: "ok", lignes: [] } },
};

const rempli: ProspectsEcran = {
  arrivees: {
    statut: "ok",
    calculeLe: "2026-12-08T03:00:00Z",
    ancien: false,
    tronque: false,
    totalVisites: 120,
    canaux: [
      { libelle: "Google", visites: 100 },
      { libelle: "Bing", visites: "moins_de_3" },
    ],
    top: [
      {
        page: "/fr/blog",
        total: 100,
        google: 100,
        bing: "moins_de_3",
        ia: 0,
        direct: 0,
        autres: 0,
        versAppel: null,
      },
    ],
    sansPassage: [{ page: "/fr/blog", visites: 100 }],
  },
  rendezVous: {
    statut: "ok",
    total: 9,
    parCanal: { statut: "ok", lignes: [{ libelle: "Google", nombre: 9, estPage: false }] },
    parPage: { statut: "ok", lignes: [{ libelle: "/fr/blog", nombre: 9, estPage: true }] },
  },
  contacts: { statut: "ok", total: 13, parType: { statut: "trop_peu" } },
};

describe("onglet Prospects", () => {
  it("état vide : « suivi pas encore allumé », indisponible sans zéro, jamais d'erreur", () => {
    const h = renderToStaticMarkup(<Prospects donnees={vide} />);
    expect(h).toContain("Suivi pas encore allumé");
    expect(h).toContain("indisponible");
    expect(h).toContain("Aucune demande");
  });

  it("état rempli : pages, « moins de 3 », indisponible pour un passage illisible", () => {
    const h = renderToStaticMarkup(<Prospects donnees={rempli} />);
    expect(h).toContain("/fr/blog");
    expect(h).toContain("moins de 3");
    expect(h).toContain("indisponible");
    expect(h).toContain("Rendez-vous reliés (28 jours)");
    expect(h).toContain("Trop peu de demandes pour détailler");
    expect(h).not.toMatch(/indépendant/i);
  });

  it("lecture impossible (null) : indisponible", () => {
    expect(renderToStaticMarkup(<Prospects donnees={null} />)).toContain("indisponible");
  });
});
