import { describe, it, expect } from "vitest";
import {
  CurseurInvalideError,
  LimiteInvalideError,
  construirePage,
  decoderCurseur,
  encoderCurseur,
  preparerPage,
  comparerPositions,
  vientApres,
  type PositionCurseur,
} from "../liste-curseur";

const SECRET = "secret-de-test";
type Ligne = { id: string; cle: number };
// 25 lignes, clés avec beaucoup d'ex-aequo (3 lignes par clé).
const TOUT: Ligne[] = Array.from({ length: 25 }, (_, i) => ({
  id: `id-${String(i).padStart(3, "0")}`,
  cle: Math.floor(i / 3),
})).sort((a, b) => comparerPositions(a, b));
const pos = (l: Ligne): PositionCurseur => ({ cle: l.cle, id: l.id });

function lirePage(curseur: string | null, limite: number) {
  const req = preparerPage({ limite, curseur }, SECRET);
  const lues = TOUT.filter((l) => vientApres(pos(l), req.apres)).slice(0, req.take);
  return construirePage(lues, req, pos, SECRET);
}

describe("liste-curseur", () => {
  it("3 pages consécutives sans doublon ni trou, ex-aequo compris", () => {
    const vus: string[] = [];
    let curseur: string | null = null;
    let pages = 0;
    do {
      const p = lirePage(curseur, 10);
      vus.push(...p.lignes.map((l) => l.id));
      curseur = p.curseurSuivant;
      pages++;
      expect(p.suite).toBe(curseur !== null);
    } while (curseur);
    expect(pages).toBe(3);
    expect(vus).toEqual(TOUT.map((l) => l.id));
    expect(new Set(vus).size).toBe(25);
  });

  it("une page pile pleine sans suite ne promet pas de suite", () => {
    const p = lirePage(null, 25);
    expect(p.lignes).toHaveLength(25);
    expect(p.suite).toBe(false);
    expect(p.curseurSuivant).toBeNull();
  });

  it("ex-aequo sur la clé : l'id départage et le curseur coupe au milieu du groupe", () => {
    const p = lirePage(null, 2); // clé 0 a 3 lignes : coupe au milieu
    expect(p.lignes.map((l) => l.cle)).toEqual([0, 0]);
    const p2 = lirePage(p.curseurSuivant, 2);
    expect(p2.lignes.map((l) => l.id)).toEqual(["id-002", "id-003"]);
  });

  it("curseur trafiqué, mal formé ou signé autrement : refusé", () => {
    const bon = encoderCurseur({ cle: 1, id: "a" }, SECRET);
    const [charge, sig] = bon.split(".") as [string, string];
    const autre = Buffer.from(JSON.stringify([99, "a"])).toString("base64url");
    expect(() => decoderCurseur(`${autre}.${sig}`, SECRET)).toThrow(CurseurInvalideError);
    expect(() => decoderCurseur(`${charge}.x${sig}`, SECRET)).toThrow(CurseurInvalideError);
    expect(() => decoderCurseur("n'importe quoi", SECRET)).toThrow(CurseurInvalideError);
    expect(() => decoderCurseur(bon, "autre-secret")).toThrow(CurseurInvalideError);
    expect(() => preparerPage({ curseur: "zzz.zzz" }, SECRET)).toThrow(CurseurInvalideError);
    expect(decoderCurseur(bon, SECRET)).toEqual({ cle: 1, id: "a" });
  });

  it("limite : 100 accepté, 101 / 0 / décimal refusés (aucun plafond silencieux)", () => {
    expect(preparerPage({ limite: 100 }, SECRET).take).toBe(101);
    for (const l of [101, 0, -1, 1.5, Number.NaN]) {
      expect(() => preparerPage({ limite: l }, SECRET)).toThrow(LimiteInvalideError);
    }
  });

  it("relecture : une clé que le décodage refuserait n'est jamais encodée (pas de suite perdue)", () => {
    const pasEncodables: unknown[] = [null, Number.NaN, Infinity, new Date(0), 2 ** 53 + 2];
    for (const cle of pasEncodables) {
      expect(() => encoderCurseur({ cle: cle as number, id: "a" }, SECRET)).toThrow(
        CurseurInvalideError,
      );
    }
    // Une page dont la dernière ligne a une clé null échoue tout de suite,
    // au lieu de rendre un curseur que la page suivante refuserait.
    const lues = [
      { id: "a", cle: null },
      { id: "b", cle: null },
    ];
    expect(() =>
      construirePage(
        lues,
        { limite: 1 },
        (l) => ({ cle: l.cle as unknown as number, id: l.id }),
        SECRET,
      ),
    ).toThrow(CurseurInvalideError);
    expect(decoderCurseur(encoderCurseur({ cle: 1.5, id: "a" }, SECRET), SECRET).cle).toBe(1.5);
  });

  it("relecture : curseur trop long refusé avant tout calcul, limite revalidée", () => {
    expect(() => decoderCurseur("a".repeat(5000) + ".b", SECRET)).toThrow(CurseurInvalideError);
    expect(() => construirePage([1], { limite: 0 }, () => ({ cle: 1, id: "a" }), SECRET)).toThrow(
      LimiteInvalideError,
    );
  });

  it("relecture : clés de types différents refusées à la comparaison", () => {
    expect(() => comparerPositions({ cle: 1, id: "a" }, { cle: "1", id: "a" })).toThrow(
      CurseurInvalideError,
    );
  });

  it("refuse une source qui rend trop de lignes", () => {
    expect(() => construirePage(TOUT.slice(0, 5), { limite: 2 }, pos, SECRET)).toThrow(RangeError);
  });
});
