/**
 * C44 : un fragment HTML rendu par un modèle est-il COUPÉ ? Module pur, lecture seule.
 *
 * Cas réel : un guillemet non échappé a fermé la chaîne JSON, le reste a été perdu, et la section valait
 * un `<h2>` suivi de `<p data-aeo=`. Le JSON était valide, le contenu avait disparu.
 */

const BALISES_VIDES = new Set(["br", "hr", "img", "wbr", "col", "input", "meta", "link", "source"]);
const BLANC = /[\t\n\f\r ]/;

export const BALISES_NON_EQUILIBREES = "balises non équilibrées";

/** Raison de la coupure (balise, attribut ou commentaire non fermé, balises non équilibrées), sinon `null`. */
export function raisonHtmlCoupe(html: string): string | null {
  const pile: string[] = [];
  let equilibre = true;
  let i = 0;
  while ((i = html.indexOf("<", i)) >= 0) {
    if (html.startsWith("<!--", i)) {
      const fin = html.indexOf("-->", i + 4);
      if (fin < 0) return "commentaire non fermé";
      i = fin + 3;
      continue;
    }
    const ferme = html[i + 1] === "/";
    let k = i + (ferme ? 2 : 1);
    if (k >= html.length) return "balise non fermée";
    // « < 5 % » : du texte, pas une balise.
    if (!/[a-z]/i.test(html[k]!)) {
      i = k;
      continue;
    }
    const debutNom = k;
    while (k < html.length && /[a-z0-9-]/i.test(html[k]!)) k++;
    const nom = html.slice(debutNom, k).toLowerCase();
    let autoFermee = false;
    for (;;) {
      while (k < html.length && BLANC.test(html[k]!)) k++;
      if (k >= html.length || html[k] === "<") return "balise non fermée";
      if (html[k] === ">") break;
      if (html[k] === "/") {
        autoFermee = html[k + 1] === ">";
        k++;
        continue;
      }
      while (k < html.length && !BLANC.test(html[k]!) && !"/>=<".includes(html[k]!)) k++;
      while (k < html.length && BLANC.test(html[k]!)) k++;
      if (html[k] !== "=") continue;
      k++;
      while (k < html.length && BLANC.test(html[k]!)) k++;
      const q = html[k];
      if (q === undefined || q === ">" || q === "<") return "attribut non fermé";
      if (q === '"' || q === "'") {
        const fin = html.indexOf(q, k + 1);
        if (fin < 0 || html.slice(k + 1, fin).includes("<")) return "attribut non fermé";
        k = fin + 1;
      } else {
        while (k < html.length && !BLANC.test(html[k]!) && !"><".includes(html[k]!)) k++;
      }
    }
    i = k + 1;
    if (BALISES_VIDES.has(nom) || autoFermee) continue;
    if (!ferme) pile.push(nom);
    else if (pile.pop() !== nom) equilibre = false;
  }
  return equilibre && pile.length === 0 ? null : BALISES_NON_EQUILIBREES;
}

const aDuTexte = (html: string) =>
  /[\p{L}\p{N}]/u.test(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]*>/g, " "));

/** Une section (un `<h2>` et son contenu) : coupée, ou plus aucun texte hors du titre. */
export function raisonSectionCoupee(section: string): string | null {
  return (
    raisonHtmlCoupe(section) ??
    (aDuTexte(section.replace(/<h2(?=[\s>])[\s\S]*?<\/h2>/i, " "))
      ? null
      : "aucun texte sous le titre")
  );
}

/** Un texte seul (réponse directe, réponse de FAQ) : vide ou coupé. */
export function raisonTexteCoupe(texte: string): string | null {
  return aDuTexte(texte) ? raisonHtmlCoupe(texte) : "texte vide";
}

/**
 * Attributs entre guillemets simples (demandés au rédacteur, sûrs dans une chaîne JSON) rendus en
 * guillemets doubles : tout le code en aval lit la même forme. Le texte hors des balises est intact.
 */
export function normaliserGuillemetsAttributs(html: string): string {
  return html.replace(/<[a-z][^<>]*>/gi, (balise) =>
    balise.replace(
      /"[^"]*"|(=\s*)'([^'"]*)'/g,
      (tout: string, egal: string | undefined, valeur: string | undefined) =>
        egal === undefined ? tout : `${egal}"${valeur ?? ""}"`,
    ),
  );
}
