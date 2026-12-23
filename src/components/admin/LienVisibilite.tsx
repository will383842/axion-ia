// Lien discret d'un écran d'édition vers l'onglet « Visibilité » qui en montre les résultats
// (lot C10). Composant serveur ; l'adresse de l'écran reste `content-gen/pilotage`.

import Link from "next/link";
import { ONGLETS, type CleOnglet } from "@/lib/visibilite-onglets";

export function LienVisibilite({
  adminPrefix,
  onglet,
  texte,
}: {
  readonly adminPrefix: string;
  readonly onglet: CleOnglet;
  /** Fin de phrase : « Voir … dans Visibilité › <onglet> » est ajouté tout seul. */
  readonly texte: string;
}) {
  const libelle = ONGLETS.find((o) => o.cle === onglet)?.libelle ?? "";
  return (
    <p className="admin-meta-block">
      {texte}{" "}
      <Link
        href={`/fr/${adminPrefix}/content-gen/pilotage?onglet=${onglet}`}
        className="admin-link"
        data-lien-visibilite={onglet}
      >
        Visibilité › {libelle}
      </Link>
    </p>
  );
}
