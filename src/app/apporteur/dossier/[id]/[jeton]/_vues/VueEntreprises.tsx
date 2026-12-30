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
import { TEXTES_DECLARATION } from "../textes-declaration";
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
   * `ListeDeclarations`, composant serveur : dans le bloc du lien de réservation, seul le bouton
   * « Copier » est un composant client.)
   */
  declaration?: (
    lignes: ReturnType<typeof lignesComment>,
    options: { replie: boolean },
  ) => React.ReactNode;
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
      peutDeclarer={contexte.mode === "apporteur"}
    />
  );

  // Dès qu'il y a au moins une déclaration : bouton vers le formulaire, la liste, le formulaire, puis
  // l'explication repliée. Sans déclaration : page strictement identique à celle d'avant.
  const listeEnHaut = declarations.length > 0;

  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      {listeEnHaut ? (
        <p className="mt-4">
          <a
            href="#declarer"
            className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto"
          >
            {TEXTES_DECLARATION.titre}
          </a>
        </p>
      ) : null}
      {listeEnHaut ? liste : null}
      <section
        id="declarer"
        className={listeEnHaut ? "mt-4 scroll-mt-[72px] min-[900px]:scroll-mt-4" : "mt-4"}
      >
        {contexte.mode === "apporteur" && declaration ? (
          declaration(
            lignesComment(
              dossier.regleAttribution ?? null,
              PROTECTION_MOIS,
              RESERVATION_PROVISOIRE_JOURS,
              reservation2_11,
            ),
            { replie: listeEnHaut },
          )
        ) : (
          <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
        )}
      </section>

      {listeEnHaut ? null : liste}
    </EspaceCadre>
  );
}
