/** Porte formateur v2027 : la carte commune, le formulaire de connexion existant inchangé. */
import { CartePorte2027 } from "@/components/pages-2027/portes/CartePorte2027";
import { FormateurLoginForm } from "@/components/espace-formateur/FormateurLoginForm";

import { AIDE, ALERTES, H1, KICK, PHRASE } from "./contenu-2027";

export function PorteFormateur2027({ erreur }: { erreur?: string | undefined }) {
  const alerte = erreur === "session" || erreur === "lien_invalide" ? ALERTES[erreur] : null;
  return (
    <CartePorte2027
      cle="porte-formateur"
      kick={KICK}
      titre={H1}
      phrase={PHRASE}
      alerte={alerte}
      aide={AIDE}
    >
      <FormateurLoginForm />
    </CartePorte2027>
  );
}
