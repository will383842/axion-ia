// Carte « appel réel » d'une demande, branchée dans les deux vues (ancienne et V10). Composant serveur : les formulaires sont
// natifs (champs cachés id, jeton, demandeId, cleEnvoi, prolongationsVues). Le JavaScript client est l'îlot de `CarteAppel`
// (décompte, bouton d'envoi, focus du bandeau), qui entre ainsi dans le paquet de cette page (mesuré par `bundle:apporteur`). En lecture seule (console), aucun formulaire.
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
import { capacitesGestes } from "./appel/gestes";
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
  messageDisponible = true,
}: {
  d: DemandeEspace;
  maintenant: Date;
  /** Le dossier et son lien personnel ; `null` en console (lecture seule). */
  dossier: { id: string; jeton: string } | null;
  resultat?: ResultatLu | null;
  /** Réception « appel » allumée : éteinte, « demander le message » ne mène qu'à un refus, donc il n'est pas proposé. */
  messageDisponible?: boolean;
}) {
  const appel = d.appel;
  if (!appel) return null;
  const peutAgir = dossier !== null;
  const vue = vueCarteAppel(appel, maintenant, peutAgir);
  const champs = dossier ? { dossier } : {};
  // Pas de bouton qui mène à un refus certain : « demander le message » n'est proposé que si le serveur sait le faire.
  const peutDemanderMessage = peutAgir && messageDisponible && capacitesGestes().demanderMessage;
  return (
    <CarteAppel
      appel={appel}
      creeAt={d.creeAt}
      maintenant={maintenant}
      demandeId={d.id}
      peutAgir={peutAgir}
      resultat={resultatPourCarte(resultat, d.id, vue)}
      lienEcrire={`mailto:${ADRESSE_CONTACT}`}
      {...(dossier
        ? { lienSuite: `/apporteur/dossier/${dossier.id}/${dossier.jeton}/entreprises` }
        : {})}
      gestePrendre={
        peutAgir ? (
          <form action={prendreAppel} className="grid gap-3">
            <Cachés demandeId={d.id} cleEnvoi={randomUUID()} {...champs} />
            <BoutonEnvoi libelle={T.jePrends} enCours={T.formulaires.commun.enCours} />
          </form>
        ) : null
      }
      gesteContact={
        peutAgir ? (
          <FeuilleContact
            action={noterContactAppel}
            demandeId={d.id}
            cleEnvoi={randomUUID()}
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
            cleEnvoi={randomUUID()}
            prolongationsVues={appel.prolongations}
            {...champs}
          />
        ) : null
      }
      gesteMessage={
        peutDemanderMessage ? (
          <FeuilleMessage
            action={demanderMessageAppel}
            demandeId={d.id}
            cleEnvoi={randomUUID()}
            {...champs}
          />
        ) : null
      }
    />
  );
}
