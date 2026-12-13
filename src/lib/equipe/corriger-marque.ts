/**
 * Correction automatique de la marque (décision de Will, 13/12/2026) : « Axion-IA » écrit sans « .com »
 * devient « Axion-IA.com », pour tous les apporteurs, sans jamais bloquer l'examen ni la publication.
 * Les URL, adresses e-mail et noms de fichier (axion-ia.com/equipe, contact@axion-ia.com, axion-ia.png) restent intacts.
 */
const MARQUE_SEULE = /(?<![\p{L}\d@./:_-])Axion-IA(?!\.[A-Za-z]|[\p{L}\d_@/-])/gu;

export function corrigerMarque(texte: string): string {
  return texte.replace(MARQUE_SEULE, "Axion-IA.com");
}
