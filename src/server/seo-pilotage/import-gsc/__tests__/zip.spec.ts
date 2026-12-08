import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { ENTREES_MAX, lireDepot } from "../zip";

async function zipDe(entrees: Record<string, string>): Promise<Uint8Array> {
  const z = new JSZip();
  for (const [nom, texte] of Object.entries(entrees)) z.file(nom, texte);
  return z.generateAsync({ type: "uint8array" });
}

describe("lireDepot", () => {
  it("dézippe les .csv et ignore tout le reste", async () => {
    const r = await lireDepot(
      "export.zip",
      await zipDe({ "a.csv": "x,y\n1,2\n", "script.js": "alert(1)" }),
    );
    expect(r).toEqual({ fichiers: [{ nom: "a.csv", texte: "x,y\n1,2\n" }] });
  });

  it("un .csv seul est accepté ; un autre type est refusé", async () => {
    const octets = new TextEncoder().encode("x,y\n1,2\n");
    expect(await lireDepot("a.csv", octets)).toEqual({
      fichiers: [{ nom: "a.csv", texte: "x,y\n1,2\n" }],
    });
    expect("refus" in (await lireDepot("a.exe", octets))).toBe(true);
  });

  it(`zip de plus de ${ENTREES_MAX} entrées refusé`, async () => {
    const entrees = Object.fromEntries(
      Array.from({ length: ENTREES_MAX + 1 }, (_, i) => [`f${i}.csv`, "a\n1\n"]),
    );
    expect("refus" in (await lireDepot("x.zip", await zipDe(entrees)))).toBe(true);
  });

  it("zip piégé (une fois dézippé > 2 Mo) refusé sans être lu", async () => {
    const z = new JSZip();
    z.file("bombe.csv", "0".repeat(3_000_000));
    const compresse = await z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    expect(compresse.length).toBeLessThan(2_000_000);
    expect("refus" in (await lireDepot("b.zip", compresse))).toBe(true);
  });

  it("zip qui MENT sur sa taille (en-têtes à 1 Ko, 3 Mo réels) : refusé, sans tout gonfler", async () => {
    const z = new JSZip();
    z.file("bombe.csv", "0".repeat(3_000_000));
    const compresse = Buffer.from(
      await z.generateAsync({ type: "uint8array", compression: "DEFLATE" }),
    );
    // Falsifie la taille décompressée déclarée : en-tête local (octet 22) et répertoire central (octet 24).
    for (let i = 0; i + 28 < compresse.length; i++) {
      if (compresse.readUInt32LE(i) === 0x04034b50) compresse.writeUInt32LE(1000, i + 22);
      if (compresse.readUInt32LE(i) === 0x02014b50) compresse.writeUInt32LE(1000, i + 24);
    }
    // Contrôle du montage : l'archive annonce bien 1 Ko.
    const lue = await JSZip.loadAsync(compresse);
    const declaree = (lue.files["bombe.csv"] as unknown as { _data: { uncompressedSize: number } })
      ._data.uncompressedSize;
    expect(declaree).toBe(1000);
    const r = await lireDepot("b.zip", new Uint8Array(compresse));
    expect(r).toEqual({ refus: "Archive trop grosse une fois dézippée (2 Mo au plus)." });
  });

  it("archive corrompue et fichier trop gros refusés", async () => {
    expect("refus" in (await lireDepot("x.zip", new Uint8Array([0x50, 0x4b, 1, 2, 3, 4])))).toBe(
      true,
    );
    expect("refus" in (await lireDepot("x.csv", new Uint8Array(2_000_001)))).toBe(true);
  });
});
