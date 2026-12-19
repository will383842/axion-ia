// Lecture bornée du corps d'une requête publique (`/api/vitals`).

/**
 * Taille maximale du corps accepté. Le schéma de la route plafonne chaque champ
 * (le plus long, `href`, à 2 048 caractères) : une mesure valide tient sous
 * 4 Ko même à ses plafonds, 8 Ko laisse la marge de l'encodage UTF-8.
 * Au-delà, la requête n'est pas une mesure : elle est refusée SANS être lue en
 * entier, au lieu d'être chargée en mémoire par `req.json()`.
 */
export const TAILLE_MAX_CORPS_VITALS = 8 * 1024;

/**
 * Lit le corps en s'arrêtant à `max` octets. `null` = trop gros (ou illisible).
 * `Content-Length` n'est qu'un raccourci : il peut manquer ou mentir (envoi
 * fragmenté), donc le flux est compté octet par octet de toute façon.
 */
export async function lireCorpsBorne(req: Request, max: number): Promise<string | null> {
  const annonce = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(annonce) && annonce > max) return null;
  if (!req.body) return "";
  const lecteur = req.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await lecteur.cancel().catch(() => {});
        return null;
      }
      morceaux.push(value);
    }
  } catch {
    return null;
  }
  const tout = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) {
    tout.set(m, pos);
    pos += m.byteLength;
  }
  return new TextDecoder().decode(tout);
}
