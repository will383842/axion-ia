/**
 * Retire d'une fiche publique le bloc « Source : … » qui ne cite qu'un document interne
 * d'Axion-IA que le lecteur ne peut pas ouvrir (F119). Fonction pure, serveur uniquement.
 *
 * Même décision que `sansDocumentsInternes` (`estMentionInterne`), appliquée au bloc
 * (paragraphe, puce, légende, citation) :
 *  - tout ce que le bloc cite est interne → le bloc entier est retiré ;
 *  - il cite aussi une source externe (INSEE, CNIL…) → seules les parts internes partent,
 *    quand elles sont séparées par « ; » (ou par une virgule collée à un lien) ;
 *  - dans le doute, le texte est laissé tel quel : jamais de perte du contenu de la fiche.
 */
import { estMentionInterne, normaliser } from "@/server/content-gen/shared/sans-documents-internes";

/** Bloc de texte sans autre bloc à l'intérieur. */
const BLOC =
  /<(p|li|figcaption|blockquote)(?:\s[^<>]*)?>((?:[^<]|<(?!\/?(?:p|li|ul|ol|div|table|figure|figcaption|blockquote)[\s>]))*)<\/\1>/gi;
const MARQUEUR = /^(?:sources?|r[ée]f[ée]rences?)( internes?)? ?: ?/i;
const ENVELOPPE = /^\s*(<(em|i|small|span|strong|b)(?:\s[^<>]*)?>)([\s\S]*)<\/\2>\s*$/;
const JETON = /<[^<>]*>|&(?:#\w{1,7}|\w{2,8});|[;,:]/g;

interface Part {
  readonly texte: string;
  /** Séparateur qui précède la part (« "" » pour la première). */
  readonly avant: string;
}

/** Découpe hors balises et hors entités ; `finMarqueur` = position après « Source : ». */
function decouper(interieur: string): { finMarqueur: number; parts: Part[] } {
  let finMarqueur = -1;
  let niveau = 0;
  let debut = 0;
  let avant = "";
  const parts: Part[] = [];
  for (const j of interieur.matchAll(JETON)) {
    const [jeton] = j;
    const fin = j.index + jeton.length;
    if (jeton[0] === "<") {
      if (/^<\//.test(jeton)) niveau--;
      else if (!/^<(?:br|img|wbr)\b|\/>$/i.test(jeton)) niveau++;
    } else if (jeton === ":") {
      if (finMarqueur < 0) {
        finMarqueur = fin + (/^(?:\s*<\/\w+>)*/.exec(interieur.slice(fin))?.[0].length ?? 0);
        debut = finMarqueur;
      }
    } else if (niveau === 0 && finMarqueur >= 0 && j.index >= finMarqueur) {
      const colleAUnLien =
        /<\/a>\s*$/i.test(interieur.slice(0, j.index)) || /^\s*<a\s/i.test(interieur.slice(fin));
      if (jeton !== ";" && !(jeton === "," && colleAUnLien)) continue;
      parts.push({ texte: interieur.slice(debut, j.index), avant });
      avant = jeton;
      debut = fin;
    }
  }
  if (finMarqueur >= 0) parts.push({ texte: interieur.slice(debut), avant });
  return { finMarqueur, parts };
}

/** Bloc de source → son remplacement (`""` = retiré), ou `null` = inchangé. */
function traiter(interieur: string): string | null {
  const marque = MARQUEUR.exec(normaliser(interieur));
  if (!marque) return null;
  // Ligne entière en italique (format courant des fiches) : on travaille à l'intérieur.
  const enveloppe = ENVELOPPE.exec(interieur);
  if (enveloppe && !enveloppe[3]!.includes(`</${enveloppe[2]}>`)) {
    const r = traiter(enveloppe[3]!);
    return r ? `${enveloppe[1]}${r}</${enveloppe[2]}>` : r;
  }
  const { finMarqueur, parts } = decouper(interieur);
  const pleines = parts.filter((p) => normaliser(p.texte) !== "");
  const gardees = pleines.filter(
    (p) =>
      !estMentionInterne(normaliser(p.texte).replace(/ ?\.$/, ""), true, marque[1] !== undefined),
  );
  if (gardees.length === pleines.length) return null;
  if (gardees.length === 0) return "";
  const suite = gardees.map((p, i) => (i === 0 ? p.texte.trimStart() : p.avant + p.texte)).join("");
  return `${interieur.slice(0, finMarqueur)} ${suite.trimEnd()}`;
}

export function sansSourceInterne(html: string): string {
  if (!html || !/axion|interne/i.test(html)) return html;
  return html.replace(BLOC, (tout: string, _balise: string, interieur: string) => {
    const r = traiter(interieur);
    if (r === null) return tout;
    if (r === "") return "";
    const debut = tout.indexOf(">") + 1;
    return tout.slice(0, debut) + r + tout.slice(debut + interieur.length);
  });
}
