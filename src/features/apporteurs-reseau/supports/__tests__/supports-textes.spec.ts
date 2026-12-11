import { describe, expect, it } from "vitest";

import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  GARANTIE_PHRASE,
  prixJourneeTtcEur,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

import { CATALOGUE_FICHES, ficheServie } from "../catalogue";
import { ficheAudit } from "../fiches/audit";
import { ficheFormation } from "../fiches/formation";
import { textesDeLaFiche } from "../fiches";
import { ficheMiseEnPlace } from "../fiches/mise-en-place";
import { ficheProchaineEtape } from "../fiches/prochaine-etape";
import { ficheServices } from "../fiches/services";
import { PHRASE_MISSION, PHRASE_STATUT, mentionApporteur } from "../mention";
import type { FicheTextes } from "../types";

const chaines = (o: object): string[] =>
  Object.values(o).flatMap((v) =>
    typeof v === "string" ? [v] : v && typeof v === "object" ? chaines(v) : [],
  );

/** Tout le texte imprimé d'une fiche, à plat (une chaîne par ligne). */
function tout(f: FicheTextes): string {
  return [
    f.titreDocument,
    ...chaines(f.hero),
    ...f.cartes.flatMap((c) => chaines(c)),
    ...f.avant.flatMap((b) => chaines(b)),
    ...f.apres.flatMap((b) => chaines(b)),
    ...(f.appel ? chaines(f.appel) : []),
    f.bonus ?? "",
    ...(f.mise ? chaines(f.mise) : []),
  ]
    .filter(
      (x) =>
        ![
          "mise-en-avant",
          "vedette",
          "garantie",
          "note",
          "lignes",
          "test",
          "vrai-faux",
          "pas",
          "duo",
        ].includes(x),
    )
    .join("\n");
}

const FICHES = [
  ["services", ficheServices()],
  ["formation", ficheFormation()],
  ["audit", ficheAudit()],
  ["mise-en-place", ficheMiseEnPlace()],
  ["prochaine-etape", ficheProchaineEtape()],
] as const;

describe.each(FICHES)("textes de la fiche %s", (_cle, f) => {
  const texte = tout(f);
  it("jamais « apporteur d'affaires » ni « indépendant » sur une fiche client (charte § 2)", () => {
    expect(texte).not.toMatch(/apporteu|indépendan|independan|freelance/i);
  });
  it("aucun « ! », aucun mot interdit, jamais « prix ferme » ni « devis ferme »", () => {
    expect(texte).not.toContain("!");
    expect(texte).not.toMatch(/prix ferme|devis ferme/i);
    expect(texte).not.toMatch(/commission|marge|agent commercial|représentant|freelance/i);
    expect(texte).not.toMatch(/mise en relation|générée par IA|aucun gain garanti/i);
    expect(texte).not.toMatch(/CPF|OPCO|Qualiopi|certifi|financement/i);
    expect(texte).not.toMatch(/Grenoble/i);
  });
  it("« Axion-IA.com » s'écrit en entier (jamais « Axion-IA » seul, hors raison sociale)", () => {
    const sansSociale = texte.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
    expect(sansSociale).not.toMatch(/Axion-IA\b/i);
  });
  it("le seul prix est celui de la Journée IA (jamais en dur) ; le seuil de la déduction vient du code", () => {
    const sansDeduction = texte.replace(remplacerJetons(DEDUCTION_JOURNEE_IA), "");
    const montants = sansDeduction.match(/\d[\d\s  ]*\s?€/g) ?? [];
    // Le prix HT, et son TTC calculé (fiche Services seulement) : jamais un autre montant.
    const attendu = [
      formatTierPrice(JOURNEE_IA_TIER, "fr", { compact: true }),
      formatAmount(prixJourneeTtcEur(), "fr", { compact: true }),
    ].map((x) => x.replace(/\s/g, ""));
    for (const mt of montants)
      expect(
        attendu.some((a) => a.includes(mt.replace(/\s/g, ""))),
        mt,
      ).toBe(true);
    expect(formatTierPrice(JOURNEE_IA_TIER)).toMatch(/€/);
  });
  it("l'appel à l'action est le Diagnostic IA gratuit de 45 minutes, sans engagement", () => {
    expect(texte).toContain("Diagnostic IA");
    expect(texte).toContain("gratuit");
    expect(texte).toContain("45 minutes");
    expect(texte).toContain("sans engagement");
  });
  it("aucune fiche (Services comprise) ne porte la règle de remboursement : elle vit sur l'affiche Journée IA", () => {
    expect(texte).not.toMatch(/garanti|rembours/i);
    expect(texte).not.toContain(GARANTIE_PHRASE);
    expect(texte).not.toContain(CONDITION_GARANTIE);
    expect(texte).not.toMatch(/fois le prix/i);
  });
  it("chaque paragraphe tient en 40 mots au plus, hors la déduction (phrase juridique du code)", () => {
    for (const ligne of texte.split("\n")) {
      if (ligne === f.bonus) continue;
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
    }
  });
});

describe("les services", () => {
  const f = ficheServices();
  it("aucune déduction sur la fiche des services (S02)", () => {
    expect(f.bonus).toBeUndefined();
  });
  it("titres bénéfice d'abord ; quatre tuiles « Sur devis » ; seule la vedette porte un prix", () => {
    expect(f.hero.avant + f.hero.accent + f.hero.apres).toBe(
      "L’IA qui fait gagner du temps à vos équipes",
    );
    expect(f.cartes.map((c) => c.etiquette)).toEqual([
      "Audit",
      "Formation",
      "Mise en place",
      "Dirigeants",
    ]);
    expect(f.cartes.every((c) => c.pastille === "Sur devis")).toBe(true);
    expect(f.avant[0]).toMatchObject({ type: "vedette", prix: formatTierPrice(JOURNEE_IA_TIER) });
  });
  it("la vedette donne le prix HT et TTC et renvoie à la fiche Journée IA, sans remboursement", () => {
    const v = f.avant[0];
    expect(v).toMatchObject({ type: "vedette", prix: formatTierPrice(JOURNEE_IA_TIER) });
    expect(v).not.toHaveProperty("garantie");
    expect(JSON.stringify(v)).toContain(formatAmount(prixJourneeTtcEur(), "fr", { compact: true }));
    expect(JSON.stringify(v)).toContain("fiche « La Journée IA »");
  });
});

describe("S05 formation et S06 audit", () => {
  const form = ficheFormation();
  const audit = ficheAudit();
  it("S05 : titre bénéfice d'abord, trois types, groupe de 2 à 15, aucun montant, ni déduction ni financement", () => {
    expect(form.hero.avant + form.hero.accent).toBe(
      "Vos équipes apprennent l’IA sur leurs propres dossiers",
    );
    expect(form.cartes.map((c) => c.etiquette)).toEqual(["Pour tous", "Par métier", "Par secteur"]);
    expect(form.hero.pastilles).toContain("2 à 15 personnes par groupe");
    expect(tout(form)).not.toMatch(/€|déduit|Trois niveaux|niveau/i);
    expect(form.bonus).toBeUndefined();
  });
  it("S06 : « Sur devis », 2 à 6 semaines, jamais les formules Solo/Standard/Avancé ; seul prix : la Journée IA", () => {
    const t = tout(audit);
    expect(audit.hero.avant + audit.hero.accent).toBe(
      "Savoir où l’IA vous rapporte, avant d’acheter quoi que ce soit",
    );
    expect(t).toContain("De 2 à 6 semaines selon le périmètre");
    expect(t).not.toMatch(/Solo|Standard|Avancé|multi-acteurs|calibr|pilotage|quatre formules/i);
    expect(t).toContain(formatTierPrice(JOURNEE_IA_TIER));
    expect(audit.bonus).toBeUndefined();
  });
});

describe("la mise en place (S07)", () => {
  const f = ficheMiseEnPlace();
  it("titre, sous-titre et accroche de TEXTES-CLIENTS-CLARTE.md", () => {
    expect(f.hero.avant + f.hero.accent + f.hero.apres).toBe(
      "Les tâches répétitives, faites par l’IA",
    );
    expect(f.hero.chapo).toBe(
      "Axion-IA.com installe l’IA dans vos outils, et l’essaie d’abord sur un cas.",
    );
    expect(f.avant[0]).toMatchObject({
      type: "note",
      texte:
        "Nous installons l’outil d’IA dans votre entreprise, relié à vos logiciels. Exemple : un assistant qui lit les bons de commande reçus par e-mail et les saisit dans votre logiciel.",
    });
  });
  it("six tuiles, dans l'ordre du texte, sans le jargon retiré", () => {
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Assistants",
      "Un assistant sur votre site",
      "Vos logiciels de gestion et de suivi clients",
      "Documents",
      "Logiciels reliés",
      "Automatisations simples",
    ]);
    expect(tout(f)).not.toMatch(
      /agents|CRM|ERP|intégrations|sans code|cas d.usage|transverse|grand programme/i,
    );
  });
  it("trois blocs (essai, extension, entretien), ce qu'il obtient, le raccourci, « Sur devis »", () => {
    const notes = f.apres.filter((b) => b.type === "note");
    expect(notes.map((b) => b.titre)).toEqual([
      "D’abord un essai. ",
      "Puis on étend ce qui marche. ",
      "Et on l’entretient. ",
      undefined,
      undefined,
    ]);
    expect(notes[3]).toMatchObject({
      texte:
        "Des outils qui tournent dans vos logiciels, essayés sur un vrai cas avant d’être étendus.",
      pastille: "Sur devis",
    });
    expect(notes[4]?.texte).toBe(
      "Vous ne savez pas par où commencer : la Journée IA repère vos 3 à 5 meilleures tâches. Son prix est déduit d’un devis de mise en place signé ensuite, sous conditions (voir la fiche Journée IA).",
    );
  });
  it("aucun montant : tout est sur devis ; format A4", () => {
    expect(tout(f)).not.toMatch(/€|\d\s?euros?/i);
    expect(f.format ?? "A4").toBe("A4");
  });
});

describe("la prochaine étape (S10, A5)", () => {
  const f = ficheProchaineEtape();
  it("format A5 ; textes de TEXTES-CLIENTS-CLARTE.md", () => {
    expect(f.format).toBe("A5");
    expect(f.hero.avant + f.hero.accent).toBe("Merci pour notre échange");
    expect(f.hero.chapo).toBe("La suite, si vous le souhaitez : le Diagnostic IA, gratuit.");
    expect(f.appel?.texte).toBe("45 minutes, en visio ou par téléphone, sans engagement.");
    expect(f.phraseQr).toBe(
      "Scannez le code : vous arrivez sur ma page web, d’où vous réservez votre Diagnostic IA.",
    );
  });
  it("trois lignes à remplir à la main, puis les deux blocs d'explication", () => {
    expect(f.apres[0]).toMatchObject({ type: "lignes", nombre: 3 });
    expect(f.apres[1]).toMatchObject({
      titre: "Pendant le Diagnostic, ",
      texte: "un expert d’Axion-IA.com regarde votre situation avec vous.",
    });
    expect(f.apres[2]).toMatchObject({
      titre: "Ensuite, vous décidez. ",
      texte: "Pour aller plus loin, Axion-IA.com vous envoie un devis.",
    });
  });
  it("aucun prix", () => {
    expect(tout(f)).not.toMatch(/€|euro/i);
  });
});

describe("la mention contractuelle", () => {
  it("« Collaborateur / Collaboratrice Axion-IA.com », accordée par accordDe", () => {
    expect(mentionApporteur("m")).toBe("Collaborateur Axion-IA.com");
    expect(mentionApporteur("f")).toBe("Collaboratrice Axion-IA.com");
  });
  it("jamais « apporteur d'affaires » ni « indépendant » ; le statut est la phrase de la charte", () => {
    const tous = [mentionApporteur("m"), mentionApporteur("f"), PHRASE_STATUT, PHRASE_MISSION];
    expect(tous.join(" ")).not.toMatch(/apporteu|indépendan/i);
    expect(PHRASE_STATUT).toBe(
      "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.",
    );
    expect(PHRASE_MISSION).toBe("Axion-IA.com établit le devis et réalise la mission.");
  });
});

describe("le catalogue", () => {
  it("liste blanche : les 10 fiches validées par Will (S09 fusionnée dans S07, décision du 11/12/2026)", () => {
    expect(CATALOGUE_FICHES.map((c) => [c.id, c.cle, c.format, c.valideeParWill])).toEqual([
      ["S03", "journee-ia", "A4", true],
      ["S02", "services", "A4", true],
      ["S05", "formation", "A4", true],
      ["S06", "audit", "A4", true],
      ["S08", "dirigeants", "A4", true],
      ["S11", "aide-memoire", "A4", true],
      ["S07", "mise-en-place", "A4", true],
      ["S10", "prochaine-etape", "A5", true],
      ["S04", "loi-ia", "A4", true],
      ["S17", "paiement", "A4", true],
    ]);
    expect(ficheServie("journee-ia")?.id).toBe("S03");
    for (const cle of ["", "autre", "../carte", "S03", "S10", "S17", "constructor", "__proto__"])
      expect(ficheServie(cle)).toBeNull();
  });
  it("chaque entrée du catalogue a ses textes ; une clé inconnue n'en a pas", () => {
    // S11 (aide-mémoire de l'apporteur) a son propre gabarit : `textesDeLaFiche` ne le sert jamais.
    for (const c of CATALOGUE_FICHES.filter(
      (x) => x.cle !== "aide-memoire" && x.cle !== "journee-ia",
    ))
      expect(textesDeLaFiche(c.cle)?.cle).toBe(c.cle);
    // S03 : l'affiche Journée IA a son propre rendu (affiche-journee-ia-pdf), pas de gabarit de fiche.
    expect(textesDeLaFiche("journee-ia")).toBeNull();
    expect(textesDeLaFiche("aide-memoire")).toBeNull();
    expect(textesDeLaFiche("inconnue")).toBeNull();
    for (const c of CATALOGUE_FICHES.filter(
      (x) => x.cle !== "aide-memoire" && x.cle !== "journee-ia",
    ))
      expect(textesDeLaFiche(c.cle)?.format ?? "A4").toBe(c.format);
  });
});
