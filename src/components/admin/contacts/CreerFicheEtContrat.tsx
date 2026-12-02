"use client";
// use-client: garde le parcours « créer la fiche, voir l'aperçu, confirmer » monté.

// Pourquoi ce composant est HORS de `CalendlyEventEditor` : la création de la fiche
// revalide la page ; `creationFiche` redevient alors nul et l'éditeur est remonté
// (sa `key` suit `updatedAt`). Le bouton et son aperçu y seraient démontés avant
// « Confirmer ». Ici, une fois le parcours lancé, il reste affiché.

import { useState } from "react";

import { BoutonOuvrirDossierContrat } from "@/components/admin/contacts/BoutonOuvrirDossierContrat";

export function CreerFicheEtContrat({
  calendlyEventId,
  creationPossible,
  peutEnvoyer,
}: {
  readonly calendlyEventId: string;
  /** Une fiche est proposée pour ce rendez-vous (rattaché à rien, non annulé). */
  readonly creationPossible: boolean;
  /** Droit d'envoyer le contrat (« contresigner »). */
  readonly peutEnvoyer: boolean;
}): React.ReactElement | null {
  const [demarre, setDemarre] = useState(false);
  if (!peutEnvoyer || (!creationPossible && !demarre)) return null;
  return (
    <div className="mb-3">
      <BoutonOuvrirDossierContrat
        calendlyEventId={calendlyEventId}
        creerAvant
        libelle="Créer la fiche et préparer le contrat"
        onDemarre={() => setDemarre(true)}
      />
    </div>
  );
}
