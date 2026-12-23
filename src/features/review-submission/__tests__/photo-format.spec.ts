import { describe, expect, it } from "vitest";
import { validatePhoto } from "../outils-depot";

function fichier(octets: number[], taille = 100): [File, Buffer] {
  const buf = Buffer.from(octets);
  const f = new File([new Uint8Array(buf)], "p.bin");
  Object.defineProperty(f, "size", { value: taille });
  return [f, buf];
}
const iso = (marque: string) => [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, ...Buffer.from(marque)];

describe("format de photo d'un avis", () => {
  it.each(["heic", "heix", "mif1", "avif"])("accepte la marque %s", (m) => {
    const [f, b] = fichier(iso(m));
    expect(validatePhoto(f, b)).toBeNull();
  });
  it.each(["isom", "mp42", "M4V ", "qt  "])("refuse la marque vidéo %s", (m) => {
    const [f, b] = fichier(iso(m));
    expect(validatePhoto(f, b)).toMatch(/pas accepté/);
  });
  it("accepte un JPEG et refuse une photo trop lourde", () => {
    const [f, b] = fichier([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(validatePhoto(f, b)).toBeNull();
    const [g, c] = fichier([0xff, 0xd8, 0xff, 0xe0], 6 * 1024 * 1024);
    expect(validatePhoto(g, c)).toMatch(/trop lourde/);
  });
});
