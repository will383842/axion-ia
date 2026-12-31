/**
 * Train 10 : faits JUSTES lus sur des pages anglaises, brief, consignes et liens répétés. Pour chaque
 * cas admis, le cas contraire reste refusé. Pages et chiffres FICTIFS.
 */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele, type SourceLue } from "./roles/commun";
import { SYSTEM_COLLECTEUR, collecterFaits } from "./roles/collecteur-faits";
import { retirerLiensRepetes } from "./branchement/liens-repetes";
import { completerExtrait } from "./roles/ecritures-anglaises";
import { PROMPT_REDACTEUR_SYSTEME } from "./roles/redacteur";
import { ajouterFaitsDesApports } from "./roles/strateg-brief";

const MAINTENANT = new Date("2026-12-28T10:00:00Z");
const URL_PAGE = "https://standards.example/page";

/** Passe UN fait au collecteur, sur une page fictive publiée en 2026. */
async function collecter(texte: string, o: Record<string, unknown>) {
  const sources: SourceLue[] = [
    { url: URL_PAGE, titre: "Page", texte: `Published: 3 March 2026.\n\n${texte}` },
  ];
  const fait = {
    enonce: "Un fait sans chiffre.",
    valeur: null,
    extrait: texte,
    url: URL_PAGE,
    editeur: "Éditeur fictif",
    datePublication: "2026-03-03",
    confiance: "haute",
    texteReference: false,
    ...o,
  };
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ faits: [fait] }),
    coutUsd: 0.1,
    sources,
  });
  return collecterFaits(
    { sujet: "Sujet", questionsFactuelles: ["?"], sujetSensible: false, maintenant: MAINTENANT },
    appel,
    new CompteurCout(),
  );
}
const raisons = async (texte: string, o: Record<string, unknown>) =>
  (await collecter(texte, o)).ecartes.map((e) => e.raison);

describe("lot 1 : dates écrites en anglais", () => {
  const enonce = "La règle s'applique le 16 septembre 2026.";
  it.each([
    "The rule applies from September 16, 2026.",
    "The rule applies from 16 September 2026.",
    "The rule applies from Sept. 16th, 2026.",
  ])("admet « %s »", async (extrait) => {
    expect(await raisons(extrait, { enonce, valeur: "16 septembre 2026" })).toEqual([]);
  });
  it("admet un mois sans jour", async () => {
    const o = { enonce: "La règle s'applique en septembre 2026.", valeur: "septembre 2026" };
    expect(await raisons("The rule applies from September 2026.", o)).toEqual([]);
  });
  it("refuse un autre jour, ou un jour que la source ne donne pas", async () => {
    const o = { enonce, valeur: "16 septembre 2026" };
    for (const extrait of [
      "The rule applies from September 17, 2026.",
      "The rule applies from September 2026.",
      "The rule applies from October 16, 2026.",
    ]) {
      expect(await raisons(extrait, o)).toEqual(["valeur_absente_de_l_extrait"]);
    }
  });
});

describe("lot 1 : durées et nombres anglais en lettres", () => {
  const extrait = "Companies must transition within three years.";
  it.each(["trois ans", "3 ans"])("admet « %s »", async (duree) => {
    const o = { enonce: `La transition se fait en ${duree}.`, valeur: duree };
    expect(await raisons(extrait, o)).toEqual([]);
  });
  it("refuse trois ans contre trois mois ou contre vingt-trois ans", async () => {
    const o = { enonce: "La transition se fait en trois ans.", valeur: null };
    for (const faux of [
      "Companies must transition within three months.",
      "Companies must transition within twenty-three years.",
    ]) {
      expect(await raisons(faux, o)).toEqual(["enonce_hors_extrait"]);
    }
  });
  it("ne lit jamais le début d'un nombre plus long (« vingt et un », « 1 500 », « et demi »)", async () => {
    for (const [enonce, extrait] of [
      ["La transition dure vingt et un ans.", "The transition takes twenty years."],
      ["Le réseau compte 1 500 sites.", "The network has one site."],
      ["La transition dure trois ans et demi.", "The transition takes three years."],
    ] as const) {
      expect(await raisons(extrait, { enonce })).toEqual(["enonce_hors_extrait"]);
    }
  });
  it("sans unité de temps : « twelve areas » prouve 12, « twelve years » non", async () => {
    const o = { enonce: "Le référentiel couvre 12 domaines." };
    expect(await raisons("The framework covers twelve areas.", o)).toEqual([]);
    expect(await raisons("The framework has existed for twelve years.", o)).toEqual([
      "enonce_hors_extrait",
    ]);
  });
});

describe("lot 1 : numéro de norme", () => {
  const extrait = "The standard describes requirements for a quality management system.";
  const o = { enonce: "La norme ISO 9001 décrit un système de management de la qualité.", extrait };
  it("admet le numéro d'une norme présente dans la page", async () => {
    expect(await raisons(`About ISO 9001.\n\n${extrait}`, o)).toEqual([]);
  });
  it("refuse une norme absente de la page", async () => {
    expect(await raisons(`About ISO 14001.\n\n${extrait}`, o)).toEqual(["enonce_hors_extrait"]);
  });
});

// « 10.2 » se lit comme deux petits nombres, jamais contrôlés : les essais prennent la clause 11.2.
describe("lot 1 : numéro de clause d'une norme", () => {
  const extrait = "The standard requires corrective action when a nonconformity occurs.";
  const enonce = "La clause 11.2 de l'ISO 9001 demande une action corrective.";
  const o = { enonce, extrait };
  it.each([
    `In ISO 9001, clause 11.2 covers nonconformity. ${extrait}`,
    `ISO 9001:2015\n\nClause 11.2\n\n${extrait}`,
    `Clause 11.2 ${"of this very long and detailed requirement ".repeat(4)}belongs to ISO 9001. ${extrait}`,
  ])("admet le numéro présent près du nom de la norme (%#)", async (page) => {
    expect(await raisons(page, o)).toEqual([]);
  });
  it("admet « article 8.7 de l'ISO 9001 », et la clause sans la norme dans l'énoncé", async () => {
    const page = `ISO 9001 article 8.7 covers outputs. ${extrait}`;
    for (const e of [
      "L'article 8.7 de l'ISO 9001 traite des non-conformités.",
      "La clause 8.7 traite des non-conformités.",
    ]) {
      expect(await raisons(page, { enonce: e, extrait })).toEqual([]);
    }
  });
  it.each([
    ["clause absente de la page", `ISO 9001 covers nonconformity. ${extrait}`],
    ["autre clause", `In ISO 9001, clause 11.3 covers improvement. ${extrait}`],
    ["autre norme", `In ISO 14001, clause 11.2 covers nonconformity. ${extrait}`],
    ["sous-clause seulement", `In ISO 9001, clause 11.2.1 covers it. ${extrait}`],
    [
      "loin de la norme",
      `ISO 9001 is a standard. ${"Unrelated words here. ".repeat(8)}See clause 11.2 below. ${extrait}`,
    ],
  ])("refuse : %s", async (_, page) => {
    expect(await raisons(page, o)).toEqual(["enonce_hors_extrait"]);
  });
  it("admet la valeur « clause 11.2 » seulement quand la page la porte près de la norme", async () => {
    const v = { ...o, valeur: "clause 11.2" };
    expect(await raisons(`In ISO 9001, clause 11.2 applies. ${extrait}`, v)).toEqual([]);
    expect(await raisons(`ISO 9001 applies. ${extrait}`, v)).toEqual([
      "valeur_absente_de_l_extrait",
    ]);
  });
  it("n'assouplit aucun autre nombre, ni l'article d'une loi", async () => {
    const page = `In ISO 9001, clause 11.2 covers 45 cases. ${extrait}`;
    for (const e of [
      "La clause 11.2 de l'ISO 9001 couvre 45 cas.",
      "Selon l'ISO 9001, le taux atteint 11.2 %.",
      "L'article 11.2 du code impose une action, comme l'ISO 9001.",
    ]) {
      expect(await raisons(page, { enonce: e, extrait })).toEqual(["enonce_hors_extrait"]);
    }
  });
});

describe("lot 1 : année d'une édition", () => {
  it.each([
    "The 2015 edition of ISO 9001 focuses on risk-based thinking.",
    "ISO 9001:2015 focuses on risk-based thinking.",
    "Version 2015 focuses on risk-based thinking.",
  ])("admet « %s »", async (extrait) => {
    expect(await raisons(extrait, {})).toEqual([]);
  });
  it.each([
    "En 2015, 40 % des entreprises étaient certifiées.",
    "L'édition 2015 du baromètre compte 40 % d'entreprises certifiées.",
  ])("refuse « %s »", async (extrait) => {
    expect(await raisons(extrait, {})).toEqual(["source_trop_ancienne"]);
  });
});

describe("lot 1 : extrait coupé au milieu d'une phrase", () => {
  const coupe = "Certain industry-specific standards (such as IATF 16949 on quality in ";
  const phrase =
    "Certain industry-specific standards (such as IATF 16949 on quality in the automotive sector) add requirements.";
  it("complète par copie exacte de la page", async () => {
    const r = await collecter(`${phrase} Another sentence.`, { extrait: coupe });
    expect(r.faits[0]?.extrait).toBe(phrase);
  });
  it("laisse tel quel sans fin de phrase, au-delà de 600 caractères ou hors de la page", () => {
    expect(completerExtrait(coupe, `${coupe}the automotive sector\n\nNext block.`)).toBe(coupe);
    expect(completerExtrait(coupe, `${coupe}${"very ".repeat(130)}long.`)).toBe(coupe);
    expect(completerExtrait(coupe, "Nothing alike here.")).toBe(coupe);
  });
  it("demande une phrase entière", () => {
    expect(SYSTEM_COLLECTEUR).toContain("L'extrait est une phrase entière, du début à la fin.");
  });
});

describe("lot 1 : faits écartés lisibles dans la trace", () => {
  it("donne énoncé raccourci, raison et adresse", async () => {
    const r = await collecter("No figure here at all, only words.", {
      enonce: `Il y a 45 cas. ${"mot ".repeat(60)}`,
    });
    expect(r.detailEcarts).toMatch(
      /^faits écartés :\n- enonce_hors_extrait : « Il y a 45 cas\..{80,110}… » \[standards\.example\/page\]$/,
    );
  });
});

describe("lot 2 : apport B chiffré et sourcé", () => {
  const b = "Selon l'Insee, 14 % des PME utilisent l'intelligence artificielle";
  const completer = (faits: string[], description = b, type = "B") =>
    ajouterFaitsDesApports(faits, [{ type, description }]);

  it("ajoute son sujet aux faits à collecter", () => {
    expect(completer(["Quel est le délai légal ?"]).faits[1]).toContain(b);
  });
  it("n'ajoute rien sans chiffre, sans source, hors type B ou si le sujet y est déjà", () => {
    for (const [description, type] of [
      ["Selon l'Insee, les PME adoptent l'intelligence artificielle", "B"],
      ["14 % des PME utilisent l'intelligence artificielle", "B"],
      [b, "A"],
    ] as const) {
      expect(completer([], description, type).faits).toEqual([]);
    }
    const deja = ["Quelle part des PME utilisent l'intelligence artificielle selon l'Insee ?"];
    expect(completer(deja).faits).toEqual(deja);
  });
  it("liste pleine : rien n'est retiré, le sujet non ajouté est signalé", () => {
    const pleine = Array.from({ length: 20 }, (_, i) => `Question ${String(i)} ?`);
    expect(completer(pleine)).toEqual({ faits: pleine, nonAjoutes: [b] });
  });
});

describe("lot 3 : consignes au rédacteur", () => {
  it.each([
    "toute marge et tout arrondi",
    "le résultat des années suivantes",
    "reformule son intertitre vers ce que l'article sait vraiment dire",
    "jamais « comme ailleurs »",
    "40 à 60 mots",
    "ni obligation, ni « suffit », ni « donc » qu'elle ne dit pas",
    "jamais remplacée par l'année de publication",
    "qu'à la population et à la base de calcul de sa source",
    "les coûts des deux côtés",
    "« à demander au fournisseur »",
    "Aucune phrase ne contredit un chiffre donné ailleurs dans l'article",
    "L'avis d'un cabinet privé sur une loi est attribué à ce cabinet",
  ])("porte « %s »", (consigne) => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(consigne);
  });
});

describe("lot 4 : même lien interne répété", () => {
  it("garde le premier lien, laisse le texte des suivants", () => {
    const html =
      "<p><a href='/fr/implementation/processus'>Les processus</a>.</p>" +
      '<p><a href="/implementation/processus/">ces processus</a> et <a href="/fr/glossaire/workflow">flux</a>.</p>';
    expect(retirerLiensRepetes(html)).toEqual({
      html:
        "<p><a href='/fr/implementation/processus'>Les processus</a>.</p>" +
        '<p>ces processus et <a href="/fr/glossaire/workflow">flux</a>.</p>',
      retires: 1,
    });
  });
  it("ne touche ni aux sources externes, ni à l'appel à l'action, ni à deux ancres différentes", () => {
    const html =
      '<a href="https://x.example/a">a</a><a href="https://x.example/a">b</a>' +
      '<a href="/fr/journee-ia">c</a><a href="/fr/journee-ia">d</a>' +
      '<a href="/fr/audit/ia#un">e</a><a href="/fr/audit/ia#deux">f</a>';
    expect(retirerLiensRepetes(html)).toEqual({ html, retires: 0 });
  });
});
