/** Détail conservé, et clôture des alertes seulement sur preuve. Fixtures inventées. */
import { describe, expect, it } from "vitest";

import { alertesRevues, type RelevesLus } from "../couverture";
import { alertesTitresDescriptions, type Alerte } from "../detecteurs";
import { ETAT_VIDE, appliquerEtats, lireEtats, marquerAlerte } from "../etat";

const T0 = new Date("2026-12-16T10:00:00Z");
const jours = (n: number): Date => new Date(T0.getTime() + n * 86_400_000);
const alerte: Alerte = { cle: "a", titre: "Titre", quoi: "/fr/exemple : motif.", action: "Agir." };
const VIDE: RelevesLus = {
  pages: null,
  sitemaps: null,
  vuEnAttenteLe: {},
  inspections: null,
  courante: null,
  precedente: null,
  statsExploration: null,
  sortiesPlan: null,
  sondeurRobots: null,
  refusRobotsIa: null,
  deriveCloudflare: null,
  runs: null,
  depense: null,
  motifs: null,
  titres: null,
  hote: null,
  rendu: null,
  apercus: null,
};

describe("détail d'une alerte", () => {
  it("le quoi et l'action sont conservés et relus", () => {
    const { etats } = appliquerEtats(ETAT_VIDE, [alerte], T0);
    expect(lireEtats(JSON.parse(JSON.stringify(etats))).alertes["a"]).toMatchObject({
      quoi: "/fr/exemple : motif.",
      action: "Agir.",
    });
  });

  it("titres en double : des pages sont citées, sans renvoyer à une liste absente", () => {
    const [a] = alertesTitresDescriptions(
      {
        calculeLe: T0.toISOString(),
        familles: [
          {
            famille: "contenu",
            defauts: { titre_en_double: { nombre: 2, exemples: ["/fr/a", "/fr/b"] } },
          },
        ],
        gabarits: [],
      },
      T0,
    );
    expect(a!.quoi).toContain("Par exemple : /fr/a, /fr/b.");
    expect(a!.action).not.toContain("Exploration");
  });
});

describe("clôture automatique", () => {
  const ouvert = appliquerEtats(ETAT_VIDE, [alerte], T0).etats;

  it("sans preuve de relecture, rien ne se clôt", () => {
    expect(appliquerEtats(ouvert, [], jours(1)).etats.alertes["a"]!.closeeLe).toBeUndefined();
  });

  it("relue avec succès et absente : close ; si elle revient, la même ligne rouvre", () => {
    const clos = appliquerEtats(ouvert, [], jours(1), () => true).etats;
    expect(clos.alertes["a"]!.closeeLe).toBe(jours(1).toISOString());
    expect(lireEtats(JSON.parse(JSON.stringify(clos))).alertes["a"]!.closeeLe).toBeDefined();
    const retour = appliquerEtats(clos, [alerte], jours(2), () => true);
    expect(retour.etats.alertes["a"]!.closeeLe).toBeUndefined();
    expect(retour.etats.alertes["a"]!.renvois).toBe(2);
    expect(retour.aEnvoyer).toHaveLength(1);
  });

  it("les décisions prises à la main ne sont pas touchées", () => {
    for (const d of ["vue", "reglee", "fausse"] as const) {
      const e = marquerAlerte(ouvert, "a", d, T0).etats;
      const apres = appliquerEtats(e, [], jours(1), () => true).etats.alertes["a"]!;
      expect([apres.etat, apres.closeeLe]).toEqual([d, undefined]);
    }
  });

  it("relevé absent : aucune clé n'est revue", () => {
    const revue = alertesRevues(VIDE, T0);
    for (const c of ["page-en-panne:/fr", "sitemap:x:erreurs", "chute-clics", "plafond-jour"]) {
      expect(revue(c)).toBe(false);
    }
  });

  it("relevé partiel ou périmé : pas de preuve ; complet et frais : preuve", () => {
    const sitemap = {
      chemin: "s",
      erreurs: null,
      avertissements: 0,
      enAttente: false,
      derniereLecture: null,
    };
    expect(alertesRevues({ ...VIDE, sitemaps: [sitemap] }, T0)("sitemap:s:erreurs")).toBe(false);
    expect(
      alertesRevues({ ...VIDE, sitemaps: [{ ...sitemap, erreurs: 0 }] }, T0)("sitemap:s:erreurs"),
    ).toBe(true);
    const apercus = (calculeLe: string, mesuree: boolean) => ({
      calculeLe,
      releves: [{ gabarit: "g", chemin: "/fr/g", mesuree, motifs: [] }],
    });
    const cle = "apercus:g:titre_sans_marque";
    const vieux = jours(-30).toISOString();
    expect(alertesRevues({ ...VIDE, apercus: apercus(vieux, true) }, T0)(cle)).toBe(false);
    const frais = T0.toISOString();
    expect(alertesRevues({ ...VIDE, apercus: apercus(frais, false) }, T0)(cle)).toBe(false);
    expect(alertesRevues({ ...VIDE, apercus: apercus(frais, true) }, T0)(cle)).toBe(true);
  });
});
