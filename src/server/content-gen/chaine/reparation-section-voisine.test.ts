/** C44 : le vérificateur se trompe parfois d'un rang sur le numéro de section. */
import { describe, expect, it } from "vitest";
import { reparerDefautsDuVerificateur } from "./reparation-fond";
import type { Correction } from "./roles/commun";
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
const article = (s0 = "", s1 = ""): ArticleRedige => ({
  directAnswer: remplissage,
  bodyHtml:
    `<h2>Gagner du temps au bureau</h2><p>${remplissage} ${s0}</p><p>${remplissage}</p>` +
    `<h2>Choisir une méthode de rangement</h2><p>${remplissage} ${s1}</p>`,
  faq: [],
  h1DansSortieBrute: false,
});
const cite = (affirmation: string, section: Correction["section"]): Correction => ({
  section,
  probleme: `affirmation non confirmée : « ${affirmation} »`,
  attendu: "Retirer l'affirmation",
  verification: { affirmation, motif: "jugement_modele" },
});
const reparer = (a: ArticleRedige, affirmation: string, section: Correction["section"]) =>
  reparerDefautsDuVerificateur(e, a, [cite(affirmation, section)]);

describe("phrase annoncée dans la mauvaise section", () => {
  it.each([0, 4, "faq", "directAnswer"] as const)(
    "retrouvée seule ailleurs (annoncée : %s) : retirée, avec la section réelle",
    (annoncee) => {
      const avant = article("", FAUX);
      const r = reparer(avant, FAUX, annoncee);
      expect(r).toMatchObject({ ok: true, retraits: [{ section: 1, texte: FAUX }] });
      if (r.ok) expect(r.article.bodyHtml).toBe(avant.bodyHtml.replace(` ${FAUX}`, ""));
    },
  );

  it("l'intertitre de la section réelle, lu d'une traite, est retiré de la citation", () => {
    const a = article();
    const avecFaux = { ...a, bodyHtml: a.bodyHtml.replace("rangement</h2><p>", `$&${FAUX} `) };
    const r = reparer(avecFaux, `Choisir une méthode de rangement ${FAUX}`, 0);
    expect(r).toMatchObject({ ok: true, retraits: [{ section: 1, texte: FAUX }] });
  });

  it("plusieurs unités correspondent ailleurs : ambiguë, on renonce", () => {
    const a = { ...article(FAUX, FAUX) };
    expect(reparer(a, FAUX, 5)).toEqual({
      ok: false,
      raison: "affirmation ambiguë dans la section 5",
      gardes: expect.any(Array),
    });
  });

  it("aucune unité : introuvable", () => {
    expect(reparer(article(FAUX), "Une phrase jamais écrite ici.", 1)).toEqual({
      ok: false,
      raison: "affirmation introuvable dans la section 1",
      gardes: expect.any(Array),
    });
  });

  it("unité non retirable ailleurs : on renonce", () => {
    const a = article();
    const table = { ...a, bodyHtml: `${a.bodyHtml}<table><tr><td>${FAUX}</td></tr></table>` };
    expect(reparer(table, FAUX, 0)).toMatchObject({
      ok: false,
      raison: expect.stringContaining("tableau"),
    });
  });

  it("la section annoncée garde la priorité", () => {
    const r = reparer(article(FAUX, FAUX), FAUX, 1);
    // La copie de la section 0 survit : le garde-fou d'avant renonce, sans « ambiguë ».
    expect(r).toEqual({
      ok: false,
      raison: "affirmation encore présente ailleurs dans l'article",
      gardes: expect.any(Array),
    });
  });
});
