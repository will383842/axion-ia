// Mise en page À L'AFFICHAGE d'un texte d'avenant facultatif : les signes « # » et les listes écrites à la suite.
// AUCUN mot ne change, aucune empreinte : la preuve garde le texte d'origine. Module pur.

/** Sépare titres et éléments de liste pour que `ContratLisible` les rende chacun à part. */
export function aererTexte(markdown: string): string {
  const sortie: string[] = [];
  for (const ligne of markdown.split("\n")) {
    const titre = /^(#{1,3})\s+(.*)$/.exec(ligne);
    if (titre) {
      const niveau = titre[1]!.length === 3 ? "###" : "##";
      sortie.push("", `${niveau} ${titre[2]}`, "");
    } else if (/^\s*-\s+(?!\[)/.test(ligne)) {
      sortie.push("", ligne.replace(/^\s*-\s+/, "• "));
    } else if (/^\s*\d+\.\s/.test(ligne)) {
      sortie.push("", ligne);
    } else sortie.push(ligne);
  }
  return sortie
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Les éléments de liste d'un résumé, séparés en « ce qu'il apporte » et « moins favorable ». */
export function pointsDuResume(resume: string): {
  apporte: string[];
  moins: string[];
} {
  const apporte: string[] = [];
  const moins: string[] = [];
  let cible = apporte;
  for (const ligne of resume.split("\n")) {
    if (/^\*\*.*moins favorable.*\*\*\s*$/i.test(ligne)) cible = moins;
    const m = /^\s*(?:-|\d+\.)\s+(.*)$/.exec(ligne);
    if (m) cible.push(m[1]!);
  }
  return { apporte, moins };
}

/** La première phrase en gras d'un point (le titre du point) ; le point entier à défaut. */
export function titreDuPoint(point: string): string {
  return /^\*\*[^*]+\*\*/.exec(point)?.[0] ?? point;
}
