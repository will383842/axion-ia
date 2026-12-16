/**
 * Décision de Will (14/12/2026) : « Axion-IA.com » écrit sans « .com » ne bloque plus jamais une page ni un
 * enregistrement ; on le corrige en « Axion-IA.com ». Fonction pure, idempotente (jamais « .com.com »).
 *
 * Intacts : « Axion-IA.com », les URL et domaines (https://axion-ia.com/…, axion-ia.fr), les adresses
 * e-mail, les noms de fichier (axion-ia.png) et la raison sociale « Axion IA SAS » (sans trait d'union).
 * Une seule implémentation : `corrigerMarque` (déjà utilisée à la lecture et à l'écriture des textes).
 */
import { corrigerMarque } from "./corriger-marque";

export function normaliserMarque(texte: string): string {
  return corrigerMarque(texte);
}
