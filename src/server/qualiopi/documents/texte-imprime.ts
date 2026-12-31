/**
 * Textes du catalogue tels qu'ils s'impriment dans le programme (dessin charte v3).
 *
 * Fichier à part, exprès : `titreModuleSansPrefixe` sert aussi aux gabarits archivés et aux
 * diaporamas. La modifier changerait des pièces déjà émises.
 */
import type { ModuleProgramme } from "./programme-modules";
import { titreModuleSansPrefixe } from "./programme-modules";

/** Aucune police du projet n'a le signe « → » : react-pdf l'imprimait « ’ ». */
export function sansFleche(texte: string): string {
  return texte.replace(/\s*→\s*/g, ", puis ");
}

/**
 * Titre d'un module sous son libellé « Module N — » : le catalogue écrit aussi « Module N : »,
 * que l'ancienne fonction ne retire pas. Le numéro s'imprimait donc deux fois.
 */
export function titreModuleImprime(titre: string): string {
  const seul = titreModuleSansPrefixe(titre)
    .replace(/^module\s*\d+\s*:\s*/i, "")
    .trim();
  return seul.charAt(0).toLocaleUpperCase("fr") + seul.slice(1);
}

interface TextesProgramme {
  intitule: string;
  publicVise: string;
  prerequis: string;
  objectifs: string[];
  modules: ModuleProgramme[];
  methodesPedagogiques: string;
  moyensTechniques?: string;
  ressourcesPedagogiques?: string[];
}

/** Les mêmes données, sans signe que les polices ne savent pas dessiner. */
export function programmeImprimable<P extends TextesProgramme>(data: P): P {
  return {
    ...data,
    intitule: sansFleche(data.intitule),
    publicVise: sansFleche(data.publicVise),
    prerequis: sansFleche(data.prerequis),
    objectifs: data.objectifs.map(sansFleche),
    modules: data.modules.map((m) => ({
      ...m,
      titre: titreModuleImprime(sansFleche(m.titre)),
      sequences: m.sequences.map((s) => ({ ...s, titre: sansFleche(s.titre) })),
    })),
    methodesPedagogiques: sansFleche(data.methodesPedagogiques),
    ...(data.moyensTechniques !== undefined
      ? { moyensTechniques: sansFleche(data.moyensTechniques) }
      : {}),
    ...(data.ressourcesPedagogiques !== undefined
      ? { ressourcesPedagogiques: data.ressourcesPedagogiques.map(sansFleche) }
      : {}),
  };
}
