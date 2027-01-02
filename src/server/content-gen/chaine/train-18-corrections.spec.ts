/** Corrections du train 18 après la relecture indépendante du 2 janvier 2027 (défauts D1 à D7). */
import { describe, expect, it } from "vitest";
import { changementAnnonce } from "../fact-check/regles-en-vigueur";
import { collecterFaits } from "./roles/collecteur-faits";
import { CompteurCout, type AppelModele, type RequeteModele, type SourceLue } from "./roles/commun";

const LE = new Date("2027-01-02T09:00:00Z");
const TVA =
  "Si la TVA due sur l'année est inférieure à 4 000 €, déclaration et paiement sont trimestriels.";
const IMPOTS = "https://www.impots.gouv.fr/professionnel/tva";

const neutre = (n: number): SourceLue => ({
  url: `https://site${n}.fr/page`,
  titre: "x",
  texte: `Un atelier note ses heures chaque soir dans un carnet numéro ${n}. Publié en 2026.`,
});
const brut = (p: SourceLue, extrait: string, o: object = {}) => ({
  enonce: extrait,
  valeur: null,
  extrait,
  url: p.url,
  editeur: p.titre,
  datePublication: "2026-06-01",
  confiance: "haute",
  texteReference: false,
  ...o,
});

/** Une page officielle, trois pages sans règle ; la recherche de confirmation ne trouve rien. */
async function collecter(suite: string, o: object = {}, extrait = TVA) {
  const p: SourceLue = {
    url: IMPOTS,
    titre: "Impôts",
    texte: `${extrait} ${suite} Publié en juin 2026.`,
  };
  const pages = [1, 2, 3].map(neutre);
  const requetes: RequeteModele[] = [];
  const appel: AppelModele = async (r) => {
    requetes.push(r);
    const faits =
      requetes.length === 1
        ? [brut(p, extrait, o), ...pages.map((x) => brut(x, `${x.texte!.split(". ")[0]}.`))]
        : [];
    return { texte: JSON.stringify({ faits }), coutUsd: 0.05, sources: [p, ...pages] };
  };
  const r = await collecterFaits(
    { sujet: "Trésorerie", questionsFactuelles: ["q ?"], sujetSensible: false, maintenant: LE },
    appel,
    new CompteurCout(),
  );
  return {
    gardee: r.faits.some((f) => f.url === IMPOTS),
    raisons: r.ecartes.map((e) => e.raison),
    appels: requetes.length,
  };
}

describe("D1. l'annonce de la fin d'une règle ne la valide jamais", () => {
  it.each([
    ["fin annoncée", "À compter du 1er janvier 2027, le régime simplifié est supprimé."],
    ["pied de page", "© 2027 Direction générale des finances publiques."],
    ["année citée en passant", "Le calendrier fiscal 2027 sera publié prochainement."],
  ])("%s, rien d'autre : écartée, puis UNE recherche de confirmation", async (_n, suite) => {
    const r = await collecter(suite);
    expect(r.gardee).toBe(false);
    expect(r.raisons.join()).toMatch(/regle_non_(?:confirmee|en_vigueur)/);
    expect(r.appels).toBe(2);
  });

  it.each([
    "À compter du 1er janvier 2027, le régime simplifié est supprimé.",
    "Le dépôt trimestriel de la TVA est supprimé à compter du 1er janvier 2027.",
    "À compter du 1er janvier 2027, le seuil trimestriel est fixé à 1 M€.",
    "Dès janvier 2027, la déclaration de TVA devient mensuelle.",
    "Le 1er janvier 2027, la déclaration de TVA devient mensuelle.",
    "Le paiement trimestriel disparaît en 2027.",
    "Au 1er janvier 2027, la TVA trimestrielle prend fin.",
    "Le régime simplifié de TVA est supprimé au 1er janvier.",
    "Depuis le 01/01/2027, la déclaration trimestrielle est remplacée par une déclaration mensuelle.",
  ])("même si le modèle la dit en vigueur : %s", async (annonce) => {
    const r = await collecter(annonce, { enVigueur: true });
    expect(r.gardee).toBe(false);
    expect(r.raisons).toContain("regle_non_en_vigueur");
  });

  it("l'extrait qui annonce la fin ne prouve pas l'ancienne règle que l'énoncé affirme", async () => {
    const fin = "À compter du 1er janvier 2027, le régime simplifié de TVA est supprimé.";
    const r = await collecter(
      "",
      { enonce: "Le régime simplifié de TVA existe.", enVigueur: true },
      fin,
    );
    expect(r.gardee).toBe(false);
  });

  it.each([
    [
      "dite en vigueur, sans changement annoncé",
      "Ce rythme vaut au régime réel.",
      { enVigueur: true },
    ],
    ["page vérifiée cette année", "Vérifié le 1er janvier 2027.", {}],
    ["page mise à jour cette année", "Dernière mise à jour : 02/01/2027.", {}],
    [
      "changement à venir",
      "À compter du 1er septembre 2027, la déclaration de TVA devient mensuelle.",
      { enVigueur: true },
    ],
    [
      "échéance, pas un changement",
      "La déclaration annuelle de TVA se dépose avant le 1er janvier 2027.",
      { enVigueur: true },
    ],
    [
      "changement sans rapport",
      "À compter du 1er janvier 2027, les bureaux ouvrent le samedi.",
      { enVigueur: true },
    ],
  ])("gardée : %s", async (_n, suite, o) => {
    expect((await collecter(suite, o)).gardee).toBe(true);
  });

  it("la nouvelle règle, datée dans l'extrait, prouve qu'elle vaut aujourd'hui", async () => {
    const neuve = "À compter du 1er janvier 2027, la déclaration de TVA est mensuelle.";
    const r = await collecter("Le régime simplifié est supprimé à la même date.", {}, neuve);
    expect(r.gardee).toBe(true);
    expect(
      changementAnnonce(
        neuve,
        `${neuve} ${TVA} Le 1er janvier 2027, le régime simplifié de TVA est supprimé.`,
        new Date("2026-11-01"),
        LE,
      ),
    ).toBe(false);
  });
});
