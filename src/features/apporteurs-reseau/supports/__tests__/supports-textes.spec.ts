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
import { DONNEES_AUDIT, ficheAudit } from "../fiches/audit";
import { DONNEES_FORMATION, ficheFormation } from "../fiches/formation";
import { textesDeLaFiche } from "../fiches";
import {
  CACHET_S07,
  ETAPES_S07,
  FORMATS_S07,
  PASTILLE_S07,
  TITRE_ETAPES_S07,
  TITRE_FORMATS_S07,
  TITRE_TUILES_S07,
  ficheMiseEnPlace,
} from "../fiches/mise-en-place";
import { COUPES_S07 } from "../rendu/s07-mise-en-place";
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
    // S05 et S06 : ce que la maquette imprime en plus de `FicheTextes` (cachet, titres de blocs, pastilles, étapes…)
    ...(f.cle === "formation" ? chaines(DONNEES_FORMATION) : []),
    ...(f.cle === "audit" ? chaines(DONNEES_AUDIT) : []),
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
  it("l'appel à l'action est le Diagnostic IA gratuit de 45 minutes, sans engagement (hors S05, dont la maquette n'en porte pas)", () => {
    if (f.cle === "formation") return;
    expect(texte).toContain("Diagnostic IA");
    expect(texte).toContain("gratuit");
    // « 45 minutes » (gabarit) ou « 45 min » (S02, mot pour mot de sa maquette)
    expect(texte).toMatch(/45 min/);
    expect(texte).toMatch(/sans engagement/i);
  });
  it("la garantie est citée mot pour mot (apostrophes ’ comprises) là où la fiche la porte", () => {
    // Aucune des cinq fiches ne cite la garantie : elle est à la Journée IA seule (S03, affiche).
    expect(texte).not.toMatch(/garantie|rembours/i);
    void GARANTIE_PHRASE;
    void CONDITION_GARANTIE;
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
    expect(f.hero.avant + f.hero.accent + f.hero.apres).toBe("Tous nos services, en une page");
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Audit",
      "Formation",
      "Mise en place",
      "Dirigeants",
    ]);
    expect(f.cartes.every((c) => c.pastille === "Sur devis")).toBe(true);
    expect(f.avant[0]).toMatchObject({ type: "vedette", prix: formatTierPrice(JOURNEE_IA_TIER) });
  });
  it("la maquette validée de S02 ne porte pas la garantie : elle reste à la Journée IA (S03)", () => {
    expect(f.avant[0]).not.toHaveProperty("garantie");
    expect(f.avant[0]).toMatchObject({ titre: "La Journée IA ", accent: "chez vous" });
  });
  it("le Diagnostic IA de la maquette : 45 min, visio ou téléphone, sans engagement", () => {
    expect(f.appel).toMatchObject({ grand: "45 min", sous: "visio ou téléphone" });
  });
});

describe("S05 formation et S06 audit (mot pour mot comme les maquettes validées)", () => {
  const form = ficheFormation();
  const audit = ficheAudit();
  it("S05 : « Former vos équipes à l'IA », trois niveaux, cachet 4 h à 2 jours, durées, métiers et secteurs, aucun montant", () => {
    expect(form.hero.avant + form.hero.accent).toBe("Former vos équipes à l’IA");
    expect(form.hero.chapo).toBe("Sur site, avec vos vrais dossiers. Partout en France.");
    expect(form.cartes.map((c) => c.titre)).toEqual(["Générale", "Par métier", "Par secteur"]);
    expect(DONNEES_FORMATION.cachet).toEqual({ grand: "4 h", petit: "à 2 jours" });
    expect(DONNEES_FORMATION.titreCartes).toEqual({
      avant: "Trois ",
      accent: "niveaux",
      apres: ", un seul interlocuteur",
    });
    expect(DONNEES_FORMATION.durees.map((d) => `${d.nombre} ${d.unite}`)).toEqual([
      "4 h",
      "1 jour",
      "2 jours",
    ]);
    expect(DONNEES_FORMATION.encadres[0].pastilles).toHaveLength(9);
    expect(DONNEES_FORMATION.encadres[1].pastilles).toHaveLength(8);
    expect(DONNEES_FORMATION.devis).toBe("Sur devis");
    expect(tout(form)).not.toMatch(/€|déduit/i);
    expect(form.bonus).toBeUndefined();
  });
  it("S06 : « L'audit IA de votre entreprise », quatre formules, 45 min / 1 contact / Sur devis, aucun montant", () => {
    const t = tout(audit);
    expect(audit.hero.avant + audit.hero.accent + audit.hero.apres).toBe(
      "L’audit IA de votre entreprise",
    );
    expect(audit.hero.chapo).toBe("Voir où l’IA fait gagner du temps, avant d’investir.");
    expect(audit.cartes.map((c) => c.titre)).toEqual([
      "Audit sur place · 1 journée",
      "Audit ciblé",
      "Stratégique PME",
      "Stratégique ETI",
    ]);
    expect(DONNEES_AUDIT.cachet).toEqual({ grand: "1 jour", petit: "sur place" });
    expect(DONNEES_AUDIT.titreCartes.accent).toBe("quatre");
    expect(DONNEES_AUDIT.bande.map((b) => b.grand + (b.petit ?? ""))).toEqual([
      "45 min",
      "1 contact",
      "Sur devis",
    ]);
    expect(t).toContain("Solo : à distance");
    expect(t).not.toMatch(/€|\d\s?euros/i);
    expect(audit.bonus).toBeUndefined();
  });
  it("jamais de point d'exclamation, de « garanti » ni de mention de lieu ou d'ancienneté dans les deux fiches", () => {
    for (const f of [form, audit]) {
      const t = tout(f);
      expect(t).not.toContain("!");
      expect(t).not.toMatch(/garanti|garantir|Grenoble|depuis 20\d{2}|indépendan|Google/i);
    }
  });
});

describe("la mise en place (S07)", () => {
  const f = ficheMiseEnPlace();
  const extras = [
    CACHET_S07.grand,
    CACHET_S07.petit,
    TITRE_TUILES_S07.avant + TITRE_TUILES_S07.accent,
    TITRE_FORMATS_S07.avant + TITRE_FORMATS_S07.accent + TITRE_FORMATS_S07.apres,
    ...FORMATS_S07.flatMap((x) => [x.format, x.texte]),
    TITRE_ETAPES_S07.avant + TITRE_ETAPES_S07.accent,
    ...ETAPES_S07,
    PASTILLE_S07,
  ];
  it("titre et sous-titre de la maquette validée (S07-mise-en-place.html)", () => {
    expect(f.hero.avant + f.hero.accent + f.hero.apres).toBe("Mettre l’IA au travail");
    expect(f.hero.chapo).toBe("Un pilote d’abord, pour essayer avant de généraliser.");
    expect(CACHET_S07).toEqual({ grand: "Pilote", petit: "d’abord" });
    expect(PASTILLE_S07).toBe("Sur devis");
  });
  it("six tuiles A à F, dans l'ordre de la maquette", () => {
    expect(f.cartes.map((c) => [c.numero, c.titre])).toEqual([
      ["A", "Assistants et agents"],
      ["B", "Chatbot"],
      ["C", "CRM et ERP"],
      ["D", "Documents"],
      ["E", "Intégrations"],
      ["F", "Sans code"],
    ]);
    expect(f.cartes.map((c) => c.texte)).toEqual([
      "Des assistants qui prennent en charge des tâches répétitives.",
      "Un assistant sur votre site, jour et nuit, sans refaire le site.",
      "L’IA reliée aux outils que vous utilisez déjà.",
      "Lecture, tri et rédaction de vos documents courants.",
      "Vos logiciels reliés entre eux, sans ressaisie.",
      "Des automatisations simples, sans développement lourd.",
    ]);
  });
  it("quatre formats de mission et trois étapes, mot pour mot", () => {
    expect(TITRE_TUILES_S07).toEqual({ avant: "Ce que nous ", accent: "mettons en place" });
    expect(TITRE_FORMATS_S07).toEqual({
      avant: "Quatre ",
      accent: "formats",
      apres: " de mission",
    });
    expect(FORMATS_S07).toEqual([
      { format: "Pilote IA", texte: "Un cas d’usage prioritaire" },
      { format: "PME", texte: "Plusieurs cas, équipes formées" },
      { format: "ETI", texte: "Déploiement transverse" },
      { format: "Grand programme", texte: "Programme annuel" },
    ]);
    expect(TITRE_ETAPES_S07).toEqual({ avant: "Comment ", accent: "ça se passe" });
    expect(ETAPES_S07).toEqual([
      "Nous choisissons un cas d’usage prioritaire avec vous.",
      "Nous réalisons un pilote, que vous testez en conditions réelles.",
      "Nous étendons ce qui fonctionne, puis nous en assurons la maintenance.",
    ]);
  });
  it("les coupes de ligne de la page recollent exactement le texte, et aucun texte n'est oublié", () => {
    for (const [texte, lignes] of Object.entries(COUPES_S07)) expect(lignes.join(" ")).toBe(texte);
    const longs = [
      ...f.cartes.map((c) => c.texte),
      ...FORMATS_S07.map((x) => x.texte),
      ...ETAPES_S07,
    ];
    for (const texte of longs.filter((x) => x !== "Programme annuel"))
      expect(COUPES_S07[texte]).toBeDefined();
  });
  it("aucun « ! », aucun mot interdit, aucun montant : tout est sur devis ; format A4", () => {
    const tous = [tout(f), ...extras].join("\n");
    expect(tous).not.toContain("!");
    expect(tous).not.toMatch(
      /apporteu|indépendan|garanti|Grenoble|depuis 20\d{2}|Google Business/i,
    );
    expect(tous).not.toMatch(/€|\d\s?euros?/i);
    expect(f.format ?? "A4").toBe("A4");
  });
});

describe("la prochaine étape (S10, A5)", () => {
  const f = ficheProchaineEtape();
  it("format A5 ; textes de la maquette validée par Will (S10-prochaine-etape)", () => {
    expect(f.format).toBe("A5");
    expect(f.hero.avant + f.hero.accent).toBe("Merci pour notre échange");
    expect(f.hero.chapo).toBe("La suite, si vous le souhaitez : un Diagnostic IA gratuit.");
    expect(f.appel).toMatchObject({
      grand: "45",
      titre: "Diagnostic IA gratuit",
      texte: "45 minutes, en visio ou au téléphone. Sans engagement.",
    });
    expect(f.phraseQr).toBe(
      "Scannez le code : vous arrivez sur ma page web, d’où vous réservez votre Diagnostic IA.",
    );
  });
  it("trois lignes à remplir à la main sous « Ce dont nous avons parlé »", () => {
    expect(f.apres).toEqual([
      { type: "lignes", titre: "Ce dont nous avons ", accent: "parlé", nombre: 3 },
    ]);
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
  it("liste blanche : les 11 fiches validées par Will (S09 fusionnée dans S07, décision du 11/12/2026)", () => {
    expect(CATALOGUE_FICHES.map((c) => [c.id, c.cle, c.format, c.valideeParWill])).toEqual([
      ["S03", "journee-ia", "A4", true],
      ["S12", "transformer-structure", "A4", true],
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
      (x) =>
        x.cle !== "aide-memoire" && x.cle !== "journee-ia" && x.cle !== "transformer-structure",
    ))
      expect(textesDeLaFiche(c.cle)?.cle).toBe(c.cle);
    // S03 : l'affiche Journée IA a son propre rendu (affiche-journee-ia-pdf), pas de gabarit de fiche.
    expect(textesDeLaFiche("journee-ia")).toBeNull();
    // S12 : la fiche « Transformer votre structure » a son propre rendu (fiche-transformer-structure-pdf).
    expect(textesDeLaFiche("transformer-structure")).toBeNull();
    expect(textesDeLaFiche("aide-memoire")).toBeNull();
    expect(textesDeLaFiche("inconnue")).toBeNull();
    for (const c of CATALOGUE_FICHES.filter(
      (x) =>
        x.cle !== "aide-memoire" && x.cle !== "journee-ia" && x.cle !== "transformer-structure",
    ))
      expect(textesDeLaFiche(c.cle)?.format ?? "A4").toBe(c.format);
  });
});
