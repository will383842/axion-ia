import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VueInventaire } from "@/server/seo-pilotage/lecture-unique/inventaire";
import { FAMILLE_DEFAUT, REGLES } from "@/server/seo-pilotage/inventaire/familles";
import { Exploration, FAMILLES } from "../_v2/Exploration";

const VUE: VueInventaire = {
  total: 12100,
  suivies: 4522,
  parFamille: [
    { famille: "en", total: 5000, parEtatAttendu: { redirection: 5000 }, ecarts: 12, attente: 34 },
    {
      famille: "faq_track_b",
      total: 3000,
      parEtatAttendu: { noindex_voulu: 3000 },
      ecarts: 0,
      attente: 0,
    },
    {
      famille: "mystere",
      total: 40,
      parEtatAttendu: { a_classer: 40 },
      ecarts: null,
      attente: null,
    },
  ],
  horsListeInspectees: null,
  aClasser: 40,
  controlees: 100,
  ecartsIndexables: 3,
  attenteIndexables: 77,
  majLe: "2026-12-08",
};
const rendre = (inventaire: VueInventaire | null | undefined) =>
  renderToStaticMarkup(<Exploration inventaire={inventaire} adminPrefix="admin" />);

describe("Exploration (rendu)", () => {
  it("phrase-titre « Google connaît N adresses, le robot en suit M », date de mise à jour", () => {
    const h = rendre(VUE);
    expect(h.replace(/&nbsp;| | /g, " ")).toContain(
      "Google connaît 12 100 adresses d&#x27;Axion-IA.com, le robot en suit 4 522.",
    );
    expect(h).toContain("Mis à jour le 08/12/2026");
  });

  it("tableau par famille : total, voulues, écarts ; famille inconnue gardée telle quelle", () => {
    const h = rendre(VUE);
    expect(h).toContain("Pages en anglais (redirigées)");
    expect(h).toContain("mystere");
    expect(h).toContain(">12<");
  });

  it("« en attente de Google » et « écart » sont deux chiffres, chacun expliqué", () => {
    const h = rendre(VUE).replace(/&#x27;/g, "'");
    expect(h).toContain("Pages à indexer, en attente de Google");
    expect(h).toContain(">77<");
    expect(h).toContain("En attente de Google</th>");
    expect(h).toContain(">34<");
    expect(h).toMatch(/pas encore choisi la page/);
    expect(h).toMatch(/Google\s+contredit le site/);
  });

  it.each([...new Set([...REGLES.map((r) => r.famille), FAMILLE_DEFAUT.famille])])(
    "la famille « %s » a un libellé clair, sans nom interne",
    (famille) => {
      expect(FAMILLES[famille], `libellé manquant pour ${famille}`).toBeTruthy();
      expect(FAMILLES[famille]).not.toMatch(/_/);
    },
  );

  it("donnée absente : « indisponible », jamais 0 (hors liste jamais contrôlée, famille jamais inspectée)", () => {
    const h = rendre(VUE);
    expect(h).toContain("indisponible");
    expect(h).toContain("Hors de nos pages, déjà contrôlées");
  });

  it("« à classer » renvoie vers l'explorateur du site", () => {
    expect(rendre(VUE)).toContain('href="/fr/admin/site-explorer"');
  });

  it("inventaire illisible, vide ou non chargé : état vide « indisponible », aucun chiffre", () => {
    for (const v of [null, undefined]) {
      const h = rendre(v);
      expect(h).toContain("Inventaire indisponible");
      expect(h).not.toMatch(/Google connaît/);
    }
  });

  it("aucun JavaScript client : pas de « use client »", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/Exploration.tsx",
      "utf8",
    );
    expect(src).not.toMatch(/["']use client["']/);
  });

  it("liste « Sorties du plan » : adresse, date, cause présumée ; vide ou illisible dit la vérité", () => {
    const base = {
      total: 1,
      dernierJour: "2026-12-11",
      sortiesDuJour: 1,
      ignorees: 0,
      tronquee: false,
    };
    const h = renderToStaticMarkup(
      <Exploration
        inventaire={VUE}
        adminPrefix="admin"
        sorties={{
          ...base,
          lignes: [
            {
              adresse: "https://axion-ia.com/fr/x",
              sortieLe: "2026-12-11",
              vuLe: null,
              cause: "noindex",
            },
          ],
        }}
      />,
    );
    expect(h).toContain("Sorties du plan");
    expect(h).toContain("https://axion-ia.com/fr/x");
    expect(h).toContain("11/12/2026");
    expect(h).toContain("Page passée en noindex");
    expect(h).toContain("Dernier relevé sain : 11/12/2026");
    const vide = renderToStaticMarkup(
      <Exploration
        inventaire={VUE}
        adminPrefix="admin"
        sorties={{ ...base, total: 0, sortiesDuJour: 0, lignes: [] }}
      />,
    );
    expect(vide).toContain("Dernier relevé sain : 11/12/2026");
    const plein = renderToStaticMarkup(
      <Exploration
        inventaire={VUE}
        adminPrefix="admin"
        sorties={{ ...base, ignorees: 7, lignes: [] }}
      />,
    );
    expect(plein).toContain("registre est plein");
    const nul = renderToStaticMarkup(
      <Exploration inventaire={VUE} adminPrefix="admin" sorties={null} />,
    );
    expect(nul).toContain("Ce n&#x27;est pas un zéro");
    const rien = renderToStaticMarkup(<Exploration inventaire={VUE} adminPrefix="admin" />);
    expect(rien).not.toContain("Sorties du plan");
  });
});

describe("Écart plan ↔ base (P-sitemap-6)", () => {
  const rendre = (ecartPlan?: unknown) =>
    renderToStaticMarkup(
      <Exploration
        inventaire={{ ...VUE, ...(ecartPlan ? { ecartPlan } : {}) } as never}
        adminPrefix="admin"
      />,
    );

  it("montre les deux compteurs et les adresses", () => {
    const h = rendre({
      jour: "2026-12-23",
      horsPlan: { total: 2, chemins: ["/fr/oubliee"] },
      retireesAuPlan: { total: 0, chemins: [] },
    });
    expect(h).toContain("Hors plan : 2");
    expect(h).toContain("Retirées encore au plan : 0");
    expect(h).toContain("/fr/oubliee");
  });

  it("jamais relevé (ou éteint) : aucun compteur, pas de zéro", () => {
    expect(rendre()).not.toContain("Hors plan");
  });
});
