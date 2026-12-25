import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProspectsEcran } from "@/server/seo-pilotage/ecran/prospects";
import { Prospects } from "../_v2/Prospects";

const vide: ProspectsEcran = {
  valeur: { statut: "eteint" },
  arrivees: { statut: "indisponible" },
  rendezVous: { statut: "eteint" },
  contacts: { statut: "ok", total: 0, parType: { statut: "ok", lignes: [] } },
};

const rempli: ProspectsEcran = {
  valeur: {
    statut: "ok",
    arreteLe: "2026-12-06T23:00:00.000Z",
    depuisLe: "2026-11-01T10:00:00.000Z",
    lignes: [{ page: "/fr/journee-ia", tenus: 9, devis: "masque", signees: "indisponible" }],
  },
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

  it("jamais de relevé : le dit, sans parler de panne ni de zéro", () => {
    const h = renderToStaticMarkup(
      <Prospects donnees={{ ...vide, arrivees: { statut: "pas_de_releve" } }} />,
    );
    expect(h).toContain("Pas encore de relevé");
    expect(h).not.toContain("pas pu être lue");
  });

  it("vraie panne : reste dite, jamais « pas encore de relevé »", () => {
    const h = renderToStaticMarkup(<Prospects donnees={vide} />);
    expect(h).toContain("pas pu être lue");
    expect(h).not.toContain("Pas encore de relevé");
  });

  it("lecture impossible (null) : indisponible", () => {
    expect(renderToStaticMarkup(<Prospects donnees={null} />)).toContain("indisponible");
  });
});

describe("P-mesure-9 : valeur par page d'arrivée", () => {
  it("éteint : le dit, sans chiffre ni zéro", () => {
    const h = renderToStaticMarkup(<Prospects donnees={vide} />);
    expect(h).toContain("Valeur par page pas encore allumée");
  });

  it("allumé : cases masquées et indisponibles en clair, aucun montant", () => {
    const h = renderToStaticMarkup(<Prospects donnees={rempli} />);
    expect(h).toContain("/fr/journee-ia");
    expect(h).toContain("Journées IA signées");
    expect(h).toContain("masqué");
    expect(h).toContain("indisponible");
    expect(h).not.toContain("€");
  });

  it("suivi éteint : le dit ; relevé récent : la date du début", () => {
    const eteint = renderToStaticMarkup(
      <Prospects donnees={{ ...vide, valeur: { statut: "suivi_eteint" } }} />,
    );
    expect(eteint).toContain("Suivi des arrivées éteint");
    expect(eteint).not.toContain("Aucune page à montrer");
    const h = renderToStaticMarkup(<Prospects donnees={rempli} />);
    expect(h).toContain("Relevé depuis le 1 novembre 2026");
    expect(h).toContain("personne ou entreprise");
  });

  it("illisible : indisponible ; aucune page : le dit", () => {
    const panne = renderToStaticMarkup(
      <Prospects donnees={{ ...vide, valeur: { statut: "indisponible" } }} />,
    );
    expect(panne).toContain("La valeur par page");
    const aucune = renderToStaticMarkup(
      <Prospects
        donnees={{
          ...vide,
          valeur: {
            statut: "ok",
            arreteLe: "2026-12-06T23:00:00.000Z",
            depuisLe: null,
            lignes: [],
          },
        }}
      />,
    );
    expect(aucune).toContain("Aucune page à montrer");
  });

  it("relevé trop récent : le dit, sans affirmer « aucune page »", () => {
    const h = renderToStaticMarkup(
      <Prospects donnees={{ ...vide, valeur: { statut: "releve_trop_recent" } }} />,
    );
    expect(h).toContain("Relevé trop récent");
    expect(h).not.toContain("Aucune page à montrer");
  });
});

describe("onglet Prospects : dates illisibles", () => {
  // Les deux dates sont relues telles quelles dans les comptes figés de la semaine (JSON en base).
  it.each(["", "pas une date"])("« %s » : « jour inconnu » ou rien, sans erreur", (d) => {
    if (rempli.rendezVous.statut !== "ok" || rempli.valeur.statut !== "ok") throw new Error("jeu");
    const h = renderToStaticMarkup(
      <Prospects
        donnees={{
          ...rempli,
          rendezVous: { ...rempli.rendezVous, arreteLe: d },
          valeur: { ...rempli.valeur, depuisLe: d },
        }}
      />,
    );
    expect(h.match(/jour inconnu/g)?.length ?? 0).toBe(d === "" ? 0 : 2);
    expect(h).toContain("/fr/journee-ia");
  });
});
