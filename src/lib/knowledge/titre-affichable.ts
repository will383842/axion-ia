/**
 * Titre d'une fiche de connaissance, prêt à l'affichage. Fonction PURE.
 *
 * Les titres venus de l'import sont coupés à 120 caractères, souvent au milieu d'un mot, puis suivis de « … ». À l'écran
 * (H1, fil d'Ariane, cartes), on les ramène à une phrase entière, à défaut à une proposition ou à un mot entier suivi de
 * « … » : une affirmation raccourcie garde toujours sa marque, sinon elle peut devenir fausse. Affichage seulement :
 * la balise <title>, la description et le JSON-LD gardent la valeur enregistrée.
 */

/** Longueur la plus grande d'un titre raccourci, « … » compris. */
export const TITRE_AFFICHABLE_MAX = 90;
/** En deçà, un morceau ne dit rien seul (« En 2025 ») : on préfère couper au dernier mot entier. */
const MORCEAU_MIN = 30;
/** En deçà, un titre raccourci ne veut plus rien dire : on rend le titre enregistré. */
const TITRE_MIN = 10;

const COUPE = /\s*(?:…|\.{3,})\s*$/;

/** Complément placé en tête (« Selon l'Insee, … ») : sans la suite, il n'affirme rien. */
const INTRODUCTION =
  /^(?:selon|d['’]après|pour|dans|si|en|avec|depuis|lors|lorsque|quand|afin|au|aux|à|chez|sur|par|face)(?![\p{L}\d])/iu;

/** Mots qui ne peuvent pas finir un titre : articles, prépositions, conjonctions, pronoms relatifs, auxiliaires. */
export const MOT_SUSPENDU =
  /(?:^|[\s\u00a0(])(?:(?:le|la|les|un|une|des?|du|au|aux|à|et|ou|où|en|dans|par|pour|sur|sous|avec|sans|vers|entre|dont|que?|qui|ce|cette|ces|son|sa|ses|leurs?|vos|votre|nos|notre|chaque|être|doit|doivent|peut|peuvent|tout|toute|tous|toutes|moins|très|est|sont|a|ont|se|ne|y|environ|selon|d[eè]s|depuis|jusqu|via|afin|si|comme|soit|car|mais|puis)|\p{L}{1,2}['’]|(?:jusqu|lorsqu|puisqu|quelqu)['’]|l['’]AI)$/iu;

/** Nombre resté sans ce qu'il compte (« pourrait ajouter 2 », « …, 47 % ») ; une année de quatre chiffres reste. */
export const NOMBRE_SUSPENDU = /\s(?:\d{1,3}|\d+(?:,\d+)?(?:x|\s?%))$/u;

const FERMANTES: Readonly<Record<string, string>> = { ")": "(", "]": "[", "»": "«" };

/** Position de la première parenthèse, du premier crochet ou guillemet resté ouvert ; -1 si tout est refermé. */
export function positionOuvrante(t: string): number {
  const pile: Array<{ signe: string; position: number }> = [];
  for (const m of t.matchAll(/[()[\]«»]/gu)) {
    const ouvrante = FERMANTES[m[0]];
    if (ouvrante === undefined) pile.push({ signe: m[0], position: m.index });
    else if (pile.at(-1)?.signe === ouvrante) pile.pop();
  }
  return pile[0]?.position ?? -1;
}

/** Ponctuation et tirets laissés en fin de morceau (un point d'interrogation ou d'exclamation reste). */
export const sansFinale = (t: string): string => t.replace(/[\s,;:.·–—-]+$/u, "");

/**
 * Dernière limite propre : ponctuation suivie d'une espace (jamais « 2,5 » ni « Axion-IA.com »), ou tiret. Une fin de
 * phrase se suffit ; une virgule, un deux-points ou un tiret laisse la phrase inachevée, donc « … ». Un titre complet
 * ne s'arrête qu'à une fin de phrase : couper à une virgule lui ferait perdre des mots pour rien.
 */
function derniereProposition(t: string, complet: boolean): string | null {
  let retenu: string | null = null;
  let phraseRetenue = false;
  let virgules = 0;
  let enumeration = false;
  for (const m of t.matchAll(/([.?!:;,])(?=\s|$)|\s[—–](?=\s)/gu)) {
    const signe = m[1] ?? "—";
    const avant = t.slice(0, m.index);
    if (positionOuvrante(avant) >= 0) continue;
    // « art. 13 », « déc. 2023 » : un point d'abréviation ne finit pas une phrase.
    if (signe === "." && !/^\.\s+[\p{Lu}«]/u.test(t.slice(m.index))) continue;
    const finDePhrase = signe === "." || signe === "?" || signe === "!";
    // Une phrase entière est retenue : une limite située dans la phrase suivante la prolongerait d'un fragment.
    if ((complet || phraseRetenue) && !finDePhrase) continue;
    if (signe === ",") {
      virgules += 1;
      // Après un deux-points, les virgules séparent une liste : s'arrêter là la laisserait inachevée.
      if (enumeration) continue;
      if (virgules === 1 && INTRODUCTION.test(t)) continue;
    }
    if (signe === ":") enumeration = true;
    if (finDePhrase) enumeration = false;
    const morceau = sansFinale(avant);
    const rendu = morceau + (finDePhrase ? (signe === "." ? "" : signe) : "…");
    if (rendu.length > TITRE_AFFICHABLE_MAX) break;
    if (morceau.length >= MORCEAU_MIN && !MOT_SUSPENDU.test(morceau)) {
      retenu = rendu;
      phraseRetenue = finDePhrase;
    }
  }
  return retenu;
}

/** Repli : dernier mot entier suivi de « … », sans ouvrante orpheline ni mot de liaison en suspens. */
function dernierMotEntier(t: string, complet: boolean): string {
  // Le mot à cheval sur la limite est retiré ; un titre complet garde tous les siens.
  let r = complet ? t : t.slice(0, TITRE_AFFICHABLE_MAX).replace(/(?:^|\s+)\S*$/u, "");
  const ouvrante = positionOuvrante(r);
  if (ouvrante >= 0) r = r.slice(0, ouvrante);
  if (complet && ouvrante < 0) return `${sansFinale(r)}…`;
  for (let precedent = ""; precedent !== r;) {
    precedent = r;
    r = sansFinale(r);
    r = r.replace(NOMBRE_SUSPENDU, "");
    if (MOT_SUSPENDU.test(r) && /\s/.test(r)) r = r.replace(/\s+\S+$/u, "");
  }
  return r.length < TITRE_MIN ? "" : `${r}…`;
}

/**
 * Titre à afficher. Un titre qui ne finit pas par « … » ou « ... » est rendu tel quel. Sinon : coupe à la dernière fin de
 * phrase, à défaut à la dernière proposition ou au dernier mot entier, suivis de « … ». Trop court : titre d'origine.
 */
export function titreAffichable(titre: string): string {
  const propre = titre.trim();
  if (!COUPE.test(propre)) return titre;
  const base = propre.replace(COUPE, "").trim();
  if (base.length < TITRE_MIN) return titre;
  // L'import ne coupe qu'à 120 caractères : un titre qui tient dans la limite est complet, son dernier mot est entier.
  const complet = base.length < TITRE_AFFICHABLE_MAX;
  return derniereProposition(base, complet) ?? (dernierMotEntier(base, complet) || titre);
}
