// @vitest-environment node

/**
 * REFONTE-506 : chaque champ libre des pièces au dessin « formation » porté à 3 000 puis 6 000
 * signes. Aucun texte n'en recouvre un autre, rien ne sort de la page, aucun bloc insécable n'est
 * plus haut que la page. Données FICTIVES.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { SEUIL_INSECABLE } from "../../charte/v3/formation";
import { ConvocationPdf } from "../convocation";
import { GrilleEvaluationPdf } from "../grille-evaluation";
import { LivretAccueilPdf } from "../livret-accueil";
import { ProgrammeFormationPdf } from "../programme-formation";
import { SatisfactionPdf } from "../satisfaction";
import { SatisfactionRempliePdf } from "../satisfaction-remplie";
import { CAS_493, element493, type Cas493, type Piece493 } from "./formation-cas-493.spec-util";
import { collisions, horsPage, relire } from "./pdf-boites-506.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const GABARITS: Record<Piece493, unknown> = {
  convocation: ConvocationPdf,
  programme: ProgrammeFormationPdf,
  livret: LivretAccueilPdf,
  satisfaction: SatisfactionPdf,
  "satisfaction-remplie": SatisfactionRempliePdf,
  grille: GrilleEvaluationPdf,
};

const texte = (n: number): string =>
  "Chaque participant travaille sur ses propres dossiers et vérifie le résultat obtenu. "
    .repeat(Math.ceil(n / 85))
    .slice(0, n);

/** Ce qui n'est pas un texte libre : numéros, dates, codes, identifiants. */
const FIXES =
  /^(numero|reference|moment|typeEvaluation|financement|versionTexte|date|debut|fin|reponduLe|tireeLe)/i;

/** Les champs de l'organisme qu'une pièce imprime dans son corps. */
const CHAMPS_IDENTITE = ["referentHandicapNom", "representantLegalNom"] as const;

type Chemin = Array<string | number>;

/** Chemins des textes libres ; dans une liste, le premier élément suffit. */
function chemins(valeur: unknown, ici: Chemin = []): Chemin[] {
  if (typeof valeur === "string") return [ici];
  if (Array.isArray(valeur)) return valeur.length ? chemins(valeur[0], [...ici, 0]) : [];
  if (valeur === null || typeof valeur !== "object") return [];
  return Object.entries(valeur).flatMap(([k, v]) => (FIXES.test(k) ? [] : chemins(v, [...ici, k])));
}

function remplacer(objet: unknown, chemin: Chemin, valeur: string): unknown {
  if (chemin.length === 0) return valeur;
  const [tete, ...reste] = chemin;
  const copie = (Array.isArray(objet) ? [...objet] : { ...(objet as object) }) as Record<
    string | number,
    unknown
  >;
  copie[tete!] = remplacer(copie[tete!], reste, valeur);
  return copie;
}

/** Le cas le plus riche de chaque pièce, complété des champs facultatifs. */
const BASES: ReadonlyArray<[Piece493, string, Record<string, unknown>]> = [
  ["convocation", "presentiel", { salle: "Salle 2", accesSite: "Entrée par la cour." }],
  ["convocation", "distanciel", { lienVisio: "https://exemple.invalid/reunion" }],
  ["programme", "complet", {}],
  ["livret", "v2", {}],
  ["satisfaction", "vierge", { nomStagiaire: "Claire Fontaine" }],
  [
    "satisfaction-remplie",
    "chaud",
    { objectifsAtteints: "Oui", pointsForts: "Atelier", axesAmelioration: "Rien" },
  ],
  ["grille", "notee", {}],
];

async function defauts(c: Cas493, nom: string): Promise<string[]> {
  const alertes = vi.spyOn(console, "warn").mockImplementation(() => {});
  const pdf = await renderToBuffer(element493(GABARITS[c.piece], c) as never);
  const tropHaut = alertes.mock.calls.filter((a) => a.join(" ").includes("can't wrap")).length;
  alertes.mockRestore();
  const sortie = process.env["SORTIE_PDF"];
  if (sortie) {
    mkdirSync(sortie, { recursive: true });
    writeFileSync(join(sortie, `${nom}.pdf`), pdf);
  }
  const lu = await relire(pdf);
  const recouverts = collisions(lu);
  const dehors = horsPage(lu);
  return [
    ...(tropHaut ? [`${tropHaut} bloc(s) insécable(s) plus haut(s) que la page`] : []),
    ...(recouverts.length ? [`${recouverts.length} recouvrements, ${recouverts[0]}`] : []),
    ...(dehors.length ? [`${dehors.length} mots hors page`] : []),
  ];
}

for (const [piece, depuis, ajouts] of BASES) {
  const base = CAS_493.find((c) => c.piece === piece && c.nom === depuis)!;
  const data = { ...base.data, ...ajouts };
  describe(`REFONTE-506 : textes longs, ${piece} ${depuis}`, () => {
    // Au seuil, avec marge (un quart au-dessus), puis bien au-delà.
    for (const n of [SEUIL_INSECABLE, SEUIL_INSECABLE * 1.25, 3000, 6000]) {
      for (const chemin of chemins(data)) {
        const nom = `${piece}-${depuis}-${chemin.join(".")}-${n}`;
        it(`${chemin.join(".")} à ${n} signes`, async () => {
          const c = { ...base, data: remplacer(data, chemin, texte(n)) as Cas493["data"] };
          expect(await defauts(c, nom)).toEqual([]);
        }, 60_000);
      }
      for (const champ of CHAMPS_IDENTITE) {
        it(`organisme.${champ} à ${n} signes`, async () => {
          const c = { ...base, data, identite: { ...base.identite, [champ]: texte(n) } };
          expect(await defauts(c, `${piece}-${depuis}-${champ}-${n}`)).toEqual([]);
        }, 60_000);
      }
    }
  });
}
