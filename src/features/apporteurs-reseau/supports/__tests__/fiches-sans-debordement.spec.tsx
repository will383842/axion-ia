// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ESPACE_MIN, budgetFiche } from "../fiche-budget";
import { nbLignes, tailleGrand } from "../fiche-mesure";
import { rendreFichePdf, theme, typo } from "../fiche-prospect-pdf";
import { textesDeLaFiche } from "../fiches";
import { fichePaiement } from "../fiches/paiement";
import { modeleFiche } from "../modele-fiche";

/**
 * Aucun texte ne déborde de son cadre, n'est tronqué ni ne se superpose, sur les huit fiches. Deux filets :
 *   1. le BUDGET de hauteur, calculé sur les textes (fiche-budget.ts) : ce que la page doit contenir tient dans
 *      297 mm avec un espace régulier d'au moins `ESPACE_MIN` entre les blocs ;
 *   2. le RENDU réel (poppler) : aucun mot ne recouvre un autre mot, aucun mot ne sort de la page.
 */

const A4 = [
  "services",
  "formation",
  "audit",
  "dirigeants",
  "mise-en-place",
  "loi-ia",
  "paiement",
  // La même fiche, pour un contrat « au 10 du mois qui suit ».
  "paiement-au-dix",
] as const;
const TOUTES = [...A4, "prochaine-etape"] as const;
const PT = 72 / 25.4;
const ID = { prenom: "Léa", nom: "Roux", telephone: "0612345678", email: "lea@exemple.test" };
const LONG = {
  prenom: "Marie-Charlotte",
  nom: "de Villeneuve-Montmorency",
  telephone: "0612345678",
  email: "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test",
};
const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;

const modele = (cle: string, identite = ID) => {
  const t = cle === "paiement-au-dix" ? fichePaiement(true) : textesDeLaFiche(cle);
  if (!t) throw new Error(`fiche inconnue : ${cle}`);
  return modeleFiche(t, identite, { palette: "neutre", accord: "f", urlQr: URL_QR });
};

describe("budget de hauteur : chaque fiche A4 tient dans la page avec des espaces réguliers", () => {
  for (const cle of A4)
    it(`${cle} : espace ≥ ${ESPACE_MIN} mm entre les blocs (hauteur restante ≥ 0)`, () => {
      const m = modele(cle);
      const b = budgetFiche(m.textes, theme(m), m.phraseQr);
      expect(b.libre).toBeGreaterThanOrEqual(0);
      // Les deux fiches les plus denses (Loi IA : sept blocs ; Mise en place : cinq paragraphes) gardent 1,2 mm
      // entre blocs au minimum ; les autres, ESPACE_MIN.
      const plancher = cle === "loi-ia" || cle === "mise-en-place" ? 1.2 : ESPACE_MIN;
      expect(b.espace).toBeGreaterThanOrEqual(plancher);
    });
});

describe("mesure des textes", () => {
  it("nbLignes : un texte court tient sur une ligne, un long passe à la ligne, \\n compte", () => {
    expect(nbLignes("Sur devis", 40, 10.5, "gras")).toBe(1);
    expect(nbLignes("mot ".repeat(60), 50, 10.5)).toBeGreaterThan(3);
    expect(nbLignes("a\nb\nc", 80, 10.5)).toBe(3);
  });
  it("tailleGrand : « Sur devis » et « Rapport » tiennent sur UNE ligne dans la colonne", () => {
    for (const grand of ["Sur devis", "Rapport", "Gratuit", "1 jour"]) {
      const corps = tailleGrand(grand, 36);
      expect(corps).toBeGreaterThanOrEqual(18);
      expect(corps).toBeLessThanOrEqual(26);
      expect((grand.length * corps * 0.58) / PT).toBeLessThanOrEqual(36);
    }
  });
  it("typo : jamais de ponctuation en début de ligne, jamais un mot seul en dernière ligne", () => {
    expect(typo("précis : à distance")).toBe("précis\u00a0: à distance");
    expect(typo("« Il faut. »")).toBe("«\u00a0Il faut.\u00a0»");
    expect(typo("1 490 € HT")).toBe("1\u00a0490\u00a0€\u00a0HT");
    expect(typo("Une phrase assez longue pour finir sur deux mots")).toContain("deux\u00a0mots");
    expect(typo("Sur devis")).toBe("Sur devis");
  });
});

describe("corps minimal : aucun texte imprimé sous 8,5 pt", () => {
  it("aucun fontSize inférieur à 8,5 dans le code de rendu des fiches", () => {
    const dossier = join(__dirname, "..");
    const fichiers = [
      "fiche-pdf-primitives.tsx",
      "fiche-prospect-pdf.tsx",
      ...readdirSync(join(dossier, "rendu"))
        .filter((f) => f.endsWith(".tsx"))
        .map((f) => `rendu/${f}`),
    ];
    for (const f of fichiers) {
      const src = readFileSync(join(dossier, f), "utf8");
      for (const m of src.matchAll(/fontSize:\s*([\d.]+)/g)) {
        expect(Number(m[1]), `${f} : fontSize ${m[1]}`).toBeGreaterThanOrEqual(8.5);
      }
    }
  });
});

interface Mot {
  texte: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function mots(pdf: Buffer): { mots: Mot[]; largeur: number; hauteur: number } {
  const dossier = mkdtempSync(join(tmpdir(), "fiche-debord-"));
  try {
    writeFileSync(join(dossier, "f.pdf"), pdf);
    const sortie = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
    const page = /<page width="([\d.]+)" height="([\d.]+)"/.exec(sortie);
    const liste = [
      ...sortie.matchAll(
        /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
      ),
    ].map((m) => ({
      x0: Number(m[1]),
      y0: Number(m[2]),
      x1: Number(m[3]),
      y1: Number(m[4]),
      texte: m[5] ?? "",
    }));
    return { mots: liste, largeur: Number(page?.[1]), hauteur: Number(page?.[2]) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/**
 * Surface de recouvrement (pt²) des CORPS de deux mots : on garde la bande centrale (60 %) de la hauteur de
 * chaque boîte, car les boîtes de poppler comprennent les hampes, et deux lignes de titre à interligne serré
 * (1,04) s'y touchent sans que rien ne se superpose.
 */
function recouvrement(a: Mot, b: Mot): number {
  const bande = (m: Mot): [number, number] => {
    const h = m.y1 - m.y0;
    return [m.y0 + 0.2 * h, m.y1 - 0.2 * h];
  };
  const [ya0, ya1] = bande(a);
  const [yb0, yb1] = bande(b);
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(ya1, yb1) - Math.max(ya0, yb0);
  return w > 0 && h > 0 ? w * h : 0;
}

describe("rendu réel : aucun mot n'en recouvre un autre, aucun mot ne sort de la page", () => {
  for (const cle of TOUTES)
    for (const [nom, id] of [
      ["nom court", ID],
      ["nom et e-mail très longs", LONG],
    ] as const)
      it.skipIf(!poppler)(
        `${cle} · ${nom}`,
        async () => {
          const { mots: liste, largeur, hauteur } = mots(await rendreFichePdf(modele(cle, id)));
          expect(liste.length).toBeGreaterThan(40);
          // Marge de 8 mm (zone de sécurité de l'imprimeur) moins une tolérance de 1 mm.
          const bord = 7 * PT;
          for (const m of liste) {
            expect(m.x0, `« ${m.texte} » à gauche`).toBeGreaterThanOrEqual(bord - 1);
            expect(m.x1, `« ${m.texte} » à droite`).toBeLessThanOrEqual(largeur - bord + 1);
            expect(m.y1, `« ${m.texte} » en bas`).toBeLessThanOrEqual(hauteur);
          }
          for (let i = 0; i < liste.length; i++)
            for (let j = i + 1; j < liste.length; j++) {
              const a = liste[i]!;
              const b = liste[j]!;
              const petit = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
              // Plus de 8 % du plus petit mot recouvert : deux textes se superposent.
              expect(
                recouvrement(a, b) / petit,
                `« ${a.texte} » recouvre « ${b.texte} »`,
              ).toBeLessThan(0.08);
            }
        },
        60_000,
      );
});

describe("lisibilité des fiches imprimées (relevé Vistaprint du 16/12/2026)", () => {
  const SURE = 5; // mm entre tout texte et le bord FINI (fond perdu de 1,5 mm déduit)
  // Le paiement (S17) est pour l'apporteur seul : jamais chez l'imprimeur, A4 exact, sans fond perdu.
  for (const cle of TOUTES.filter((c) => !c.startsWith("paiement")))
    for (const [nom, id] of [
      ["nom court", ID],
      ["nom et e-mail très longs", LONG],
    ] as const)
      it.skipIf(!poppler)(
        `${cle} · ${nom} : tout texte à ${SURE} mm au moins du bord fini`,
        async () => {
          const {
            mots: liste,
            largeur,
            hauteur,
          } = mots(await rendreFichePdf(modele(cle, id), "imprimeur"));
          const fp = 1.5 * PT;
          const s = SURE * PT;
          for (const m of liste) {
            expect(m.x0 - fp, `« ${m.texte} » à gauche`).toBeGreaterThanOrEqual(s);
            expect(largeur - fp - m.x1, `« ${m.texte} » à droite`).toBeGreaterThanOrEqual(s);
            expect(m.y0 - fp, `« ${m.texte} » en haut`).toBeGreaterThanOrEqual(s);
            expect(hauteur - fp - m.y1, `« ${m.texte} » en bas`).toBeGreaterThanOrEqual(s);
          }
        },
        60_000,
      );

  it.skipIf(!poppler)(
    "services : les trois pastilles du hero s'arrêtent avant l'arche « IA » (rien n'est coupé)",
    async () => {
      const { mots: liste } = mots(await rendreFichePdf(modele("services", LONG)));
      const arche = (210 - 14 - 42) * PT;
      const dernier = liste.find((m) => m.texte === "engagement");
      expect(dernier, "« Sans engagement » absent").toBeDefined();
      expect(dernier!.x1).toBeLessThanOrEqual(arche - 2 * PT);
    },
    60_000,
  );
});
