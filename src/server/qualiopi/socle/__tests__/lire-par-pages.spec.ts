import { describe, expect, it, vi } from "vitest";
import { lireParPages, TAILLE_PAGE, trierParDate, type Page } from "../lire-par-pages";

const lignes = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(6, "0") }));
const base = (toutes: { id: string }[]) =>
  vi.fn(async ({ apres, bornes }: Page) =>
    toutes.filter((l) => !apres.id || l.id > apres.id.gt).slice(0, bornes.take),
  );

describe("lireParPages", () => {
  it.each([0, 1, TAILLE_PAGE - 1, TAILLE_PAGE, TAILLE_PAGE + 1, 2 * TAILLE_PAGE + 3])(
    "rend les %i lignes, une seule fois chacune",
    async (n) => {
      const toutes = lignes(n);
      const lire = base(toutes);
      expect(await lireParPages(lire)).toEqual(toutes);
      expect(lire).toHaveBeenCalledTimes(Math.floor(n / TAILLE_PAGE) + 1);
    },
  );

  it("lève si la requête ignore la reprise, au lieu de boucler ou de se taire", async () => {
    const page = lignes(TAILLE_PAGE);
    await expect(lireParPages(async () => page)).rejects.toThrow("n'avance pas");
  });

  it("une page en panne fait échouer toute la lecture", async () => {
    const lire = base(lignes(TAILLE_PAGE + 1));
    lire.mockResolvedValueOnce(lignes(TAILLE_PAGE)).mockRejectedValueOnce(new Error("coupure"));
    await expect(lireParPages(lire)).rejects.toThrow("coupure");
  });
});

describe("trierParDate", () => {
  const j = (n: number) => ({ d: new Date(n) });
  it("trie dans les deux sens, sans date en dernier, sans toucher l'original", () => {
    const l = [j(2), { d: null }, j(1), j(3)];
    expect(trierParDate(l, (x) => x.d)).toEqual([j(1), j(2), j(3), { d: null }]);
    expect(trierParDate(l, (x) => x.d, "decroissant")).toEqual([j(3), j(2), j(1), { d: null }]);
    expect(l[0]).toEqual(j(2));
  });
});
