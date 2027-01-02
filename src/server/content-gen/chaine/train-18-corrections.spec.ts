/** Corrections du train 18 après la relecture indépendante du 2 janvier 2027 (défauts D1 à D7). */
import { describe, expect, it } from "vitest";
import { changementAnnonce } from "../fact-check/regles-en-vigueur";
import { collecterFaits, type FaitSource } from "./roles/collecteur-faits";
import { CompteurCout, type AppelModele, type RequeteModele, type SourceLue } from "./roles/commun";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";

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

const fait = (o: Partial<FaitSource>): FaitSource => ({
  enonce: o.extrait ?? "x",
  valeur: null,
  extrait: "x",
  url: IMPOTS,
  editeur: "Impôts",
  datePublication: "2026-12-20",
  confiance: "haute",
  texteReference: false,
  ...o,
});

/** Le verdict du code sur un article dont le modèle ne dit que `lignes`. */
async function verifier(
  o: Partial<EntreeVerification>,
  lignes: unknown[] = [],
  sources: SourceLue[] = [],
) {
  const r = await verifierFaits(
    {
      directAnswer: "Un conseil simple.",
      bodyHtml: "",
      faq: [],
      faits: [],
      testerLien: async (u) => ({ statut: 200, urlFinale: u }),
      maintenant: LE,
      ...o,
    },
    async () => ({ texte: JSON.stringify({ affirmations: lignes }), coutUsd: 0, sources }),
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  const dits = (l: typeof r.corrections | undefined) =>
    (l ?? []).map((c) => c.verification?.affirmation);
  return {
    refus: dits(r.corrections),
    motifs: r.corrections.map((c) => c.verification?.motif),
    doutes: dits(r.avertissements?.filter((c) => c.verification?.motif === "non_examinee")),
  };
}
const juger = (phrase: string, f: FaitSource, confirme = false) =>
  verifier(
    { bodyHtml: `<h2>Que faire ?</h2><p>${phrase}</p>`, faits: [f] },
    confirme
      ? [
          {
            affirmation: phrase,
            section: 0,
            verdict: "confirme",
            sourceUrl: f.url,
            extrait: f.extrait,
          },
        ]
      : [],
  );

describe("D2. une règle contraire au fait officiel n'est jamais tenue pour prouvée", () => {
  const MENSUELLE = fait({
    extrait:
      "À compter du 1er janvier 2027, la déclaration de TVA est mensuelle pour les entreprises au régime réel.",
  });
  const OBLIGATOIRE = fait({
    extrait: "La déclaration de TVA est obligatoire pour les entreprises au régime réel.",
  });
  const SEUIL = fait({
    extrait:
      "La déclaration de TVA est trimestrielle si la TVA due est inférieure à 4 000 € par an.",
  });
  const CAS: Array<[string, string, FaitSource]> = [
    [
      "périodicité",
      "La déclaration de TVA est trimestrielle pour les entreprises au régime réel.",
      MENSUELLE,
    ],
    [
      "périodicité dite autrement",
      "Les entreprises au régime réel font une déclaration de TVA par trimestre.",
      MENSUELLE,
    ],
    [
      "périodicité annuelle",
      "La déclaration de TVA est annuelle pour les entreprises au régime réel.",
      MENSUELLE,
    ],
    [
      "négation",
      "La déclaration de TVA n'est jamais obligatoire pour les entreprises au régime réel.",
      OBLIGATOIRE,
    ],
    [
      "dispense",
      "Les entreprises au régime réel sont dispensées de déclaration de TVA.",
      OBLIGATOIRE,
    ],
    [
      "sens du seuil",
      "La déclaration de TVA est trimestrielle si la TVA due est supérieure à 4 000 € par an.",
      SEUIL,
    ],
    [
      "autre seuil",
      "La déclaration de TVA est trimestrielle si la TVA due est inférieure à 9 000 € par an.",
      SEUIL,
    ],
    [
      "règle supprimée",
      "Le régime simplifié de TVA permet une déclaration par an.",
      fait({ extrait: "Le régime simplifié de TVA et sa déclaration sont supprimés." }),
    ],
  ];
  it.each(CAS)("%s contraire, modèle muet : refusée", async (_n, phrase, f) => {
    expect((await juger(phrase, f)).refus).toEqual([phrase]);
  });
  it.each(CAS)("%s contraire, modèle qui confirme : refusée aussi", async (_n, phrase, f) => {
    expect((await juger(phrase, f, true)).refus).toContain(phrase);
  });

  it.each([
    ["La déclaration de TVA est mensuelle pour les entreprises au régime réel.", MENSUELLE],
    ["Les entreprises au régime réel font une déclaration de TVA chaque mois.", MENSUELLE],
    ["La déclaration de TVA est obligatoire au régime réel.", OBLIGATOIRE],
    ["Si la TVA due n'excède pas 4 000 € par an, la déclaration de TVA est trimestrielle.", SEUIL],
  ])("conforme : jamais refusée ; muet, un doute ; confirmée, rien : %s", async (phrase, f) => {
    const muet = await juger(phrase, f);
    expect(muet.refus).toEqual([]);
    expect(muet.doutes).toEqual([phrase]);
    const dit = await juger(phrase, f, true);
    expect(dit.refus).toEqual([]);
    expect(dit.doutes).toEqual([]);
  });

  it("une vieille page relue par le modèle ne l'emporte pas sur le fait du dossier", async () => {
    const phrase = "La déclaration de TVA est trimestrielle pour les entreprises au régime réel.";
    const vieille = { url: "https://bofip.impots.gouv.fr/x", titre: "x", texte: phrase };
    const ligne = {
      affirmation: phrase,
      section: 0,
      verdict: "confirme",
      sourceUrl: vieille.url,
      extrait: phrase,
    };
    const r = await verifier(
      { bodyHtml: `<h2>Que faire ?</h2><p>${phrase}</p>`, faits: [MENSUELLE] },
      [ligne],
      [vieille],
    );
    expect(r.motifs).toEqual(["regle_non_confirmee"]);
  });
});
