/**
 * Landing « Devenir collaborateur : apporteur d'affaires » v2027, page PRINCIPALE : le corps commun
 * (`CorpsCommun.tsx`), avec le fil d'Ariane et les données structurées que seule cette page porte.
 * Rendu seulement si `pageNouvelle("landing-apporteurs", locale)` (aperçu admin, ou clé à « nouvelle »), après le choix
 * `PageRejoindre` de `page.tsx` (zone équipe, lecture seule). Composant SERVEUR.
 */
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import { FIL } from "./contenu-2027";
import { CorpsCommunApporteurs2027, type Place } from "./CorpsCommun";
import { jsonLdLandingApporteurs2027 } from "./jsonld-2027";

const DEPUIS_PRINCIPALE: Readonly<Record<Place, string>> = {
  haut: "haut",
  bas: "bas",
  mobile: "mobile",
};

export function CorpsLandingApporteurs2027() {
  return (
    <CorpsCommunApporteurs2027
      depuis={DEPUIS_PRINCIPALE}
      donnees={<JsonLd graphe={jsonLdLandingApporteurs2027()} />}
      fil={<FilAriane items={FIL} />}
      identite
    />
  );
}
