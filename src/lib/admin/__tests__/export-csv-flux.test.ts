import { describe, it, expect } from "vitest";
import { TAILLE_LOT_CSV, fluxCsv, fluxCsvEnStream } from "../export-csv-flux";
import { comparerPositions, vientApres, type PositionCurseur } from "../liste-curseur";

type Ligne = { id: string; nom: string };
const pos = (l: Ligne): PositionCurseur => ({ cle: l.id, id: l.id });
const colonnes = [
  { entete: "id", valeur: (l: Ligne) => l.id },
  { entete: "nom", valeur: (l: Ligne) => l.nom },
];

function source(lignes: Ligne[], tailles: number[] = []) {
  const triees = [...lignes].sort((a, b) => comparerPositions(pos(a), pos(b)));
  return async (apres: PositionCurseur | null, taille: number) => {
    tailles.push(taille);
    return triees.filter((l) => vientApres(pos(l), apres)).slice(0, taille);
  };
}

async function collecter<T>(it: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
}

describe("fluxCsv", () => {
  it("neutralise =CMD() et les autres préfixes de formule, en-têtes compris", async () => {
    const lignes = [
      { id: "1", nom: "=CMD()" },
      { id: "2", nom: "+SUM(A1)" },
      { id: "3", nom: "@x" },
      { id: "4", nom: "-1+1" },
      { id: "5", nom: "+33 6 12 34 56 78" },
    ];
    const texte = (
      await collecter(
        fluxCsv({
          colonnes: [{ entete: "=ENTETE", valeur: (l: Ligne) => l.nom }, ...colonnes],
          lireLot: source(lignes),
          position: pos,
        }),
      )
    ).join("");
    expect(texte).toContain("'=ENTETE");
    expect(texte).toContain("'=CMD()");
    expect(texte).toContain("'+SUM(A1)");
    expect(texte).toContain("'@x");
    expect(texte).toContain("'-1+1");
    expect(texte).toContain("\r\n+33 6 12 34 56 78;5;"); // téléphone intact
    expect(texte).not.toMatch(/(^|[;\n])=CMD/);
  });

  it("échappe guillemets, point-virgule et retours à la ligne", async () => {
    const texte = (
      await collecter(
        fluxCsv({
          colonnes,
          lireLot: source([{ id: "1", nom: 'a;"b"\nc' }]),
          position: pos,
          bom: false,
        }),
      )
    ).join("");
    expect(texte).toBe('id;nom\r\n1;"a;""b""\nc"\r\n');
  });

  it("lit par lots de 500, sans doublon ni trou", async () => {
    const n = TAILLE_LOT_CSV * 2 + 7;
    const lignes = Array.from({ length: n }, (_, i) => ({
      id: String(i).padStart(5, "0"),
      nom: "x",
    }));
    const tailles: number[] = [];
    const morceaux = await collecter(
      fluxCsv({ colonnes, lireLot: source(lignes, tailles), position: pos }),
    );
    expect(tailles).toEqual([500, 500, 500]);
    expect(morceaux).toHaveLength(4); // en-tête + 3 lots
    const ids = morceaux
      .join("")
      .split("\r\n")
      .slice(1, -1)
      .map((l) => l.split(";")[0]);
    expect(ids).toEqual(lignes.map((l) => l.id));
  });

  it("un total multiple de 500 se termine par une lecture vide, sans perte", async () => {
    const lignes = Array.from({ length: 500 }, (_, i) => ({
      id: String(i).padStart(4, "0"),
      nom: "x",
    }));
    const tailles: number[] = [];
    const texte = (
      await collecter(fluxCsv({ colonnes, lireLot: source(lignes, tailles), position: pos }))
    ).join("");
    expect(tailles).toEqual([500, 500]);
    expect(texte.split("\r\n")).toHaveLength(502); // en-tête + 500 + vide final
  });

  it("refuse un lot plus grand que demandé", async () => {
    const lignes = Array.from({ length: 501 }, (_, i) => ({
      id: String(i).padStart(4, "0"),
      nom: "x",
    }));
    await expect(
      collecter(fluxCsv({ colonnes, lireLot: async () => lignes, position: pos })),
    ).rejects.toThrow(RangeError);
  });

  it("relecture : une source qui ignore `apres` est refusée, pas un flux infini", async () => {
    const lot = Array.from({ length: TAILLE_LOT_CSV }, (_, i) => ({
      id: String(i).padStart(4, "0"),
      nom: "x",
    }));
    let appels = 0;
    await expect(
      collecter(
        fluxCsv({
          colonnes,
          lireLot: async () => {
            appels++;
            if (appels > 5) throw new Error("boucle sans fin");
            return lot;
          },
          position: pos,
        }),
      ),
    ).rejects.toThrow(/n'avance pas/);
    expect(appels).toBe(2);
  });

  it("fluxCsvEnStream rend les mêmes octets", async () => {
    const lignes = [{ id: "1", nom: "é=" }];
    const stream = fluxCsvEnStream({
      colonnes,
      lireLot: source(lignes),
      position: pos,
      bom: false,
    });
    const texte = await new Response(stream).text();
    expect(texte).toBe("id;nom\r\n1;é=\r\n");
  });
});
