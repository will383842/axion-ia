// REFONTE-585 : nombre de pages d'un vrai petit PDF fabriqué ici, lecture bornée et sans erreur.
import { describe, expect, it, vi } from "vitest";

import { pdfPageCount } from "./pdf-extract";

function petitPdf(pages: number): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(" ");
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    ...Array.from({ length: pages }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>"),
  ];
  let pdf = "%PDF-1.4\n";
  const positions = objets.map((corps, i) => {
    const position = pdf.length;
    pdf += `${i + 1} 0 obj\n${corps}\nendobj\n`;
    return position;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  pdf += positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

describe("pdfPageCount", () => {
  it("compte les pages d'un vrai PDF, sans toucher au tampon reçu", async () => {
    const pdf = petitPdf(3);
    const avant = Buffer.from(pdf);
    expect(await pdfPageCount(pdf)).toBe(3);
    expect(pdf.equals(avant)).toBe(true);
  });

  it("PDF illisible : null, jamais d'erreur", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await pdfPageCount(Buffer.from("%PDF-1.4 rien"))).toBeNull();
  });

  it("lecture trop longue : null après le délai, document libéré s'il arrive ensuite", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const destroy = vi.fn(async () => {});
    vi.doMock("unpdf", () => ({
      getDocumentProxy: () =>
        new Promise((ok) => setTimeout(() => ok({ numPages: 2, loadingTask: { destroy } }), 50)),
    }));
    expect(await pdfPageCount(Buffer.from("x"), 5)).toBeNull();
    await vi.waitFor(() => expect(destroy).toHaveBeenCalled());
    vi.doUnmock("unpdf");
  });
});
