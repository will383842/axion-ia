/** « Accéder à mes ressources » v2027 (maquette-espace-ressources, écrans connexion et lien refusé). Formulaire existant. */
import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { Icone } from "@/components/espace-ressources/v2027/Icone";
import { RessourcesLoginForm } from "@/components/espace-ressources/RessourcesLoginForm";

import { TEXTES_CONNEXION } from "../../_v2027/contenu-2027";

export function Connexion2027({ lienInvalide }: { lienInvalide: boolean }) {
  return (
    <Chassis
      cle="espace-ressources"
      libelle="Espace ressources"
      scene="connexion"
      feuillesEnPlus={["ressources-attestation"]}
    >
      <RessourcesLoginForm
        v2027
        iconeEnvoi={<Icone nom="mail" />}
        iconeEnvoye={<Icone nom="ok" />}
        entete={
          <header className="pt">
            <h1>
              {TEXTES_CONNEXION.titre.avant}
              <em>{TEXTES_CONNEXION.titre.accent}</em>
            </h1>
            <p>{TEXTES_CONNEXION.phrase}</p>
          </header>
        }
        avant={
          lienInvalide ? (
            <p role="alert" className="msg err" style={{ marginTop: 0 }}>
              <Icone nom="alert" />
              {TEXTES_CONNEXION.erreur}
            </p>
          ) : null
        }
        apres={
          lienInvalide ? null : (
            <p className="micro">
              Vos supports, programmes et livrables <span className="nw">Axion-IA.com</span>, à
              portée de main.
            </p>
          )
        }
      />
    </Chassis>
  );
}
