// Carte « appel réel » d'une demande, branchée dans les deux vues (ancienne et V10). Serveur, AUCUN JavaScript client
// nouveau : les formulaires sont des formulaires natifs (champs cachés id, jeton, demandeId, cleEnvoi, prolongationsVues),
// l'îlot de `CarteAppel` existait déjà. En lecture seule (console), aucun formulaire.
import { randomUUID } from "node:crypto";

import { ADRESSE_CONTACT } from "../textes";
import {
  demanderMessageAppel,
  noterContactAppel,
  noterEssaiAppel,
  prendreAppel,
} from "./appel/appel-actions";
import { CarteAppel } from "./appel/CarteAppel";
import { Cachés } from "./appel/champs-appel";
import { FeuilleContact } from "./appel/FeuilleContact";
import { FeuilleEssai } from "./appel/FeuilleEssai";
import { FeuilleMessage } from "./appel/FeuilleMessage";
import { BoutonEnvoi } from "./appel/IlotAppel";
import { resultatPourCarte, type ResultatLu } from "./appel/lecture-resultat";
import { vueCarteAppel } from "./appel/appel-vue";
import { TEXTES_APPEL as T } from "./appel/textes-appel";
import type { DemandeEspace } from "./types";

export function CarteAppelEspace({
  d,
  maintenant,
  dossier,
  resultat = null,
}: {
  d: DemandeEspace;
  maintenant: Date;
  /** Le dossier et son lien personnel ; `null` en console (lecture seule). */
  dossier: { id: string; jeton: string } | null;
  resultat?: ResultatLu | null;
}) {
  const appel = d.appel;
  if (!appel) return null;
  const peutAgir = dossier !== null;
  const vue = vueCarteAppel(appel, maintenant, peutAgir);
  const cleEnvoi = randomUUID();
  const champs = dossier ? { dossier } : {};
  return (
    <CarteAppel
      appel={appel}
      creeAt={d.creeAt}
      maintenant={maintenant}
      demandeId={d.id}
      peutAgir={peutAgir}
      resultat={resultatPourCarte(resultat, d.id, vue)}
      lienEcrire={`mailto:${ADRESSE_CONTACT}`}
      gestePrendre={
        peutAgir ? (
          <form action={prendreAppel} className="grid gap-3">
            <Cachés demandeId={d.id} cleEnvoi={cleEnvoi} {...champs} />
            <BoutonEnvoi libelle={T.jePrends} enCours={T.formulaires.commun.enCours} />
          </form>
        ) : null
      }
      gesteContact={
        peutAgir ? (
          <FeuilleContact
            action={noterContactAppel}
            demandeId={d.id}
            cleEnvoi={cleEnvoi}
            contactNom={appel.coordonnees?.contact}
            {...champs}
          />
        ) : null
      }
      gesteEssai={
        peutAgir ? (
          <FeuilleEssai
            action={noterEssaiAppel}
            demandeId={d.id}
            cleEnvoi={cleEnvoi}
            prolongationsVues={appel.prolongations}
            {...champs}
          />
        ) : null
      }
      gesteMessage={
        peutAgir ? (
          <FeuilleMessage
            action={demanderMessageAppel}
            demandeId={d.id}
            cleEnvoi={cleEnvoi}
            {...champs}
          />
        ) : null
      }
    />
  );
}
