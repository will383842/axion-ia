// Les déclarations de l'apporteur (siennes seulement), avec leur état. Composant SERVEUR.

import type { EtatPrestation } from "@/features/apporteurs-reseau/prestation-presentation";
import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-regles";

import { BlocLienReservation } from "./BlocLienReservation";
import {
  SEUIL_PASTILLE_ORANGE_JOURS,
  TEXTES_DECLARATION as T,
  texteEtatAvecReste,
} from "./textes-declaration";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

const STYLE: Record<EtatDeclaration, string> = {
  a_l_etude: "bg-sand text-fg",
  sans_reponse: "bg-sand text-fg",
  reservee: "bg-sage-soft text-sage",
  confirmee: "bg-sage-soft text-sage",
  non_disponible: "bg-terracotta-soft text-terracotta-deep",
  en_attente: "bg-sand text-fg",
  expiree: "bg-sand text-fg-soft",
  terminee: "bg-sand text-fg-soft",
  validee: "bg-sage-soft text-sage",
};

/** Réservée à 10 jours ou moins de son terme : pastille orange (jetons de la charte). */
function pastille(etat: EtatDeclaration, joursRestants: number | null | undefined): string {
  return etat === "reservee" &&
    joursRestants != null &&
    joursRestants <= SEUIL_PASTILLE_ORANGE_JOURS
    ? "bg-terracotta-soft text-terracotta-deep"
    : STYLE[etat];
}

/** « 05/04/2027 », heure de Paris. */
const dateCourte = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const date = (d: Date): string => jourEnLettres(jourParisDe(d), true);

export function ListeDeclarations({
  declarations,
  contratDepuis2_8 = false,
  prenomApporteur = "",
  peutDeclarer = false,
}: {
  /** Vrai dans l'espace de l'apporteur seulement : la console est en lecture seule. */
  peutDeclarer?: boolean;
  /** Prénom de l'apporteur : signature des messages du lien de réservation. */
  prenomApporteur?: string;
  /**
   * Contrat signé en 2.8 ou après, où la commission ne dépend
   * plus de la réalisation de la prestation (art. 4.2) : aucune ligne « réalisée / en attente ».
   * Les apporteurs restés en 2.6 gardent leurs lignes d'origine.
   */
  contratDepuis2_8?: boolean;
  declarations: ReadonlyArray<{
    id: string;
    denomination: string;
    recueAt: Date;
    etat: EtatDeclaration;
    /** Fin de la réservation (réservée ou expirée). */
    jusquAu: Date | null;
    /** Jours de Paris restant pour un rendez-vous (0 = dernier jour), calculé côté serveur. */
    joursRestants?: number | null;
    /** Un rendez-vous est pris et pas encore validé. */
    rendezVousPris?: true;
    /** La prestation commandée : en attente de réalisation, réalisée, ou rien encore. */
    prestation: EtatPrestation;
    /** A1.7 : commission en attente de qualification « hors grille ». */
    horsGrille?: boolean;
    /** Entreprise déclarée sous un avenant 2.8 ou après : pas de ligne « prestation ». */
    sansRealisation?: true;
    /** Lien personnel de réservation (calculé côté serveur, interrupteur allumé, déclaration réservée). */
    lienReservation?: string;
    redeclarableJusquAu?: Date;
  }>;
}) {
  return (
    <section className="mt-5" aria-labelledby="liste-declarations">
      <h2 id="liste-declarations" className="font-serif text-[22px] font-medium">
        {T.listeTitre}
      </h2>
      {declarations.length === 0 ? (
        <p className="text-fg-soft mt-2 text-[16px]">{T.listeVide}</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {declarations.map((d) => (
            <li
              key={d.id}
              className={`bg-paper border-border flex min-w-0 items-start justify-between gap-3 rounded-2xl border ${d.lienReservation || d.redeclarableJusquAu ? "flex-wrap p-4" : "p-4"}`}
            >
              <div className="min-w-0">
                <p className="text-[17px] font-bold break-words">{d.denomination}</p>
                <p className="text-fg-soft text-[15px]">{date(d.recueAt)}</p>
                {d.prestation && !contratDepuis2_8 && !d.sansRealisation ? (
                  <p className="text-fg-soft text-[15px]">
                    {d.prestation.etat === "realisee"
                      ? T.prestationRealisee(date(d.prestation.le))
                      : T.prestationEnAttente}
                  </p>
                ) : null}
                {d.horsGrille ? <p className="text-fg-soft text-[15px]">{T.horsGrille}</p> : null}
              </div>
              {d.redeclarableJusquAu ? (
                <div className="w-full basis-full">
                  <p className="text-[18px] font-bold">
                    {T.deNouveauDisponible(date(d.redeclarableJusquAu))}
                  </p>
                  {peutDeclarer ? (
                    <a
                      href="#declarer"
                      className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
                    >
                      {T.declarer}
                      <span className="sr-only"> : {d.denomination}</span>
                    </a>
                  ) : null}
                </div>
              ) : (
                <span
                  className={`${pastille(d.etat, d.joursRestants)} rounded-full px-3 py-1 text-[18px] font-bold`}
                >
                  {texteEtatAvecReste(
                    d.etat,
                    d.jusquAu,
                    d.joursRestants,
                    dateCourte,
                    d.rendezVousPris,
                  )}
                </span>
              )}
              {d.lienReservation ? (
                <div className="w-full basis-full">
                  <details className="mt-1">
                    <summary className="text-terracotta-deep min-h-[44px] cursor-pointer text-[18px] font-bold">
                      Lien de réservation pour cette entreprise
                      <span className="sr-only"> : {d.denomination}</span>
                    </summary>
                    <BlocLienReservation
                      uid={d.id}
                      prenom=""
                      entreprise={d.denomination}
                      lien={d.lienReservation}
                      prenomApporteur={prenomApporteur}
                    />
                  </details>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
