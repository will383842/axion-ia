// Ces formulaires ne lisent que des constantes. Importées depuis un fichier de
// schéma, elles livraient toute la bibliothèque Zod au navigateur.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const FORMULAIRES = [
  "src/components/forms/FormulaireContactCourt.tsx",
  "src/components/forms/PodcastRequestForm.tsx",
  "src/components/forms/ReviewSubmissionForm.tsx",
  "src/components/forms/commercial-application/CommercialApplicationWizard.tsx",
  "src/components/reviews/FormulaireAvisClient.tsx",
  "src/components/reviews/FormulaireAvisCollaborateur.tsx",
];

function resoudre(depuis: string, nom: string): string | null {
  const base = nom.startsWith("@/")
    ? join("src", nom.slice(2))
    : nom.startsWith(".")
      ? join(dirname(depuis), nom)
      : null;
  if (!base) return null;
  return [".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => base + e).find(existsSync) ?? null;
}

/** Imports de valeurs (les imports de types disparaissent à la compilation). */
function imports(fichier: string): string[] {
  const source = readFileSync(fichier, "utf8");
  // Une Server Action n'est, côté navigateur, qu'une référence.
  if (/^["']use server["']/m.test(source)) return [];
  return [...source.matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)from\s+"([^"]+)"/gm)]
    .filter(([, noms = ""]) => {
      const liste = /^\{([^}]*)\}\s*$/.exec(noms)?.[1];
      return liste === undefined || liste.split(",").some((n) => /^\s*(?!type\s)\S/.test(n));
    })
    .map((m) => m[2] ?? "");
}

/** Chemin d'imports qui mène à Zod, ou `null`. */
function cheminVersZod(depart: string): string[] | null {
  const file: string[][] = [[depart]];
  const vus = new Set([depart]);
  for (let chemin = file.shift(); chemin; chemin = file.shift()) {
    const fichier = chemin.at(-1) as string;
    for (const nom of imports(fichier)) {
      if (nom === "zod" || nom.startsWith("@hookform/resolvers")) return [...chemin, nom];
      const suivant = resoudre(fichier, nom);
      if (suivant && !vus.has(suivant)) {
        vus.add(suivant);
        file.push([...chemin, suivant]);
      }
    }
  }
  return null;
}

describe("formulaires publics sans Zod dans le navigateur", () => {
  it.each(FORMULAIRES)("%s", (fichier) => {
    expect(cheminVersZod(fichier)).toBeNull();
  });

  it("témoin : le parcours sait trouver Zod quand il est là", () => {
    expect(cheminVersZod("src/components/forms/UnifiedContactForm.tsx")).not.toBeNull();
    expect(cheminVersZod("src/lib/commercial-application/model.ts")).toEqual([
      "src/lib/commercial-application/model.ts",
      "zod",
    ]);
  });
});
