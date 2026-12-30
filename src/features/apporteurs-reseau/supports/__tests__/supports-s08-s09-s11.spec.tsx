// @vitest-environment node
// Lot « supports 4 » : S08 (dirigeants) = fiche CLIENT, S09 (sites web) fusionnée dans S07 le 11/12/2026 ; S11 = aide-mémoire de l'APPORTEUR SEUL
// (bureau uniquement, jamais dans le pack imprimeur). Ces tests rougissent si on casse le code : textes fidèles à
// `TEXTES-CLIENTS-CLARTE.md`, géométrie (MediaBox, 5,5 mm du bord), mots interdits, QR, valeurs lues dans le code.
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
import { exigerPagesMm, exigerPolicesIncorporees } from "./pdf-imprimeur-controles";
import { DocumentAideMemoire, rendreAideMemoirePdf } from "../aide-memoire-pdf";
import { CATALOGUE_FICHES, CLES_REMPLACEES } from "../catalogue";
import { TAILLE_FICHE, rendreFichePdf } from "../fiche-prospect-pdf";
import { modeleFiche } from "../modele-fiche";
import { textesAideMemoire, textesDeLaFiche } from "../fiches";
import { ficheMiseEnPlace } from "../fiches/mise-en-place";
import { ficheAideMemoire } from "../fiches/aide-memoire";
import { MAQUETTE_DIRIGEANTS, ficheDirigeants } from "../fiches/dirigeants";
import { PHRASE_STATUT } from "../mention";
import type { AideMemoireTextes, FicheTextes } from "../types";

const PT = 72 / 25.4;
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;

const chaines = (o: object): string[] =>
  Object.values(o).flatMap((v) =>
    typeof v === "string" ? [v] : v && typeof v === "object" ? chaines(v) : [],
  );
const FIXES = new Set(["mise-en-avant", "vedette", "garantie"]);
function toutClient(f: FicheTextes, extra: object = {}): string {
  return [
    ...chaines(extra),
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

const CLIENTS = [["dirigeants", ficheDirigeants(), MAQUETTE_DIRIGEANTS]] as const;

describe.each(CLIENTS)("fiche client %s : textes", (_cle, f, maquette) => {
  const texte = toutClient(f, maquette);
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
    expect(f.hero.surtitre).toMatch(/^Sur devis/);
  });
  it("chaque paragraphe tient en 40 mots au plus", () => {
    for (const ligne of texte.split("\n"))
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("S08 : fidèle à la maquette validée par Will (S08-dirigeants)", () => {
  const f = ficheDirigeants();
  it("titre « Votre cap IA, en tête-à-tête », pastille « Sur devis », accroche", () => {
    expect(f.hero.surtitre).toBe("Sur devis · partout en France");
    expect(f.hero.avant + f.hero.accent).toBe("Votre cap IA, en tête-à-tête");
    expect(f.hero.chapo).toBe(
      "Une journée avec un expert d’Axion-IA.com, sur vos vrais sujets, pour décider avec clarté.",
    );
  });
  it("quatre tuiles : coaching dirigeant, vision IA stratégique, coaching d'un collaborateur clé, conférence", () => {
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Coaching dirigeant",
      "Vision IA stratégique",
      "Coaching d’un collaborateur clé",
      "Conférence",
    ]);
    expect(f.cartes[0]?.texte).toBe(
      "Une journée, parfois deux, rien que pour vous. Vous repartez avec une note de cadrage écrite.",
    );
    expect(MAQUETTE_DIRIGEANTS.titreTuiles).toEqual({
      avant: "Quatre façons de ",
      accent: "commencer",
    });
  });
  it("déroulé en 4 étapes dont l’échange avec l’équipe, trois repères, sur devis", () => {
    expect(MAQUETTE_DIRIGEANTS.etapes).toEqual([
      "Préparation sur votre poste",
      "Un échange gratuit avec l’équipe",
      "Journée de 7 à 8 h",
      "Livrable écrit",
    ]);
    expect(MAQUETTE_DIRIGEANTS.pastilles).toEqual([
      "Sur site, à distance ou mixte",
      "Une équipe avec vous",
      "Vos dossiers restent chez vous",
    ]);
    expect(f.hero.surtitre).toMatch(/^Sur devis/);
  });
});

describe("S09 fusionnée dans S07 (11/12/2026) : l'utile du site web y est repris", () => {
  const f = ficheMiseEnPlace();
  it("l'assistant du site, les plateformes, l'hébergement UE et le RGPD", () => {
    const t = toutClient(f);
    expect(t).toContain("Un assistant sur votre site");
    expect(t).toContain("sans refaire le site");
    expect(t).toContain("Shopify, WooCommerce, PrestaShop, WordPress, Magento ou autre");
    expect(f.bonus).toContain("Hébergement en Union européenne, conforme RGPD");
    expect(t).not.toMatch(INTERDITS);
    expect(t).not.toMatch(/€|\beuros?\b/i);
  });
  it("aucune carte en double : six tuiles aux titres tous différents", () => {
    const titres = f.cartes.map((c) => c.titre);
    expect(titres).toHaveLength(6);
    expect(new Set(titres).size).toBe(6);
  });
  it("la clé « sites-web » n'existe plus comme fiche : elle renvoie vers « mise-en-place »", () => {
    expect(textesDeLaFiche("sites-web")).toBeNull();
    expect(CLES_REMPLACEES["sites-web"]).toBe("mise-en-place");
  });
});

/* ───────────────────────── S11 : aide-mémoire de l'apporteur ───────────────────────── */

describe("S11 : l'aide-mémoire est POUR L'APPORTEUR SEUL, sortie bureau uniquement", () => {
  const a = ficheAideMemoire("09/12/2026", "rendez_vous");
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
      exigerPolicesIncorporees(b);
      exigerPagesMm(b, [210, 297], 1);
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
      expect(t).toContain("apporteur d’affaires indépendant");
      expect(t).not.toContain("aucun autre");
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
      expect(a.nePasDire.liste).toEqual([
        "Le prix",
        "Le remboursement",
        "Les détails de la mission",
      ]);
      expect(a.motJuste.mot).toBe("apporteur d’affaires indépendant");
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
    it("le suivi : le nom réel du menu, « Mes entreprises »", () => {
      expect(a.parcours.astuces).toHaveLength(1);
      expect(a.parcours.astuces[0]).toContain("rubrique « Mes entreprises »");
    });
    it("ne promet rien que le code ne fait pas : ni délai, ni résultat, ni commission", () => {
      expect(texte).not.toMatch(
        /garanti(?!e)|sous \d+ (heures|jours)|vous gagnez|commission|rémun/i,
      );
    });
  });
});

describe("toutes les fiches du catalogue : polices incorporées et format exact, dans chaque sortie servie", () => {
  const FICHES = CATALOGUE_FICHES.filter((f) => textesDeLaFiche(f.cle) !== null);
  it("le catalogue compte des fiches à rendre, dont des sorties imprimeur", () => {
    expect(FICHES.length).toBeGreaterThanOrEqual(7);
    expect(FICHES.some((f) => f.sorties.includes("imprimeur"))).toBe(true);
  });
  it.each(FICHES.map((f) => [f.cle, f] as const))(
    "fiche %s",
    async (_cle, f) => {
      const textes = textesDeLaFiche(f.cle);
      if (!textes) throw new Error("fiche sans textes");
      const A5 = textes.format === "A5";
      const mm = {
        bureau: A5 ? [148, 210] : [210, 297],
        imprimeur: A5 ? [151, 213] : [213, 300],
      } as const;
      expect(f.sorties.length).toBeGreaterThan(0);
      for (const sortie of f.sorties) {
        const b = await rendreFichePdf(
          modeleFiche(
            textes,
            { prenom: "Lea", nom: "Marchand", telephone: "0612345678", email: "lea@exemple.test" },
            { palette: "collaboratrice", accord: "f", urlQr: "https://axion-ia.com/c/abcdefghjk" },
          ),
          sortie,
        );
        exigerPolicesIncorporees(b);
        exigerPagesMm(b, [...mm[sortie]] as [number, number], 1);
      }
    },
    60_000,
  );
});
