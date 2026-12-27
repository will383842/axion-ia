/**
 * C44 : l'intertitre retiré d'une citation ne désigne que SA section. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { reparerDefautsDuVerificateur } from "./reparation-fond";
import type { ArticleRedige, EntreeRedaction } from "./roles/redacteur";

const e = {
  brief: { motCle: "gagner du temps", intention: "information", questions: [] },
  structure: {
    h1: "Comment gagner du temps au bureau ?",
    lecteur: { profil: "pme", metier: "services" },
    faitsACollecter: ["q"],
    planHn: [
      { type: "reponse", intitule: "Gagner du temps au bureau" },
      { type: "reponse", intitule: "Choisir une méthode de rangement" },
    ],
    gabaritCible: "guide",
    liensInternes: [],
    fourchetteMots: { min: 10, max: 3000 },
    faqPrevue: [],
    angleUnique: "a",
  },
  faits: [],
  maintenant: new Date("2026-12-26T00:00:00Z"),
} as unknown as EntreeRedaction;

const remplissage =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. "
    .repeat(6)
    .trim();
const FAUX = "La loi oblige chaque entreprise à ranger ses dossiers papier.";
const article: ArticleRedige = {
  directAnswer: remplissage,
  bodyHtml:
    `<h2>Gagner du temps au bureau</h2><p>${remplissage} ${FAUX}</p><p>${remplissage}</p>` +
    `<h2>Choisir une méthode de rangement</h2><p>${remplissage}</p>`,
  faq: [],
  h1DansSortieBrute: false,
};

describe("intertitre d'une autre section", () => {
  it("la phrase d'une section précédée de l'intertitre d'une AUTRE : introuvable", () => {
    const affirmation = `Choisir une méthode de rangement ${FAUX}`;
    const r = reparerDefautsDuVerificateur(e, article, [
      {
        section: "faq",
        probleme: `affirmation non confirmée : « ${affirmation} »`,
        attendu: "Retirer l'affirmation",
        verification: { affirmation, motif: "jugement_modele" },
      },
    ]);
    expect(r).toEqual({
      ok: false,
      raison: "affirmation introuvable dans la section faq",
      gardes: expect.any(Array),
    });
  });
});
