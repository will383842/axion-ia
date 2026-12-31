/**
 * Page d'un cas concret (refonte 2027) : choisit le gabarit d'après le gain principal, pose le JSON-LD.
 * Composant SERVEUR. Reçoit un cas PUBLIÉ (la route a déjà répondu 404 sinon).
 */
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { FeuillesPartenairesHorsBlog } from "@/components/partenaires/EncartsParrainage";
import { gabaritDuGain, type Gabarit } from "@/lib/cas-concrets/gabarits";
import { jsonLdCas } from "@/lib/cas-concrets/seo";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";

import type { DonneesPageCas } from "./blocs";
import { GabaritCompte } from "./gabarits/Compte";
import { GabaritEquipe } from "./gabarits/Equipe";
import { GabaritJournee } from "./gabarits/Journee";
import { GabaritTableau } from "./gabarits/Tableau";
import { GabaritVitrine } from "./gabarits/Vitrine";

const GABARITS: Readonly<Record<Gabarit, (p: DonneesPageCas) => React.JSX.Element>> = {
  vitrine: GabaritVitrine,
  compte: GabaritCompte,
  equipe: GabaritEquipe,
  journee: GabaritJournee,
  tableau: GabaritTableau,
};

export function PageCas(donnees: DonneesPageCas) {
  const Corps = GABARITS[gabaritDuGain(donnees.cas.gain_principal)];
  return (
    <>
      <JsonLd graphe={jsonLdCas(donnees.cas, donnees.dates, donnees.enrichi)} />
      {parrainageActif() ? <FeuillesPartenairesHorsBlog /> : null}
      <Corps {...donnees} />
    </>
  );
}
