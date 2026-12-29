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

/**
 * La ligne courte d'un point moins favorable : un DÉBUT du point, mot pour mot, qui se comprend seul. Sa première
 * phrase entière (pas seulement le gras, parfois coupé avant le verbe) ; le point entier dès que la suite parle de
 * commission ou de réservation : une telle perte ne se lit jamais seulement dans le texte replié.
 */
export function ligneDuPoint(point: string): string {
  const premiere = /^(?:\*\*[^*]+\.\*\*|.+?\.)(?=\s|$)/.exec(point)?.[0] ?? point;
  return /commission|réserv/i.test(point.slice(premiere.length)) ? point : premiere;
}

/**
 * Le résumé d'un avenant de contrat, ses lignes moins favorables à part. Une ligne qui commence par « Elle » parle de
 * la précédente : elles restent ensemble, sinon on ne sait plus de quoi elle parle.
 */
export function partagerResume(lignes: readonly string[]): { autres: string[]; moins: string[] } {
  const groupes: string[][] = [];
  for (const l of lignes) {
    if (/^Elles? /.test(l) && groupes.length > 0) groupes.at(-1)!.push(l);
    else groupes.push([l]);
  }
  const estMoins = (g: string[]) => g.some((l) => /moins favorable/i.test(l));
  return {
    autres: groupes.filter((g) => !estMoins(g)).flat(),
    moins: groupes.filter(estMoins).flat(),
  };
}
