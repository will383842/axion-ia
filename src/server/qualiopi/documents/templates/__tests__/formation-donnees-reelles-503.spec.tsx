// @vitest-environment node

/**
 * REFONTE-503 : les cinq pièces rendues avec des valeurs au format réel (lien de visioconférence
 * long, intitulé de 120 caractères, nom composé, numéro à six chiffres, adresse sur deux lignes,
 * douze compétences). On relit le PDF : rien ne sort de la page, aucun texte n'en recouvre un
 * autre, et le titre comme le numéro tiennent dans le bandeau.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { ConvocationPdf } from "../convocation";
import { GrilleEvaluationPdf } from "../grille-evaluation";
import { LivretAccueilPdf } from "../livret-accueil";
import { ProgrammeFormationPdf } from "../programme-formation";
import { SatisfactionPdf } from "../satisfaction";
import { SatisfactionRempliePdf } from "../satisfaction-remplie";
import { CAS_493, element493, type Cas493, type Piece493 } from "./formation-cas-493.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const NUMERO = "AXI-DOC-2026-000123";
const INTITULE_120 =
  "Automatiser les tâches administratives et commerciales avec l'intelligence artificielle générative dans une petite société";
const NOM = "Marie-Christine Le Goff de La Rochebrochard-Villeneuve";
const ADRESSE =
  "Bâtiment B, Zone d'activités des Grandes Terres\n1250 avenue de la Libération, 69400 Villefranche-sur-Saône";
const LIEN =
  "https://teams.microsoft.com/l/meetup-join/19%3ameeting_NWQ2ZjU4YzAtZWE1Ni00ZGM3LWI5NzktMjE1ZmQ1YzQ3ZmRi%40thread.v2/0?context=%7b%22Tid%22%3a%2272f988bf-86f1%22%7d";

const identiteReelle = (c: Cas493): Cas493["identite"] => ({
  ...c.identite,
  adresseSiege: ADRESSE,
  adresseExercice: ADRESSE,
  referentHandicapNom: NOM,
});

const base = (piece: Piece493, nom: string): Cas493 =>
  CAS_493.find((c) => c.piece === piece && c.nom === nom)!;

const reel = (
  piece: Piece493,
  depuis: string,
  nom: string,
  data: Record<string, unknown>,
): Cas493 => {
  const c = base(piece, depuis);
  return { piece, nom: `reel-${nom}`, data: { ...c.data, ...data }, identite: identiteReelle(c) };
};

const commun = {
  numero: NUMERO,
  intituleFormation: INTITULE_120,
  nomStagiaire: NOM,
};

const competences = Array.from({ length: 12 }, (_, i) => ({
  libelle: `Compétence ${i + 1} : ${INTITULE_120}`,
  note: (i % 3) + 1,
  observations: "Acquis avec un accompagnement, à consolider sur des cas réels.",
}));

const CAS: readonly Cas493[] = [
  reel("convocation", "presentiel", "presentiel", { ...commun, lieu: ADRESSE, entreprise: NOM }),
  reel("convocation", "distanciel", "distanciel", { ...commun, lienVisio: LIEN }),
  reel("livret", "v2", "v2", {
    numero: NUMERO,
    contactPedagogique: {
      nomPrenom: NOM,
      email: "marie-christine.le-goff-de-la-rochebrochard@axion-ia.com",
      telephone: "+33 4 00 00 00 00",
    },
    contactAdministratif: {
      nomPrenom: NOM,
      email: "marie-christine.le-goff-de-la-rochebrochard@axion-ia.com",
    },
  }),
  reel("programme", "complet", "complet", { numero: NUMERO, intitule: INTITULE_120 }),
  reel("satisfaction", "vierge", "vierge", commun),
  reel("satisfaction-remplie", "chaud", "chaud", { ...commun, reference: "SAT-2026-000123" }),
  reel("satisfaction-remplie", "saisie-organisme", "saisie-organisme", {
    ...commun,
    reference: "SAT-2026-000123",
  }),
  reel("grille", "notee", "douze", { ...commun, competences }),
];

const GABARITS: Record<Piece493, unknown> = {
  convocation: ConvocationPdf,
  programme: ProgrammeFormationPdf,
  livret: LivretAccueilPdf,
  satisfaction: SatisfactionPdf,
  "satisfaction-remplie": SatisfactionRempliePdf,
  grille: GrilleEvaluationPdf,
};

interface Boite {
  texte: string;
  page: number;
  x0: number;
  x1: number;
  /** Ligne de base, depuis le HAUT de la page. */
  base: number;
  corps: number;
}

async function boites(pdf: Buffer): Promise<{ boites: Boite[]; largeur: number; hauteur: number }> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const out: Boite[] = [];
  let largeur = 0;
  let hauteur = 0;
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    [, , largeur, hauteur] = page.view as [number, number, number, number];
    for (const item of (await page.getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;
      const [a, b, , , e, f] = item.transform as number[];
      // Filigranes (COPIE, SPÉCIMEN) : inclinés, ils recouvrent exprès.
      if (Math.abs(b!) > 0.01) continue;
      out.push({
        texte: item.str,
        page: p,
        x0: e!,
        x1: e! + item.width,
        base: hauteur - f!,
        corps: Math.abs(a!),
      });
    }
  }
  return { boites: out, largeur, hauteur };
}

/** Des chiffres n'ont pas de jambage (cachet « 14 » au-dessus de « heures »). */
const jambage = (t: Boite): number => (/^\d+$/.test(t.texte) ? 0 : 0.2);

/** Deux textes se recouvrent : boîtes d'encre (0,72 au-dessus, 0,2 sous la ligne de base). */
function recouvre(a: Boite, b: Boite): boolean {
  if (a.page !== b.page) return false;
  const l = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h =
    Math.min(a.base + jambage(a) * a.corps, b.base + jambage(b) * b.corps) -
    Math.max(a.base - 0.72 * a.corps, b.base - 0.72 * b.corps);
  return l > 1 && h > 1;
}

const rendre = async (c: Cas493): Promise<Buffer> => {
  const pdf = await renderToBuffer(element493(GABARITS[c.piece], c) as never);
  const sortie = process.env["SORTIE_PDF"];
  if (sortie) {
    mkdirSync(sortie, { recursive: true });
    writeFileSync(join(sortie, `${c.piece}-${c.nom}.pdf`), pdf);
  }
  return pdf;
};

/** Hauteur réellement dessinée du bandeau brique : le plus haut tracé pleine largeur, page 1. */
async function hauteurDuBrique(pdf: Buffer): Promise<number> {
  const { OPS } = await getResolvedPDFJS();
  const page = await (await getDocumentProxy(new Uint8Array(pdf))).getPage(1);
  const { fnArray, argsArray } = await page.getOperatorList();
  let hauteur = 0;
  fnArray.forEach((op, i) => {
    if (op !== OPS.constructPath) return;
    const mm = (argsArray[i] as unknown[])[2] as ArrayLike<number> | null;
    if (!mm) return;
    const l = mm[2]! - mm[0]!;
    const h = mm[3]! - mm[1]!;
    // Pleine largeur ; la page entière (842 pt) et l'en-tête réduit (71 pt) sont écartés.
    if (Math.abs(l - 595.3) < 1 && h > 100 && h < 500) hauteur = Math.max(hauteur, h);
  });
  return hauteur;
}

describe("REFONTE-503 : valeurs au format réel", () => {
  it("l'intitulé d'essai fait bien 120 caractères", () => {
    expect(INTITULE_120.length).toBeGreaterThanOrEqual(120);
  });

  for (const cas of CAS) {
    it(`${cas.piece} ${cas.nom} : rien ne sort de la page ni ne se recouvre`, async () => {
      const { boites: b, largeur, hauteur } = await boites(await rendre(cas));
      expect(b.length).toBeGreaterThan(20);
      const dehors = b.filter(
        (t) => t.x0 < 0 || t.x1 > largeur - 10 || t.base > hauteur - 5 || t.base - t.corps < 0,
      );
      expect(dehors.map((t) => `p${t.page} ${t.texte}`)).toEqual([]);
      const collisions: string[] = [];
      for (let i = 0; i < b.length; i += 1) {
        for (let j = i + 1; j < b.length; j += 1) {
          if (recouvre(b[i]!, b[j]!)) {
            collisions.push(`p${b[i]!.page} « ${b[i]!.texte} » × « ${b[j]!.texte} »`);
          }
        }
      }
      expect(collisions).toEqual([]);
    }, 60_000);
  }

  it("douze compétences : chaque note reste sur la page de son libellé", async () => {
    const { boites: b } = await boites(await rendre(CAS.find((c) => c.nom === "reel-douze")!));
    const pages = (motif: RegExp) => b.filter((t) => motif.test(t.texte)).map((t) => t.page);
    const libelles = pages(/^Compétence \d+ :/);
    expect(libelles).toHaveLength(12);
    // « 1 — Non acquis », « 2 — En cours », « 3 — Acquis » : une note par ligne, dans l'ordre.
    expect(pages(/^[123] — /)).toEqual(libelles);
  }, 60_000);

  it("le slogan se coupe après « entreprise. »", async () => {
    for (const cas of CAS) {
      const { boites: b } = await boites(await rendre(cas));
      const p1 = b.filter((t) => t.page === 1).map((t) => t.texte);
      expect(p1, cas.piece).toContain("Nous transformons votre entreprise.");
      expect(p1, cas.piece).toContain("L’IA est le moyen.");
    }
  }, 60_000);
});

describe("REFONTE-503 : le bandeau contient le titre et le numéro", () => {
  // Les cas courts aussi : c'est « N° SAT-ABC123 » qui était coupé.
  // Le livret a une couverture pleine page, sans bandeau.
  const tous = [...CAS, ...CAS_493].filter((c) => c.piece !== "livret");
  for (const cas of tous) {
    it(`${cas.piece} ${cas.nom}`, async () => {
      const pdf = await rendre(cas);
      const { boites: b } = await boites(pdf);
      const brique = await hauteurDuBrique(pdf);
      expect(brique, "bandeau").toBeGreaterThan(150);
      const numero = String(cas.data["reference"] ?? cas.data["numero"]);
      const n = b.find((t) => t.page === 1 && t.texte.includes(numero) && t.corps === 10);
      expect(n, "numéro du bandeau").toBeDefined();
      // Le numéro est entièrement dans le brique, jambages compris.
      expect(n!.base + 0.25 * n!.corps).toBeLessThanOrEqual(brique);
    }, 60_000);
  }
});
