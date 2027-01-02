// Challenges réservés : aucune page ne lit l'encart ou l'annonce sans dire QUI regarde. Données INVENTÉES.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LECTEURS =
  /\b(lireEncartChallenge|lireAnnonceChallenge|lireEncartPourEspace|lireAnnoncePourEspace|lireAffichePourEspace)\(/g;

/** Les arguments d'un appel, à partir de la parenthèse ouvrante (parenthèses imbriquées comprises). */
function arguments_(source: string, debut: number): string[] {
  const liste = [""];
  let profondeur = 0;
  for (let i = debut; i < source.length; i += 1) {
    const c = source[i]!;
    if (c === ")" && profondeur === 0) break;
    if (c === "(" || c === "[" || c === "{") profondeur += 1;
    if (c === ")" || c === "]" || c === "}") profondeur -= 1;
    if (c === "," && profondeur === 0) liste.push("");
    else liste[liste.length - 1] += c;
  }
  return liste.map((a) => a.trim()).filter(Boolean);
}

/** Les appels d'une page : sans identifiant, ou avec `null`. */
function appelsSansIdentifiant(source: string): string[] {
  return [...source.matchAll(LECTEURS)].flatMap((m) => {
    const args = arguments_(source, m.index + m[0].length);
    const identifiant = m[1]!.endsWith("Challenge") ? args[1] : args[0];
    return !identifiant || identifiant === "null" || identifiant === "undefined"
      ? [`${m[1]}(${args.join(", ")})`]
      : [];
  });
}

describe("aucune page ne lit l'encart ou l'annonce sans identifiant", () => {
  const pages: string[] = [];
  const parcourir = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "__tests__") continue;
      if (e.isDirectory()) parcourir(join(d, e.name));
      else if (/\.tsx?$/.test(e.name) && !/\.spec\./.test(e.name)) pages.push(join(d, e.name));
    }
  };
  parcourir(join(process.cwd(), "src/app"));

  it("le contrôle rougit bien sur un appel sans identifiant", () => {
    expect(appelsSansIdentifiant("await lireEncartChallenge(jourParis(new Date()))")).toHaveLength(
      1,
    );
    expect(appelsSansIdentifiant("lireAnnonceChallenge(jour, null)")).toHaveLength(1);
    expect(appelsSansIdentifiant("await lireAffichePourEspace()")).toHaveLength(1);
    expect(appelsSansIdentifiant("lireEncartChallenge(jour, dossier.id)")).toEqual([]);
  });

  it("src/app", () => {
    expect(pages.length).toBeGreaterThan(100);
    // Les déclarations des lecteurs elles-mêmes ne sont pas des appels.
    const fautes = pages.flatMap((f) =>
      appelsSansIdentifiant(readFileSync(f, "utf8").replace(/function \w+\(/g, "function (")).map(
        (a) => `${f} : ${a}`,
      ),
    );
    expect(fautes).toEqual([]);
  });
});
