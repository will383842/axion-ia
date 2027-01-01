// @vitest-environment node
// TrimBox et BleedBox des PDF pour imprimeur, et la carte « chez-moi » au format fini. Relus dans le PDF produit.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { poserBoitesImpression } from "../boites-impression";
import { FLYERS_2027 } from "../flyers-2027/modele";
import { rendreFlyerPdf } from "../flyers-2027/rendu/pdf";

const mm = (pt: number) => Math.round((pt / 72) * 25.4 * 10) / 10;
/** Les dimensions (mm) de chaque boîte de ce nom, telles qu'écrites dans le fichier. */
const tailles = (pdf: Buffer, nom: string) =>
  [...pdf.toString("latin1").matchAll(new RegExp(`/${nom} \\[([\\d. ]+)\\]`, "g"))].map((m) => {
    const [x0, y0, x1, y1] = m[1]!.split(" ").map(Number) as [number, number, number, number];
    return [mm(x1 - x0), mm(y1 - y0)];
  });

/** La forme de pdfkit, en petit : deux objets et leur table. */
function pdfMinimal(largeur: number, hauteur: number): Buffer {
  const objets = [
    "1 0 obj\n<<\n/Type /Pages\n/Count 1\n/Kids [2 0 R]\n>>\nendobj\n",
    `2 0 obj\n<<\n/Type /Page\n/Parent 1 0 R\n/MediaBox [0 0 ${largeur} ${hauteur}]\n>>\nendobj\n`,
  ];
  let s = "%PDF-1.3\n";
  const positions = objets.map((o) => {
    const p = s.length;
    s += o;
    return p;
  });
  const xref = s.length;
  s += `xref\n0 3\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  s += `trailer\n<<\n/Size 3\n/Root 1 0 R\n>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(s, "latin1");
}
const PT = 72 / 25.4;

describe("boîtes d'impression", () => {
  it("imprimeur : format fini et fond perdu ajoutés", () => {
    const brut = pdfMinimal(88 * PT, 58 * PT);
    const pdf = poserBoitesImpression(brut, 1.5);
    // Une seule version du fichier, et une table qui pointe encore sur chaque objet.
    const texte = pdf.toString("latin1");
    expect(texte.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    const positions = [...texte.matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(positions.map((p) => texte.slice(p, p + 7))).toEqual(["1 0 obj", "2 0 obj"]);
    expect(texte.slice(Number(/startxref\s+(\d+)/.exec(texte)![1]), undefined)).toMatch(/^xref/);
    expect(tailles(pdf, "TrimBox")).toEqual([[85, 55]]);
    expect(tailles(pdf, "BleedBox")).toEqual([[88, 58]]);
  });

  it("fini : la page elle-même passe à 85 × 55", () => {
    const pdf = poserBoitesImpression(pdfMinimal(88 * PT, 58 * PT), 1.5, "fini");
    expect(tailles(pdf, "MediaBox")).toEqual([[85, 55]]);
  });

  it("un fichier d'une autre forme est rendu tel quel", () => {
    const autre = Buffer.from("%PDF-1.7\nsans table\n", "latin1");
    expect(poserBoitesImpression(autre, 3)).toBe(autre);
  });

  it("un flyer imprimeur : A4 fini et 1,5 mm (gabarit Vistaprint) ; en bureau, rien d'ajouté", async () => {
    const flyer = FLYERS_2027.find((f) => f.cle === "audit")!;
    const modele = {
      nom: "Camille Essai",
      telephone: "06 00 00 00 00",
      urlQr: "https://exemple.invalid/c/x",
    };
    const imprimeur = await rendreFlyerPdf(flyer, modele, "imprimeur");
    expect(tailles(imprimeur, "TrimBox")).toEqual([
      [210, 297],
      [210, 297],
    ]);
    expect(tailles(imprimeur, "BleedBox")[0]).toEqual([213, 300]);
    expect(tailles(imprimeur, "MediaBox")[0]).toEqual([213, 300]);
    expect(tailles(await rendreFlyerPdf(flyer, modele, "bureau"), "TrimBox")).toEqual([]);
  }, 60_000);
});
