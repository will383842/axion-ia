/**
 * Correction automatique de la marque (décision de Will, 13/12/2026) : « Axion-IA » écrit sans « .com »
 * devient « Axion-IA.com », pour tous les apporteurs, sans jamais bloquer l'examen ni la publication.
 *
 * - Insensible à la casse (axion-ia, AXION-IA, Axion-IA-xxx, Axion-IA/x, fin.Axion-IA, -Axion-IA) : la forme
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

function protegee(texte: string, debut: number): boolean {
  const fin = debut + "axion-ia".length;
  // collée à une lettre, un chiffre ou « _ » : fragment d'un autre mot
  if (MOT.test(texte[debut - 1] ?? "") || MOT.test(texte[fin] ?? "")) return true;
  // domaine / fichier : « axion-ia.com », « axion-ia.fr », « axion-ia.png »
  if (/^\.[\p{L}\d]/u.test(texte.slice(fin, fin + 2))) return true;
  const suite = texte.slice(fin).split(/\s/u, 1)[0] ?? "";
  if (FICHIER_APRES.test(suite)) return true;
  // jeton (entre deux blancs) : URL, e-mail, domaine suivi d'un chemin
  let a = debut;
  while (a > 0 && !/\s/u.test(texte[a - 1]!)) a--;
  const jeton = texte.slice(a, fin) + suite;
  return /@|:\/\/|^www\.|[\p{L}\d-]+\.[a-z]{2,}\//iu.test(jeton);
}

export function corrigerMarque(texte: string): string {
  return texte.replace(MARQUE, (m, offset: number, tout: string) =>
    protegee(tout, offset) ? m : "Axion-IA.com",
  );
}
