/**
 * Titre propre d'une page image de la galerie (`<title>` et `<h1>`).
 *
 * Les titres stockés en base viennent de deux familles :
 *   - le seed : « Axion-IA — <titre> » (marque en préfixe) ;
 *   - l'enrichissement : metaTitle court terminé par « | Axion-IA ».
 *
 * Recopiés tels quels, ils produisaient un titre à marque dupliquée, aggravé
 * par le template du layout (`%s · Axion-IA`). Cette fabrique retire la marque
 * des deux extrémités, supprime les mots et segments répétés, puis borne le
 * résultat à ~60 signes sur une frontière de mot. Aucune marque n'est
 * ré-ajoutée ici : la page rend le titre en `absolute` pour ne pas subir le
 * suffixe technique du layout.
 */

const BRAND = "Axion-IA";
const TITLE_MAX = 60;
const FALLBACK = "Banque d'images Axion-IA";

function normalise(token: string): string {
  return token
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function sansMarque(titre: string): string {
  const marque = BRAND.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return titre
    .trim()
    .replace(new RegExp(`^${marque}\\s*[—–|·:-]\\s*`, "i"), "")
    .replace(new RegExp(`\\s*[—–|·:-]\\s*${marque}$`, "i"), "")
    .trim();
}

/** Retire les mots strictement répétés côte à côte (« audit audit IA »). */
function sansMotsRepetes(titre: string): string {
  const mots = titre.split(/\s+/).filter(Boolean);
  const gardes: string[] = [];
  for (const mot of mots) {
    const precedent = gardes[gardes.length - 1];
    if (precedent !== undefined && normalise(precedent) === normalise(mot)) continue;
    gardes.push(mot);
  }
  return gardes.join(" ");
}

/** Retire les segments répétés autour des séparateurs (« Audit IA — audit IA »). */
function sansSegmentsRepetes(titre: string): string {
  const morceaux = titre.split(/\s*([—–|·])\s*/);
  const gardes: Array<{ texte: string; separateur: string | null }> = [];
  const vus = new Set<string>();

  for (let i = 0; i < morceaux.length; i += 2) {
    const texte = (morceaux[i] ?? "").trim();
    if (!texte) continue;
    const cle = normalise(texte);
    if (cle && vus.has(cle)) continue;
    if (cle) vus.add(cle);
    gardes.push({ texte, separateur: i === 0 ? null : (morceaux[i - 1] ?? "—") });
  }

  return gardes
    .map(({ texte, separateur }, index) =>
      index === 0 || !separateur ? texte : `${separateur} ${texte}`,
    )
    .join(" ");
}

function borner(titre: string, max = TITLE_MAX): string {
  if (titre.length <= max) return titre;
  const coupe = titre.slice(0, max);
  const dernierEspace = coupe.lastIndexOf(" ");
  const utile = dernierEspace > max * 0.5 ? coupe.slice(0, dernierEspace) : coupe;
  return utile.replace(/[\s:—–,;.|·-]+$/u, "").trim();
}

export function buildImagePageTitle(input: {
  title?: string | null;
  metaTitle?: string | null;
}): string {
  const source = input.metaTitle?.trim() || input.title?.trim() || "";
  const nettoye = borner(
    sansMotsRepetes(sansSegmentsRepetes(sansMarque(source)))
      .replace(/\s+/g, " ")
      .trim(),
  );
  return nettoye || FALLBACK;
}
