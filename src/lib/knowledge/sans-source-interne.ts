/**
 * Retire d'une fiche publique le paragraphe « Source : … » qui ne cite qu'un document interne
 * d'Axion-IA que le lecteur ne peut pas ouvrir (F119). Fonction pure, serveur uniquement.
 *
 * Même décision que `sansDocumentsInternes` (`estMentionInterne`), appliquée au paragraphe :
 *  - tout ce que le paragraphe cite est interne → le paragraphe entier est retiré ;
 *  - il cite aussi une source externe (INSEE, CNIL…) → on ne retire que la part interne, et
 *    seulement quand elle est séparable sans toucher au reste (lien `<a>` isolé, ou segment
 *    séparé par « ; » dans un paragraphe sans balise) ;
 *  - dans le doute, le texte est laissé tel quel : jamais de perte du contenu de la fiche.
 */
import { estMentionInterne, normaliser } from "@/server/content-gen/shared/sans-documents-internes";

const PARAGRAPHE = /<p(?:\s[^<>]*)?>([\s\S]*?)<\/p>/gi;
const MARQUEUR = /^sources?( internes?)? ?: ?/i;
const LIEN = /<a\b[^>]*>[\s\S]*?<\/a>/gi;

function interne(segment: string, marque: RegExpExecArray): boolean {
  return estMentionInterne(normaliser(segment), true, marque[1] !== undefined);
}

/** Paragraphe de source → son remplacement (`""` = retiré), ou `null` = inchangé. */
function traiter(interieur: string): string | null {
  const plat = normaliser(interieur);
  const marque = MARQUEUR.exec(plat);
  if (!marque) return null;
  const reste = plat.slice(marque[0].length);
  const segments = reste
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;
  if (segments.every((s) => interne(s, marque))) return "";

  // Mixte avec liens : on retire chaque lien interne et le séparateur qui l'accompagne.
  if (interieur.includes("<a")) {
    let change = false;
    let sortie = interieur.replace(LIEN, (lien) => {
      if (!interne(lien, marque)) return lien;
      change = true;
      return "\u0000";
    });
    if (!change) return null;
    sortie = sortie
      .replace(/\s*[;,]?\s*\u0000(?:\s*[;,]\s*)?/g, (m, i: number) =>
        i === 0 ? "" : m.replace(/\u0000/, ""),
      )
      .replace(/\u0000/g, "");
    sortie = sortie.replace(/(:\s*)[;,]\s*/, "$1").replace(/\s*[;,]\s*(<\/\w+>)?\s*$/, "$1");
    return normaliser(sortie).replace(MARQUEUR, "") ? sortie : "";
  }

  // Mixte sans balise : segments séparés par « ; ».
  if (!interieur.includes("<") && !/&[a-z#0-9]+;/i.test(interieur)) {
    const brut = interieur.slice(interieur.indexOf(":") + 1).split(";");
    const gardes = brut.filter((s) => !interne(s.trim(), marque));
    if (gardes.length === brut.length) return null;
    const debut = interieur.slice(0, interieur.indexOf(":") + 1);
    return `${debut} ${gardes.map((s) => s.trim()).join("; ")}`;
  }
  return null;
}

export function sansSourceInterne(html: string): string {
  if (!html || !/sources?\s*:/i.test(html) || !/axion|interne/i.test(html)) return html;
  return html.replace(PARAGRAPHE, (tout: string, interieur: string) => {
    const r = traiter(interieur);
    if (r === null) return tout;
    if (r === "") return "";
    return tout.replace(interieur, r);
  });
}
