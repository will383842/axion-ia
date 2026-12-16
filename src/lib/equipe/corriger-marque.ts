/**
 * Correction automatique de la marque (décision de Will, 13/12/2026) : « Axion-IA.com » écrit sans « .com »
 * devient « Axion-IA.com », pour tous les apporteurs. La correction elle-même ne bloque jamais ; mais un fichier ou un chemin qu'elle
 * laisse en place (axion-ia.png, x.fr/axion-ia, Axion-IA.com.fr) n'est pas corrigeable : la garde d'indépendance
 * le garde en blocage « mot_interdit ».
 *
 * - Insensible à la casse (axion-ia, AXION-IA, Axion-IA-xxx, Axion-IA.com/x, fin.Axion-IA, -Axion-IA) : la forme
 *   canonique écrite est toujours « Axion-IA.com ».
 * - Intacts : URL (https://…, www., domaine/chemin), adresses e-mail, noms de fichier (axion-ia.png,
 *   axion-ia-logo.png) et tout domaine déjà en « .com » (ou autre extension : axion-ia.fr).
 * - Idempotente : « Axion-IA.com » n'est jamais retouché (jamais « .com.com »).
 */
const MARQUE = /axion-ia/giu;
const EXTENSIONS_FICHIER =
  "png|jpe?g|svg|webp|gif|avif|ico|pdf|docx?|xlsx?|pptx?|txt|csv|zip|mp[34]|mov|html?|json|md|js|css";
const FICHIER_APRES = new RegExp(
  `^[-_\\p{L}\\d/]*\\.(?:${EXTENSIONS_FICHIER})(?![\\p{L}\\d])`,
  "iu",
);
const MOT = /[\p{L}\d_]/u;
const BLANC = /\s/u;
/** Bornes du jeton examiné autour d'une occurrence (garde linéaire sur un texte hostile). */
const PORTEE = 200;
/** Un domaine suivi d'un chemin : « .xx/ » précédé d'un caractère de nom. Sans retour arrière quadratique. */
const DOMAINE_CHEMIN = /(?<=[\p{L}\d-])\.[a-z]{2,}\//iu;

function protegee(texte: string, debut: number): boolean {
  const fin = debut + "axion-ia".length;
  // collée à une lettre, un chiffre ou « _ » : fragment d'un autre mot
  if (MOT.test(texte[debut - 1] ?? "") || MOT.test(texte[fin] ?? "")) return true;
  // domaine / fichier : « axion-ia.com », « axion-ia.fr », « axion-ia.png »
  if (/^\.[\p{L}\d]/u.test(texte.slice(fin, fin + 2))) return true;
  // reste du jeton (jusqu'au prochain blanc, borné)
  const limite = Math.min(texte.length, fin + PORTEE);
  let e = fin;
  while (e < limite && !BLANC.test(texte[e]!)) e++;
  const suite = texte.slice(fin, e);
  if (FICHIER_APRES.test(suite)) return true;
  // début du jeton (jusqu'au blanc précédent, borné)
  const plancher = Math.max(0, debut - PORTEE);
  let a = debut;
  while (a > plancher && !BLANC.test(texte[a - 1]!)) a--;
  const jeton = texte.slice(a, fin) + suite;
  // URL, e-mail, domaine suivi d'un chemin
  return (
    jeton.includes("@") ||
    jeton.includes("://") ||
    /^www\./i.test(jeton) ||
    DOMAINE_CHEMIN.test(jeton)
  );
}

export function corrigerMarque(texte: string): string {
  return texte.replace(MARQUE, (m, offset: number, tout: string) =>
    protegee(tout, offset) ? m : "Axion-IA.com",
  );
}
