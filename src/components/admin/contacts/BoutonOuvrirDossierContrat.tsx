"use client";
// use-client: aperçu de l'e-mail à la demande, puis confirmation sans recharger la fiche.

// « Ouvrir le dossier et envoyer le contrat » — le geste de l'administrateur
// qui ouvre le dossier du réseau d'une personne RETENUE et envoie le lien du
// contrat. Sorti de `IssueEchangeApporteurForm` pour servir aussi le bandeau de
// la fiche (`BandeauProchaineEtape`).
//
// 🔑 JAMAIS D'ENVOI EN UN SEUL CLIC : le premier clic ouvre l'aperçu de
// l'e-mail (lecture seule) ; seul « Confirmer » appelle l'action existante
// `ouvrirDossierEtEnvoyerLienAction`, qui garde tous ses refus (dossier déjà
// ouvert, refusé ou résilié, réservé à l'administrateur).
//
// `creerAvant` : l'échange n'est rattaché à aucune fiche. Le premier clic crée
// la fiche (aucun e-mail) PUIS montre l'aperçu ; l'envoi reste le seul fait de
// « Confirmer ». Si la fiche est créée mais que l'e-mail échoue, on le dit
// (« Fiche créée, lien non parti ») et « Renvoyer le lien » rouvre l'aperçu.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import {
  creerFicheEtPreparerContratAction,
  ouvrirDossierEtEnvoyerLienAction,
  type EtatIssueApporteur,
} from "@/features/admin-rendezvous/issue-apporteur-actions";
import {
  apercuContratApporteurAction,
  type ApercuContratApporteur,
} from "@/features/admin-rendezvous/apercu-contrat-apporteur";

/** Retour de la création de fiche : celui de l'aperçu, plus l'état de la fiche. */
type RetourCreation = ApercuContratApporteur & { readonly ficheCreee: boolean };

export function BoutonOuvrirDossierContrat({
  calendlyEventId,
  libelle = "Ouvrir le dossier et envoyer le contrat",
  secondaire = false,
  creerAvant = false,
}: {
  readonly calendlyEventId: string;
  readonly libelle?: string;
  readonly secondaire?: boolean;
  readonly creerAvant?: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [apercu, setApercu] = useState<ApercuContratApporteur | null>(null);
  const [retour, setRetour] = useState<EtatIssueApporteur | null>(null);
  const [ficheCreee, setFicheCreee] = useState(false);
  const [enCours, lancer] = useTransition();

  function voir(): void {
    setRetour(null);
    lancer(async () => {
      if (creerAvant && !ficheCreee) {
        const r: RetourCreation = await creerFicheEtPreparerContratAction({ calendlyEventId });
        setFicheCreee(r.ficheCreee);
        setApercu(r);
        return;
      }
      setApercu(await apercuContratApporteurAction({ calendlyEventId }));
    });
  }

  function confirmer(): void {
    lancer(async () => {
      const r = await ouvrirDossierEtEnvoyerLienAction({ calendlyEventId });
      setApercu(null);
      if (r.etat === "ok") {
        setRetour(r);
        router.refresh();
      } else {
        setRetour(
          ficheCreee
            ? { etat: "erreur", message: `Fiche créée, lien non parti. ${r.message}` }
            : r,
        );
      }
    });
  }

  function annuler(): void {
    setApercu(null);
    // La fiche existe déjà : on rafraîchit pour que l'écran la montre.
    if (ficheCreee) router.refresh();
  }

  const libelleBouton = ficheCreee ? "Renvoyer le lien" : libelle;

  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      {apercu?.etat === "apercu" ? (
        <section
          aria-label="Aperçu de l'e-mail"
          className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
        >
          <p role="status">
            Ce clic ouvre le dossier de la personne et envoie cet e-mail avec le lien du contrat.
          </p>
          <LecteurEmail apercu={apercu.apercu} titre={`Aperçu : ${apercu.sujet}`} liensInertes />
          <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
            <button type="button" className="admin-button" onClick={confirmer} disabled={enCours}>
              {enCours ? "Envoi…" : "Confirmer : ouvrir le dossier et envoyer"}
            </button>
            <button
              type="button"
              className="admin-button-secondary"
              onClick={annuler}
              disabled={enCours}
            >
              Annuler
            </button>
          </div>
        </section>
      ) : (
        <div>
          <button
            type="button"
            className={secondaire ? "admin-button-secondary" : "admin-button"}
            onClick={voir}
            disabled={enCours}
          >
            {enCours ? "Préparation de l'aperçu…" : libelleBouton}
          </button>
        </div>
      )}
      {apercu?.etat === "erreur" ? (
        <p role="alert" className="text-[color:var(--color-admin-danger)]">
          {ficheCreee ? `Fiche créée, lien non parti. ${apercu.message}` : apercu.message}
        </p>
      ) : null}
      {retour && retour.etat !== "initial" ? (
        <p
          role={retour.etat === "ok" ? "status" : "alert"}
          className={
            retour.etat === "ok"
              ? "text-[color:var(--color-admin-success)]"
              : "text-[color:var(--color-admin-danger)]"
          }
        >
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
