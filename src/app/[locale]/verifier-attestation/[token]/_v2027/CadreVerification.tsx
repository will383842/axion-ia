/**
 * Cadre commun aux états de la vérification : châssis, titre de page unique, illustration de l'état à côté du texte.
 * La scène à coche verte (`attestation`) est réservée au document valable. SERVEUR seulement.
 */
import type { ReactNode } from "react";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";

import { SceneStatut, type EtatScene } from "./SceneStatut";

const COMMUN = {
  cle: "verifier-attestation",
  libelle: "Vérification de document",
  feuillesEnPlus: ["ressources-attestation"],
  // Page publique dont le pied du site est masqué : les mentions légales restent accessibles.
  pied: "long",
} as const;

/** Deux zones, comme la scène du châssis : le bloc sort de la colonne de lecture (640 px) et reste centré. */
const LARGEUR = "min(1116px, 100vw - 32px)";
const DUO = {
  width: LARGEUR,
  maxWidth: "none",
  marginInline: `calc(50% - ${LARGEUR} / 2)`,
  paddingInline: 0,
} as const;

export function CadreVerification({
  etat,
  children,
}: {
  etat: "valide" | EtatScene;
  children: ReactNode;
}) {
  const corps = (
    <>
      <div className="pt">
        <h1>
          Vérification de <em>document</em>
        </h1>
      </div>
      {children}
    </>
  );
  const props = { ...COMMUN, feuillesEnPlus: [...COMMUN.feuillesEnPlus] };
  if (etat === "valide")
    return (
      <Chassis {...props} scene="attestation">
        {corps}
      </Chassis>
    );
  return (
    <Chassis {...props}>
      <div className="us-duo" style={DUO}>
        <div className="mn" style={{ paddingInline: 0, maxWidth: "none" }}>
          {corps}
        </div>
        <div className="us-vis">
          <SceneStatut etat={etat} />
        </div>
      </div>
    </Chassis>
  );
}
