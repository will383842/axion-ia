/**
 * Garde statique du lot 6 (plan ACCES-ESPACE-APPORTEUR) : la vue console de l'espace d'un
 * apporteur ne fabrique, ne lit ni n'affiche JAMAIS de jeton, et n'appelle aucune action.
 *
 * Depuis « voir en tant que » (2026-12-11), la même garde couvre la session d'emprunt
 * (`features/apporteurs-reseau/emprunt`) et son bandeau (`_emprunt`) : l'emprunt ne fabrique,
 * ne lit ni ne révoque jamais le jeton personnel de l'apporteur.
 *
 * Aucun fichier sous la route console, ses composants (`components/admin/apporteurs/espace`)
 * ni les vues partagées (`_vues`) ne doit importer `jetonDossier`, `urlDossier`,
 * `deconnecterApporteur` / `seDeconnecterAction`, ni un module `actions*.ts` de l'espace.
 *
 * Le détecteur est lui-même verrouillé : un échantillon fautif DOIT être attrapé, sinon la garde
 * serait muette (un vert qui ne regarde rien).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIERS = [
  "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/espace",
  "src/components/admin/apporteurs/espace",
  "src/app/apporteur/dossier/[id]/[jeton]/_vues",
  "src/features/apporteurs-reseau/emprunt",
  "src/app/apporteur/dossier/[id]/[jeton]/_emprunt",
];

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom === "__tests__") continue;
      sortie.push(...fichiers(chemin));
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom)) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

/** Les imports et usages interdits, repérés dans le code SANS les commentaires. */
const INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["jetonDossier", /\bjetonDossier\b/],
  ["urlDossier", /\burlDossier\b/],
  ["deconnecterApporteur", /\bdeconnecterApporteur\b/],
  ["seDeconnecterAction", /\bseDeconnecterAction\b/],
  ["module actions* de l'espace", /from\s+["'][^"']*\/actions(?:-[\w-]+)?["']/],
  ["jeton du lien", /\bjetonDossierValide\b|\blireDossierParLien\b/],
];

const sansCommentaires = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

export function fautes(src: string): string[] {
  const code = sansCommentaires(src);
  return INTERDITS.filter(([, re]) => re.test(code)).map(([nom]) => nom);
}

describe("la vue console ne fabrique aucun jeton", () => {
  it("le détecteur attrape un échantillon fautif (la garde rougit si on la retire)", () => {
    expect(fautes('import { jetonDossier } from "@/features/apporteurs-reseau/jeton";')).toContain(
      "jetonDossier",
    );
    expect(fautes("const u = urlDossier(id);")).toContain("urlDossier");
    expect(fautes('import { x } from "../actions-deconnexion";')).toContain(
      "module actions* de l'espace",
    );
    expect(fautes('import { y } from "./actions";')).toContain("module actions* de l'espace");
    expect(fautes("await deconnecterApporteur(id)")).toContain("deconnecterApporteur");
    expect(fautes("// jetonDossier cité en commentaire seulement")).toEqual([]);
  });

  it("la route console existe, sinon la garde ne regarde rien", () => {
    const route = fichiers(DOSSIERS[0]!).filter((f) => f.endsWith("page.tsx"));
    expect(route.length).toBeGreaterThan(0);
    expect(fichiers(DOSSIERS[1]!).length).toBeGreaterThan(0);
  });

  for (const dossier of DOSSIERS) {
    it(`aucun fichier de ${dossier} n'importe de quoi fabriquer un jeton ou agir`, () => {
      const trouvees: string[] = [];
      for (const f of fichiers(join(RACINE, dossier))) {
        // Le cadre de l'espace garde son import de l'action de déconnexion pour le mode apporteur :
        // il vit hors de ces dossiers. Ici, rien ne doit y toucher.
        const e = fautes(readFileSync(f, "utf8"));
        if (e.length) trouvees.push(`${f} → ${e.join(", ")}`);
      }
      expect(trouvees).toEqual([]);
    });
  }
});
