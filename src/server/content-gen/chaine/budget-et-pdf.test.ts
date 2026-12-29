/**
 * Essai payant du 29/12/2026 : lecture de gros PDF, collecte à 1,46 $ en un appel, réponse payée jetée.
 * Aucun réseau : réponses et coûts FICTIFS.
 */
import { describe, expect, it, vi } from "vitest";
import { estAdressePdf, estHoteBloque } from "./roles/adresses-pdf";
import { SYSTEM_COLLECTEUR, collecterFaits } from "./roles/collecteur-faits";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { consignesRelance } from "./roles/relance-collecte";
import { SYSTEM_STRATEG } from "./roles/strateg-brief";

describe("adresses PDF", () => {
  it.each([
    "https://a.example/plan.pdf",
    "https://a.example/plan.PDF?v=2",
    "https://a.example/plan.pdf#page=3",
  ])("PDF : %s", (url) => expect(estAdressePdf(url)).toBe(true));
  it.each(["https://a.example/plan", "https://a.example/plan.pdf.html", "https://pdf.example/a"])(
    "pas un PDF : %s",
    (url) => expect(estAdressePdf(url)).toBe(false),
  );
  it("hôte bloqué : lui et ses sous-domaines seulement", () => {
    expect(estHoteBloque("https://www.anc.gouv.fr/a")).toBe(true);
    expect(estHoteBloque("https://anc.gouv.fr/a")).toBe(true);
    expect(estHoteBloque("https://faux-anc.gouv.fr/a")).toBe(false);
  });
  it("le collecteur et le stratège sont priés de ne pas ouvrir de PDF", () => {
    for (const s of [SYSTEM_COLLECTEUR, SYSTEM_STRATEG]) expect(s).toContain("N'ouvre PAS de PDF");
  });
  it("la relance ne propose jamais d'ouvrir un PDF ni un site bloqué", () => {
    const pdf = "https://a.example/plan.pdf";
    const bloque = "https://www.anc.gouv.fr/recueil";
    const page = "https://b.example/page";
    const blocs = consignesRelance({
      pages: [pdf, bloque, page].map((url) => ({ url, texte: undefined })),
      ecartes: [pdf, bloque].map((url) => ({ enonce: "e", raison: "page_non_ouverte", url })),
      ratees: [],
      hotesRetenus: new Set(),
      hotesExiges: 2,
      hoteDe: (u) => new URL(u).hostname,
    }).join("\n");
    expect(blocs).toContain(page);
    expect(blocs).not.toContain(pdf);
    expect(blocs).not.toContain(bloque);
  });
});

describe("collecteur : appel déjà payé au-dessus du plafond du rôle", () => {
  const phrase = "Le délai maximal de paiement est de 60 jours.";
  const hotes = ["a", "b", "c"].map((h) => `https://${h}.example/page`);
  const faits = (urls: string[]) =>
    JSON.stringify({
      faits: urls.map((url) => ({
        enonce: phrase,
        valeur: "60 jours",
        extrait: phrase,
        url,
        editeur: "Éditeur fictif",
        datePublication: "2026-03-01",
        confiance: "haute",
        texteReference: false,
      })),
    });
  const collecter = async (urls: string[]) => {
    const appel = vi.fn<AppelModele>(async () => ({
      texte: faits(urls),
      coutUsd: 1.46,
      sources: urls.map((url) => ({ url, titre: "", texte: `Publié en 2026. ${phrase}` })),
    }));
    const compteur = new CompteurCout();
    const resultat = await collecterFaits(
      {
        sujet: "s",
        questionsFactuelles: ["q"],
        sujetSensible: false,
        maintenant: new Date("2026-12-29T10:00:00Z"),
      },
      appel,
      compteur,
    );
    return { appel, compteur, resultat };
  };

  it("réponse valable : le dossier est utilisé", async () => {
    const { resultat, compteur, appel } = await collecter(hotes);
    expect(resultat.verdict).toBe("dossier_complet");
    expect(resultat.faits).toHaveLength(3);
    expect(compteur.totalUsd).toBeCloseTo(1.46);
    expect(compteur.avertissements).toHaveLength(1);
    expect(appel).toHaveBeenCalledTimes(1);
  });
  it("dossier insuffisant : la relance, facultative, est sautée", async () => {
    const { resultat, appel } = await collecter(hotes.slice(0, 1));
    expect(resultat.faits).toHaveLength(1);
    expect(appel).toHaveBeenCalledTimes(1);
  });
});
