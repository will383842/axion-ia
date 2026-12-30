// Fiche apporteur : le bloc « Page équipe » (lecture seule). Aucun nom de famille : la page publique ne porte
// que le prénom, et ce bloc ne montre que des faits (état, photo, accord, retrait).

import Link from "next/link";

import { MOTIFS_RETRAIT } from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/photos/libelles";

import { AdminCard } from "@/components/admin/ui";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import type {
  EtatPageEquipe,
  FicheEquipeALier,
  PageEquipeDeLApporteur,
} from "@/features/apporteurs-reseau/page-equipe-console";

import { phraseMotifSansInvitation } from "@/features/apporteurs-reseau/page-equipe-invitation-motifs";
import { MOTIFS_RETRAIT_PHOTO_CONSOLE } from "@/features/apporteurs-reseau/page-equipe-regles";
import {
  demanderNouvelAccordAction,
  inviterACreerSaPageAction,
} from "@/server/actions/equipe/page-equipe-invitation";

import { PhotoPageEquipe } from "./PhotoPageEquipe";
import { RelierFicheEquipe } from "./RelierFicheEquipe";
import { formatJourIsoParis } from "@/lib/format-date-fr";

const ETAT: Record<EtatPageEquipe, string> = {
  aucune: "Aucune page demandée",
  en_relecture: "En relecture (à valider dans la console)",
  brouillon: "Brouillon (non publiée)",
  apercu_personne: "Aperçu chez l'apporteur (pas encore envoyé à la console)",
  en_ligne: "En ligne",
  retiree: "Retirée",
};

const PHOTO: Record<PageEquipeDeLApporteur["photo"], string> = {
  aucune: "Aucune photo",
  a_valider: "À valider",
  validee: "Validée",
  a_refaire: "À refaire",
};

const RETRAIT: Record<string, string> = {
  personne: "à la demande de l'apporteur",
  fin_contrat: "à la fin du contrat",
  retrait_reseau: "au retrait du réseau",
  admin: "par Axion-IA.com",
};

const JOUR = (d: Date) => formatJourIsoParis(d);

export function BlocPageEquipe({
  page,
  base,
  peutOuvrir,
  peutPhoto = false,
  apporteurId,
  candidats = [],
}: {
  page: PageEquipeDeLApporteur;
  /** `/fr/<adminPrefix>` */
  base: string;
  /** Le lien vers la fiche collaborateur est réservé aux administrateurs. */
  peutOuvrir: boolean;
  /** Même garde que la photo de l'en-tête (`peutVoirPhotoApporteur`) : voir la photo et la retirer. */
  peutPhoto?: boolean;
  apporteurId?: string;
  /** Fiches équipe non reliées (administrateurs seulement), pour « Relier ». */
  candidats?: readonly FicheEquipeALier[];
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Page équipe</h2>
      <dl className="space-y-1">
        <div>
          <dt className="inline font-semibold">État : </dt>
          <dd className="inline">{ETAT[page.etat]}</dd>
        </div>
        {page.etat !== "aucune" ? (
          <>
            <div>
              <dt className="inline font-semibold">Photo : </dt>
              <dd className="inline">{PHOTO[page.photo]}</dd>
              {page.motifPhoto ? (
                <dd className="block">Motif du refus : {page.motifPhoto}</dd>
              ) : null}
              {peutPhoto &&
              apporteurId &&
              page.membreId &&
              page.photoAffichee &&
              page.photo !== "aucune" ? (
                <dd className="block">
                  <PhotoPageEquipe
                    membreId={page.membreId}
                    apporteurId={apporteurId}
                    etat={page.photo}
                    photoVue={page.photoVue ?? ""}
                    motifs={MOTIFS_RETRAIT_PHOTO_CONSOLE.map((code) => ({
                      code,
                      libelle: MOTIFS_RETRAIT[code],
                    }))}
                  />
                </dd>
              ) : null}
            </div>
            {page.accordLe ? (
              <div>
                <dt className="inline font-semibold">Accord donné le : </dt>
                <dd className="inline">
                  {JOUR(page.accordLe)}
                  {page.accordVersion ? ` (version ${page.accordVersion})` : ""}
                </dd>
              </div>
            ) : null}
            {page.etat === "retiree" && page.retireLe ? (
              <div>
                <dt className="inline font-semibold">Retirée le : </dt>
                <dd className="inline">
                  {JOUR(page.retireLe)}
                  {page.retirePar && RETRAIT[page.retirePar] ? ` (${RETRAIT[page.retirePar]})` : ""}
                  {page.retirePar === "admin" ? (
                    <p>Aucun e-mail n&apos;a prévenu la personne. Écrivez-lui.</p>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </>
        ) : null}
      </dl>
      {peutPhoto && apporteurId && page.etat !== "aucune" && consoleV10Active() ? (
        <p>
          <Link
            className="inline-flex min-h-[44px] items-center underline"
            href={`${base}/apporteurs/photos/${apporteurId}`}
          >
            Historique des photos
          </Link>
        </p>
      ) : null}
      {page.refusLe ? (
        <p className="mt-1">A indiqué ne pas souhaiter de page (le {JOUR(page.refusLe)}).</p>
      ) : null}
      {page.invitationAutoDepuis !== undefined ? (
        <p className="mt-1">
          {page.invitationAutoDepuis
            ? `Invitation automatique : allumée depuis le ${JOUR(page.invitationAutoDepuis)}`
            : "Invitation automatique : éteinte"}
        </p>
      ) : null}
      {peutOuvrir && apporteurId && page.invitationAllumee ? (
        <div className="mt-2 space-y-1">
          {page.derniereInvitationPage ? (
            <p>Invitation envoyée le {JOUR(page.derniereInvitationPage)}</p>
          ) : null}
          {page.invitable === "ok" ? (
            <form
              action={async () => {
                "use server";
                await inviterACreerSaPageAction(apporteurId);
              }}
            >
              <button type="submit" className="underline">
                Inviter à créer sa page
              </button>
            </form>
          ) : page.invitable ? (
            <p>{phraseMotifSansInvitation(page.invitable)}</p>
          ) : null}
          {page.accordARenouveler ? (
            <form
              action={async () => {
                "use server";
                await demanderNouvelAccordAction(apporteurId);
              }}
            >
              <button type="submit" className="underline">
                Demander le nouvel accord
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
      {peutOuvrir && apporteurId && page.etat === "aucune" ? (
        <RelierFicheEquipe apporteurId={apporteurId} candidats={candidats} />
      ) : null}
      {peutOuvrir && page.membreId ? (
        <p className="mt-2">
          <Link className="underline" href={`${base}/collaborateurs/${page.membreId}`}>
            Ouvrir la fiche collaborateur
          </Link>
          {page.etat === "en_relecture" ? (
            <>
              {" · "}
              <Link className="underline" href={`${base}/collaborateurs/a-valider`}>
                Écran « À valider »
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </AdminCard>
  );
}
