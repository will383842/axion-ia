// @vitest-environment node
// Lot « supports 4 » : S08 (dirigeants), S09 (sites web) = fiches CLIENT ; S11 = aide-mémoire de l'APPORTEUR SEUL
// (bureau uniquement, jamais dans le pack imprimeur). Ces tests rougissent si on casse le code : textes fidèles à
// `TEXTES-CLIENTS-CLARTE.md`, géométrie (MediaBox, 8 mm du bord), mots interdits, QR, valeurs lues dans le code.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { TEXTES_DECLARATION as T } from "../../../../app/apporteur/dossier/[id]/[jeton]/textes-declaration";

import { RESERVATION_PROVISOIRE_JOURS } from "../../regle-attribution";
import { PROTECTION_MOIS } from "../../regles";
import { DocumentAideMemoire, rendreAideMemoirePdf } from "../aide-memoire-pdf";
import { CATALOGUE_FICHES } from "../catalogue";
import {
  BORD_IMPRIMEUR,
  TAILLE_FICHE,
  TAILLE_FICHE_IMPRIMEUR,
  rendreFichePdf,
} from "../fiche-prospect-pdf";
import { textesAideMemoire, textesDeLaFiche } from "../fiches";
import { ficheAideMemoire } from "../fiches/aide-memoire";
import { ficheDirigeants } from "../fiches/dirigeants";
import { ficheSitesWeb } from "../fiches/sites-web";
import { PHRASE_MISSION, PHRASE_STATUT } from "../mention";
import { modeleFiche } from "../modele-fiche";
import type { AideMemoireTextes, FicheTextes } from "../types";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const ID = {
  prenom: "Camille",
  nom: "Durand",
  telephone: "0612345678",
  email: "camille@exemple.test",
};
const PT = 72 / 25.4;
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;

const chaines = (o: object): string[] =>
  Object.values(o).flatMap((v) =>
    typeof v === "string" ? [v] : v && typeof v === "object" ? chaines(v) : [],
  );
const FIXES = new Set(["mise-en-avant", "vedette", "garantie"]);
function toutClient(f: FicheTextes): string {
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
    .filter((x) => !FIXES.has(x))
    .join("\n");
}
const toutAide = (a: AideMemoireTextes): string => chaines(a).join("\n");

const nbPages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
const boite = (b: Buffer): [number, number] => {
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(b.toString("latin1"));
  return [Number(m?.[1]), Number(m?.[2])];
};
function contenu(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      flux.push(inflateSync(Buffer.from(f[1] ?? "", "latin1")).toString("latin1"));
    } catch {
      /* flux binaire : ignoré */
    }
  }
  return flux.join("\n");
}
function pdftotext(b: Buffer, args: string[]): string {
  const dossier = mkdtempSync(join(tmpdir(), "s0-"));
  try {
    writeFileSync(join(dossier, "f.pdf"), b);
    return execFileSync("pdftotext", [...args, join(dossier, "f.pdf"), "-"]).toString();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
const modele = (t: FicheTextes, accord: "f" | "m" = "f") =>
  modeleFiche(t, ID, { palette: "neutre", accord, urlQr: URL_QR });

// Le code seulement : les commentaires du fichier disent justement « pas de QR, pas d'imprimeur ».
const codeSeul = (fichier: string): string =>
  readFileSync(join(__dirname, fichier), "utf8")
    .split("\n")
    .filter((l) => !/^(\/\/|\/\*|\*)/.test(l.trim()))
    .join("\n");
const SRC_AIDE = codeSeul("../aide-memoire-pdf.tsx");
// Le pied et les autres briques que S11 partage avec S17.
const SRC_BRIQUES = codeSeul("../rendu/briques-apporteur.tsx");

const INTERDITS =
  /commission|marge|agent commercial|représentant|freelance|mise en relation|générée par IA|aucun gain garanti|prix ferme|devis ferme|CPF|OPCO|Qualiopi|certifi|financement|Grenoble/i;

/* ───────────────────────── S08 et S09 : fiches client ───────────────────────── */

const CLIENTS = [
  ["dirigeants", ficheDirigeants()],
  ["sites-web", ficheSitesWeb()],
] as const;

describe.each(CLIENTS)("fiche client %s : textes", (_cle, f) => {
  const texte = toutClient(f);
  it("jamais « apporteur d'affaires » ni « indépendant » ; aucun « ! » ; aucun mot interdit", () => {
    expect(texte).not.toMatch(/apporteu|indépendan|independan/i);
    expect(texte).not.toContain("!");
    expect(texte).not.toMatch(INTERDITS);
  });
  it("« Axion-IA.com » en entier, jamais « Axion-IA » seul (hors raison sociale)", () => {
    const sans = texte.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
    expect(sans).not.toMatch(/Axion-IA\b/i);
  });
  it("aucun montant : tout est sur devis, la Journée IA n'est pas citée ici", () => {
    expect(texte).not.toMatch(/€|\beuros?\b|\bHT\b|\bTTC\b/i);
    expect(f.mise?.gauche).toMatch(/^Sur devis/);
  });
  it("appel à l'action : le Diagnostic IA gratuit de 45 minutes, sans engagement", () => {
    for (const mot of ["Diagnostic IA", "gratuit", "45 minutes", "sans engagement"])
      expect(texte).toContain(mot);
  });
  it("chaque paragraphe tient en 40 mots au plus", () => {
    for (const ligne of texte.split("\n"))
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("S08 : fidèle à TEXTES-CLIENTS-CLARTE.md", () => {
  const f = ficheDirigeants();
  it("titre bénéfice d'abord, offre en sous-titre", () => {
    expect(f.hero.surtitre).toBe("L’accompagnement des dirigeants, Axion-IA.com");
    expect(f.hero.avant + f.hero.accent).toBe(
      "Une journée en tête-à-tête pour savoir quoi faire de l’IA",
    );
    expect(f.hero.chapo).toBe(
      "Un expert d’Axion-IA.com passe la journée avec vous, sur vos vrais sujets. Vous repartez avec vos priorités, puis une note écrite sous 7 jours.",
    );
    expect(f.hero.pastilles).toEqual([
      "1 journée de 7 à 8 h",
      "note écrite sous 7 jours",
      "sur site, à distance ou les deux",
    ]);
  });
  it("trois blocs : pour vous, pour un membre clé de votre équipe, pour vos équipes", () => {
    expect(f.cartes.map((c) => c.etiquette)).toEqual([
      "Pour vous",
      "Pour un membre clé de votre équipe",
      "Pour vos équipes",
    ]);
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Une journée rien que pour vous, parfois deux",
      "Secrétariat, comptabilité, vente",
      "Une conférence",
    ]);
    expect(f.cartes[0]?.texte).toBe(
      "Le point sur l’IA dans votre secteur et 5 à 10 actions classées par impact et par urgence, écrites dans votre note.",
    );
  });
  it("jamais « collaborateur clé » ni le jargon retiré (collision de mots, charte)", () => {
    expect(toutClient(f)).not.toMatch(
      /collaborateur clé|cap IA|Vision IA stratégique|leviers|note de cadrage|cahier de prompts/i,
    );
  });
  it("déroulé en 4 étapes, repères, sur devis", () => {
    expect(f.bonus).toContain(
      "1. Diagnostic IA gratuit de 45 minutes. 2. Nous préparons la journée sur votre secteur et votre poste. 3. La journée, 7 à 8 h. 4. Votre note écrite sous 7 jours.",
    );
    expect(f.mise).toEqual({
      gauche: "Sur devis · confidentialité totale",
      droite: "Un seul interlocuteur chez Axion-IA.com",
    });
  });
});

describe("S09 : fidèle à TEXTES-CLIENTS-CLARTE.md", () => {
  const f = ficheSitesWeb();
  it("titre, accroche avec son exemple, pour qui", () => {
    expect(f.hero.avant + f.hero.accent).toBe("Votre site répond à vos clients, jour et nuit");
    expect(f.hero.chapo).toBe(
      "Nous ajoutons à votre site actuel un assistant qui connaît vos pages et vos documents. Sans refaire le site. Exemple : un client demande le soir si un produit existe dans sa taille, l’assistant lui répond.",
    );
    expect(f.hero.pastilles).toEqual([
      "Sites vitrines et boutiques en ligne",
      "Shopify, WooCommerce, PrestaShop, WordPress, Magento ou autre",
    ]);
  });
  it("trois blocs, puis « Comment ça se passe » en trois étapes", () => {
    expect(f.cartes.slice(0, 3).map((c) => c.titre)).toEqual([
      "Il répond aux questions qui reviennent toujours",
      "Vos visiteurs trouvent ce qu’ils cherchent",
      "Chaque visiteur voit ce qui lui correspond",
    ]);
    expect(f.cartes[3]).toMatchObject({
      etiquette: "Comment ça se passe",
      texte:
        "1. Nous étudions votre site. 2. Devis détaillé. 3. Nous installons l’assistant sur votre site.",
    });
  });
  it("preuve : hébergement UE, RGPD, pas d'entraînement tiers, code et base à vous", () => {
    expect(f.bonus).toBe(
      "Hébergement en Union européenne, conforme RGPD. Vos contenus ne servent pas à entraîner de modèle tiers. Le code et la base de connaissance vous appartiennent.",
    );
  });
  it("jamais les intitulés abstraits retirés", () => {
    expect(toutClient(f)).not.toMatch(
      /Recherche qui comprend|Suggestions intelligentes|Parcours personnalisé/i,
    );
  });
});

describe.each(CLIENTS)("PDF client %s", (cle, f) => {
  it("une page, A4 exact (bureau) et 216 × 303 mm (imprimeur)", async () => {
    const bureau = await rendreFichePdf(modele(f), "bureau");
    const imp = await rendreFichePdf(modele(f), "imprimeur");
    for (const b of [bureau, imp]) {
      expect(b.subarray(0, 4).toString()).toBe("%PDF");
      expect(nbPages(b)).toBe(1);
    }
    expect(boite(bureau)[0]).toBeCloseTo(TAILLE_FICHE[0], 1);
    expect(boite(bureau)[1]).toBeCloseTo(TAILLE_FICHE[1], 1);
    expect(boite(imp)[0]).toBeCloseTo(216 * PT, 1);
    expect(boite(imp)[1]).toBeCloseTo(303 * PT, 1);
    expect(cle).toBeTruthy();
  });
  it("aucune taille de texte sous 8 pt ; tout est vectoriel", async () => {
    for (const s of ["bureau", "imprimeur"] as const) {
      const b = await rendreFichePdf(modele(f), s);
      const tailles = [...contenu(b).matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((x) => Number(x[1]));
      expect(Math.min(...tailles)).toBeGreaterThanOrEqual(8);
      expect(contenu(b)).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
    }
  });
  it("le QR encode l'adresse du modèle (correction M), code noir ≥ 22 mm", async () => {
    const espion = vi.spyOn(QRCode, "create");
    try {
      const b = await rendreFichePdf(modele(f), "imprimeur");
      expect(espion).toHaveBeenCalled();
      for (const [url, opts] of espion.mock.calls) {
        expect(url).toBe(URL_QR);
        expect(opts).toMatchObject({ errorCorrectionLevel: "M" });
      }
      expect(
        QRCode.create(URL_QR, { errorCorrectionLevel: "M" }).modules.size * 0.76,
      ).toBeGreaterThanOrEqual(22);
      expect((contenu(b).match(/\nh\nf\n/g) ?? []).length).toBeGreaterThan(60);
    } finally {
      espion.mockRestore();
    }
  });
  it.skipIf(!poppler)(
    "imprimeur : tout mot reste à 8 mm au moins du bord de la page",
    async () => {
      const b = await rendreFichePdf(modele(f), "imprimeur");
      const [W, H] = TAILLE_FICHE_IMPRIMEUR;
      const bord = BORD_IMPRIMEUR * PT - 0.5;
      const mots = [
        ...pdftotext(b, ["-bbox"]).matchAll(
          /xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g,
        ),
      ];
      expect(mots.length).toBeGreaterThan(50);
      for (const [, x0, y0, x1, y1] of mots) {
        expect(Number(x0)).toBeGreaterThanOrEqual(bord);
        expect(Number(y0)).toBeGreaterThanOrEqual(bord);
        expect(Number(x1)).toBeLessThanOrEqual(W - bord);
        expect(Number(y1)).toBeLessThanOrEqual(H - bord);
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "le texte imprimé : mention, statut, mission ; aucun mot interdit",
    async () => {
      const t = pdftotext(await rendreFichePdf(modele(f, "f"), "bureau"), []).replace(/\s+/g, " ");
      expect(t).toContain("Collaboratrice Axion-IA.com");
      expect(t).toContain(PHRASE_STATUT);
      expect(t).toContain(PHRASE_MISSION);
      expect(t).not.toMatch(/apporteu|indépendan|!/i);
      expect(t).not.toMatch(INTERDITS);
    },
    60_000,
  );
});

/* ───────────────────────── S11 : aide-mémoire de l'apporteur ───────────────────────── */

describe("S11 : l'aide-mémoire est POUR L'APPORTEUR SEUL, sortie bureau uniquement", () => {
  const a = ficheAideMemoire("09/12/2026");
  const texte = toutAide(a);

  it("catalogue : « Pour moi », bureau seul ; les fiches clients restent imprimables", () => {
    const s11 = CATALOGUE_FICHES.find((c) => c.id === "S11");
    expect(s11).toMatchObject({
      cle: "aide-memoire",
      categorie: "Pour moi",
      audience: "apporteur",
      sorties: ["bureau"],
    });
    for (const c of CATALOGUE_FICHES.filter((x) => x.audience === "client"))
      expect(c.sorties).toContain("imprimeur");
    expect(textesDeLaFiche("aide-memoire")).toBeNull(); // pas une fiche client : jamais le gabarit client
    expect(textesAideMemoire(new Date("2026-12-09T10:00:00Z")).pied.droite).toBe(
      "Aide-mémoire du 09/12/2026",
    );
  });
  it("le rendu n'a ni sortie imprimeur, ni fond perdu, ni QR, ni identité de personne", () => {
    expect(SRC_AIDE).not.toMatch(/imprimeur|\bFP\b|SECU|QRCode|urlQr|telephone|email/);
    expect(SRC_AIDE + SRC_BRIQUES).not.toMatch(/fontSize: [1-7](?:\.\d+)?[,\s}]/);
    expect(SRC_AIDE + SRC_BRIQUES).not.toMatch(/boxShadow|shadow|dotted|trame|<Pattern/i);
    expect(DocumentAideMemoire.length).toBe(1); // un seul argument : { textes }, pas de `sortie`
  });
  it("une page A4 exacte (210 × 297 mm), polices incorporées, vectoriel, aucun QR généré", async () => {
    const espion = vi.spyOn(QRCode, "create");
    try {
      const b = await rendreAideMemoirePdf(a);
      expect(b.subarray(0, 4).toString()).toBe("%PDF");
      expect(nbPages(b)).toBe(1);
      expect(boite(b)[0]).toBeCloseTo(210 * PT, 1);
      expect(boite(b)[1]).toBeCloseTo(297 * PT, 1);
      const tout = contenu(b);
      expect(tout).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
      expect(tout).toMatch(/\/FontFile[23]?\s/);
      const tailles = [...tout.matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((x) => Number(x[1]));
      expect(Math.min(...tailles)).toBeGreaterThanOrEqual(8);
      expect(espion).not.toHaveBeenCalled();
    } finally {
      espion.mockRestore();
    }
  });
  it.skipIf(!poppler)(
    "tout mot reste dans la page A4, à 2 mm au moins du bord (bureau seul : le pied est collé au bas, comme la maquette)",
    async () => {
      const b = await rendreAideMemoirePdf(a);
      const [W, H] = TAILLE_FICHE;
      const bord = 2 * PT - 0.5;
      const mots = [
        ...pdftotext(b, ["-bbox"]).matchAll(
          /xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g,
        ),
      ];
      expect(mots.length).toBeGreaterThan(80);
      for (const [, x0, y0, x1, y1] of mots) {
        expect(Number(x0)).toBeGreaterThanOrEqual(bord);
        expect(Number(y0)).toBeGreaterThanOrEqual(bord);
        expect(Number(x1)).toBeLessThanOrEqual(W - bord);
        expect(Number(y1)).toBeLessThanOrEqual(H - bord);
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "le PDF porte le texte, sans bloc contact ni mention client",
    async () => {
      const t = pdftotext(await rendreAideMemoirePdf(a), []).replace(/\s+/g, " ");
      expect(t).toContain("Pour vous seul · à ne jamais remettre à un client");
      expect(t).toContain("collaborateur Axion-IA.com");
      expect(t).not.toMatch(
        /Votre contact|Scannez|Collaboratrice Axion-IA\.com\s*Les collaborateurs/,
      );
      expect(t).not.toContain(PHRASE_STATUT);
    },
    60_000,
  );
  it("pied : 9 pt gras au moins, sur fond foncé", () => {
    expect(SRC_BRIQUES).toMatch(
      /const style = \{ fontFamily: F\.sans, fontWeight: GRAS, fontSize: 9, color: C\.papier \}/,
    );
    expect(SRC_BRIQUES).toMatch(/backgroundColor: C\.mocha,\s*alignItems: "center"/);
  });

  describe("textes", () => {
    it("les trois disques, la phrase qui suffit, le mot juste (maquette S11)", () => {
      expect(a.alerte).toBe("Pour vous seul · à ne jamais remettre à un client");
      expect(a.disques).toEqual([
        "Vous en parlez",
        "Vous déclarez l’entreprise",
        "Rendez-vous avec nous",
      ]);
      expect(a.phrase.texte).toBe(
        "« Je connais une équipe qui, en une journée dans votre entreprise, repère ce que l’IA peut vous faire gagner et forme vos équipes. Je vous mets en contact ? »",
      );
      expect(a.nePasDire.liste).toEqual(["Le prix", "La garantie", "Les détails de la mission"]);
      expect(a.motJuste.mot).toBe("collaborateur Axion-IA.com");
    });
    it("aucun « ! », aucun mot interdit, aucun montant ; « Axion-IA.com » en entier", () => {
      expect(texte).not.toContain("!");
      expect(texte).not.toMatch(INTERDITS);
      expect(texte).not.toMatch(/€|\beuros?\b|\bHT\b/i);
      const sans = texte.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
      expect(sans).not.toMatch(/Axion-IA\b/i);
    });
    it("chaque paragraphe tient en 40 mots au plus", () => {
      for (const ligne of texte.split("\n"))
        expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
    });
  });

  describe("le parcours dit ce que fait le CODE", () => {
    it("étape 1 : l'intitulé du formulaire, le SIRET à 14 chiffres, le nom pré-rempli, la personne, la date", () => {
      const p = a.parcours.pas[0]!;
      expect(p.titre).toBe(`Dans votre espace, « ${T.titre} ».`);
      expect(T.siret).toContain("14 chiffres");
      expect(p.texte).toContain("**numéro SIRET** de l’établissement visité (14 chiffres)");
      expect(p.texte).toContain("le nom de l’entreprise se remplit tout seul");
      expect(p.texte).toContain("la personne rencontrée (nom, fonction, e-mail, téléphone)");
      expect(p.texte).toContain("la date du contact");
      expect(T.dateContact).toBe("Date du contact");
    });
    it("durées lues dans le code : réservation 60 jours, protection 6 mois (jamais écrites à la main)", () => {
      expect(RESERVATION_PROVISOIRE_JOURS).toBe(60);
      expect(PROTECTION_MOIS).toBe(6);
      expect(a.parcours.pas[1]!.titre).toBe(
        `L’entreprise vous est gardée ${RESERVATION_PROVISOIRE_JOURS} jours.`,
      );
      expect(a.parcours.pas[2]!.texte).toContain(
        `**pris dans ces ${RESERVATION_PROVISOIRE_JOURS} jours**`,
      );
      expect(a.parcours.pas[2]!.texte).toContain(`pour ${PROTECTION_MOIS} mois`);
    });
    it("trois pas comme la maquette : déclaration, réservation, rendez-vous (pris dans les 60 jours, il peut avoir lieu après)", () => {
      expect(a.parcours.pas).toHaveLength(3);
      const p3 = a.parcours.pas[2]!;
      expect(p3.titre).toBe("Un rendez-vous avec nous.");
      expect(p3.texte).toContain("il peut avoir lieu après");
      // Le code ne limite pas le rendez-vous à la visio (contrat : visio, téléphone ou en personne) : le mot « visio »
      // de la maquette n'est pas repris.
      expect(texte).not.toMatch(/visio/i);
    });
    it("le suivi : la rubrique « Vos déclarations » de l'espace", () => {
      expect(a.parcours.astuces).toHaveLength(1);
      expect(a.parcours.astuces[0]).toContain(`« ${T.listeTitre} »`);
    });
    it("ne promet rien que le code ne fait pas : ni délai, ni résultat, ni commission", () => {
      expect(texte).not.toMatch(
        /garanti(?!e)|sous \d+ (heures|jours)|vous gagnez|commission|rémun/i,
      );
    });
  });
});
