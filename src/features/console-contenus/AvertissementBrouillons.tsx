// Avertissement simple quand les brouillons s'accumulent. N'arrête aucune campagne. Server Component.

import Link from "next/link";
import { lienConsole } from "./liens";

/** Au-delà de ce nombre, les titres 2027 s'arrêtent d'eux-mêmes ; les campagnes, non. */
export const BROUILLONS_SANS_AVERTIR = 10;

export function AvertissementBrouillons({
  adminPrefix,
  brouillons,
}: {
  adminPrefix: string;
  /** `null` : nombre inconnu (lecture en panne). */
  brouillons: number | null;
}) {
  if (brouillons === null || brouillons <= BROUILLONS_SANS_AVERTIR) return null;
  return (
    <p role="status" className="cc-avertissement">
      <strong>{brouillons} brouillons attendent votre relecture.</strong> Les campagnes en cours
      continuent d’écrire et de dépenser : relisez les brouillons, ou mettez une campagne en pause.{" "}
      <Link href={lienConsole(adminPrefix, "relire")}>Relire maintenant</Link>
    </p>
  );
}
