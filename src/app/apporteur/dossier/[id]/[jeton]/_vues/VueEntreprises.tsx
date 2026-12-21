// La vue « Entreprises » de l'espace d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 3) :
// la déclaration d'une entreprise et la liste de SES déclarations. Rendue par la page de
// l'apporteur et par la route console (lecture seule, sans jeton). En console, le
// formulaire de déclaration est remplacé par l'encart inerte `ActionReservee` ; la liste,
// elle, est identique (du texte seulement).

import {
  lireDeclarationsDe,
  type DeclarationVue,
} from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { reservationSuffitActive } from "@/features/apporteurs-reseau/interrupteur-reservation-suffit";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";

import { EspaceCadre } from "../EspaceCadre";
import { ListeDeclarations } from "../ListeDeclarations";
import { lignesComment } from "../textes-comment";
import { ActionReservee } from "./ActionReservee";
import type { ContexteEspace } from "./contexte";
import { TEXTES_VUES_CONSOLE } from "./textes-vues-console";

const TITRE = "Mes entreprises";

export async function VueEntreprises({
  dossier,
  contexte,
  declaration,
  liensReservation,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /**
   * Le formulaire de déclaration (composant client), construit par la PAGE de l'apporteur à
   * partir des lignes « comment ça marche » : cette vue n'importe pas ce composant, donc la page
   * console (lecture seule) n'embarque pas le formulaire. Ignoré en console. (Elle importe en revanche
   * `ListeDeclarations`, composant client, qui porte le bloc du lien de réservation : repliée tant
   * qu'aucun lien n'est passé, la liste reste du texte.)
   */
  declaration?: (lignes: ReturnType<typeof lignesComment>) => React.ReactNode;
  /**
   * Lien personnel de réservation par déclaration (id → adresse), calculé côté serveur par la PAGE de l'apporteur,
   * seulement si `lienReservationActif()`. Absent = rendu identique à celui d'avant ; jamais passé en console.
   */
  liensReservation?: (
    declarations: readonly DeclarationVue[],
  ) => Promise<ReadonlyMap<string, string>>;
}): Promise<React.JSX.Element> {
  const declarations = await lireDeclarationsDe(dossier.id);
  const liens = liensReservation ? await liensReservation(declarations) : undefined;
  // Contrat signé en 2.11 ET « la réservation suffit » en service (et règle en vigueur) : textes de la 2.11.
  // `regleAttribution` est lu par `lireDossier` SANS l'option « la réservation suffit » : il vaut « rendez_vous » (ou
  // null), jamais « reservation ». On ne teste donc que sa présence (règle par rendez-vous en vigueur) ; c'est le
  // contrat signé en 2.11 et l'interrupteur qui décident du texte.
  const reservation2_11 =
    dossier.contratSigne2_11 === true &&
    dossier.regleAttribution != null &&
    reservationSuffitActive();
  const liste = (
    <ListeDeclarations
      declarations={declarations.map((d) => {
        const lien = liens?.get(d.id);
        return lien ? { ...d, lienReservation: lien } : d;
      })}
      contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
      prenomApporteur={dossier.prenom}
    />
  );

  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      <section id="declarer" className="mt-4">
        {contexte.mode === "apporteur" && declaration ? (
          declaration(
            lignesComment(
              dossier.regleAttribution ?? null,
              PROTECTION_MOIS,
              RESERVATION_PROVISOIRE_JOURS,
              reservation2_11,
            ),
          )
        ) : (
          <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
        )}
      </section>

      {liste}
    </EspaceCadre>
  );
}
