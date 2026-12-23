/**
 * Titre d'une fiche de connaissance, prêt à l'affichage. Fonction PURE.
 *
 * Les titres venus de l'import sont coupés à 120 caractères, souvent au milieu d'un mot, puis suivis de « … ». À l'écran
 * (H1, fil d'Ariane, cartes), on les ramène à une proposition entière. Affichage seulement : la balise <title>, la
 * description et le JSON-LD gardent la valeur enregistrée.
 */

/** Longueur visée d'un titre raccourci. */
export const TITRE_AFFICHABLE_MAX = 90;
/** En deçà, un morceau ne dit rien seul (« En 2025 ») : on préfère couper au dernier mot entier. */
const MORCEAU_MIN = 30;

const COUPE = /\s*(?:…|\.{3,})\s*$/;

/** Complément placé en tête (« Selon l'Insee, … ») : sans la suite, il n'affirme rien. */
const INTRODUCTION =
  /^(?:selon|d['’]après|pour|dans|si|en|avec|depuis|lors|lorsque|quand|afin|au|aux|à|chez|sur|par|face)(?![\p{L}\d])/iu;

/** Mots qui ne peuvent pas finir un titre : articles, prépositions, conjonctions, pronoms relatifs, auxiliaires. */
const MOT_SUSPENDU =
  /(?:^|[\s\u00a0(])(?:(?:le|la|les|un|une|des?|du|au|aux|à|et|ou|où|en|dans|par|pour|sur|sous|avec|sans|vers|entre|dont|que?|qui|ce|cette|ces|son|sa|ses|leurs?|vos|votre|nos|notre|chaque|être|pas|doit|doivent|peut|peuvent|tout|toute|tous|toutes|plus|moins|très|est|sont|a|ont|se|ne|y|environ|selon|d[eè]s|depuis|jusqu|via|afin|si|comme|soit|car|mais|puis)|\p{L}{1,2}['’]|(?:jusqu|lorsqu|puisqu|quelqu)['’]|l['’]AI)$/iu;

/** Nombre resté sans ce qu'il compte (« pourrait ajouter 2 », « …, 47 % ») ; une année de quatre chiffres reste. */
const NOMBRE_SUSPENDU = /\s(?:\d{1,3}|\d+(?:,\d+)?(?:x|\s?%))$/u;

/** Vrai si une ouvrante n'est pas refermée (parenthèses et guillemets). */
function ouvert(t: string): boolean {
  const n = (re: RegExp) => (t.match(re) ?? []).length;
  return n(/[([]/g) > n(/[)\]]/g) || n(/«/g) > n(/»/g);
}

/** Ponctuation et tirets laissés en fin de morceau (un point d'interrogation ou d'exclamation reste). */
const sansFinale = (t: string): string => t.replace(/[\s,;:.·–—-]+$/u, "");

/** Fins de phrase ou de proposition : ponctuation suivie d'une espace (jamais « 2,5 » ni « Axion-IA.com »), ou tiret. */
function derniereProposition(t: string): string | null {
  let retenu: string | null = null;
  let virgules = 0;
  let enumeration = false;
  for (const m of t.matchAll(/([.?!:;,])(?=\s|$)|\s[—–](?=\s)/gu)) {
    const signe = m[1] ?? "—";
    const avant = t.slice(0, m.index);
    if (ouvert(avant)) continue;
    // « art. 13 », « déc. 2023 » : un point d'abréviation ne finit pas une phrase.
    if (signe === "." && !/^\.\s+[\p{Lu}«]/u.test(t.slice(m.index))) continue;
    if (signe === ",") {
      virgules += 1;
      // Après un deux-points, les virgules séparent une liste : s'arrêter là la laisserait inachevée.
      if (enumeration) continue;
      if (virgules === 1 && INTRODUCTION.test(t)) continue;
    }
    if (signe === ":") enumeration = true;
    if (signe === "." || signe === "?" || signe === "!") enumeration = false;
    const morceau = sansFinale(avant) + (signe === "?" || signe === "!" ? signe : "");
    if (morceau.length > TITRE_AFFICHABLE_MAX) break;
    if (morceau.length >= MORCEAU_MIN && !MOT_SUSPENDU.test(morceau)) retenu = morceau;
  }
  return retenu;
}

/** Repli : dernier mot entier, sans parenthèse ouverte ni mot de liaison en suspens. */
function dernierMotEntier(t: string): string {
  let r = t;
  if (r.length > TITRE_AFFICHABLE_MAX) r = r.slice(0, TITRE_AFFICHABLE_MAX + 1);
  // Le dernier mot est peut-être coupé (par l'import ou par la limite) : on ne le garde jamais.
  r = r.replace(/\s+\S*$/u, "");
  if (ouvert(r)) {
    const avant = r.slice(0, Math.max(r.lastIndexOf("("), r.lastIndexOf("["), r.lastIndexOf("«")));
    if (avant.trim().length >= MORCEAU_MIN) r = avant;
  }
  for (let precedent = ""; precedent !== r;) {
    precedent = r;
    r = sansFinale(r);
    r = r.replace(NOMBRE_SUSPENDU, "");
    if (MOT_SUSPENDU.test(r) && /\s/.test(r)) r = r.replace(/\s+\S+$/u, "");
  }
  return r;
}

/**
 * Titre à afficher. Un titre qui ne finit pas par « … » ou « ... » est rendu tel quel. Sinon : coupe à la dernière limite
 * de phrase ou de proposition avant la coupure, à défaut au dernier mot entier ; jamais de points de suspension.
 */
export function titreAffichable(titre: string): string {
  const propre = titre.trim();
  if (!COUPE.test(propre)) return titre;
  const base = propre.replace(COUPE, "").trim();
  return derniereProposition(base) ?? dernierMotEntier(base);
}
