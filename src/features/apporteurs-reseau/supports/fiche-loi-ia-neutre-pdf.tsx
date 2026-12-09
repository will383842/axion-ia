import { rendreFichePdf } from "./fiche-prospect-pdf";
import { ficheLoiIaNeutre } from "./fiches/loi-ia-neutre";
import { modeleFiche } from "./modele-fiche";

/**
 * Génère le PDF de la fiche Loi IA NEUTRE (A4 exact, une page) : à relire par le dirigeant, puis à déposer comme
 * nouvelle version du document `fiche-loi-ia` (voir `docs/chantiers/supports-apporteurs/CENTRALISATION-LOI-IA.md`).
 * Ne lit ni n'écrit rien : ni R2, ni base, ni clé existante.
 */
export async function genererFicheLoiIaNeutre(): Promise<Buffer> {
  const modele = modeleFiche(
    ficheLoiIaNeutre(),
    { prenom: "Axion-IA.com", nom: "", telephone: "", email: "" },
    { palette: "neutre", accord: "m", urlQr: "" },
  );
  return rendreFichePdf(modele, "bureau");
}
