// Fiche locale par département (LOCAL-3, 3.1) : lecture serveur pour l'affichage.
//
// Exige l'interrupteur d'affichage. Interrupteur éteint, panne, base `stub.invalid`, fiche absente, en
// brouillon, archivée ou illisible : `null`, et la page reste exactement celle d'aujourd'hui. Ne lève jamais.

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireFichePubliee } from "@/server/equipe/fiche-departement/stockage";
import { codeDepartementNormal } from "@/lib/equipe/departements-limitrophes";
import { codeValide, type FicheDepartement } from "@/server/equipe/fiche-departement/schema";

export async function lireFicheDepartementAffichee(
  code: string | null | undefined,
): Promise<FicheDepartement | null> {
  const normal = codeDepartementNormal(code);
  if (!normal || !codeValide(normal)) return null;
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return null;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fichesDepartementAffichage))) return null;
    return await lireFichePubliee(normal);
  } catch {
    return null;
  }
}
