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
import { useEffect, useRef, useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import {
  creerFicheEtPreparerContratAction,
  ouvrirDossierEtEnvoyerLienAction,
  type CreerFicheEtPreparerContrat,
  type EtatIssueApporteur,
} from "@/features/admin-rendezvous/issue-apporteur-actions";
import {
  apercuContratApporteurAction,
  type ApercuContratApporteur,
} from "@/features/admin-rendezvous/apercu-contrat-apporteur";

export function BoutonOuvrirDossierContrat({
  calendlyEventId,
  libelle = "Ouvrir le dossier et envoyer le contrat",
  secondaire = false,
  creerAvant = false,
  onDemarre,
  onEnvoye,
}: {
  readonly calendlyEventId: string;
  readonly libelle?: string;
  readonly secondaire?: boolean;
  readonly creerAvant?: boolean;
  /** Appelé au lancement de la création : le parent garde alors le parcours monté. */
  readonly onDemarre?: () => void;
  /** Appelé après un envoi réussi, avec le message du serveur (la liste le garde affiché). */
  readonly onEnvoye?: (message: string) => void;
}): React.ReactElement {
  const router = useRouter();
  const [apercu, setApercu] = useState<ApercuContratApporteur | null>(null);
  const [retour, setRetour] = useState<EtatIssueApporteur | null>(null);
  const [ficheCreee, setFicheCreee] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [action, setAction] = useState<"apercu" | "envoi">("apercu");
  const [enCours, lancer] = useTransition();
  const sectionRef = useRef<HTMLElement | null>(null);
  const boutonRef = useRef<HTMLButtonElement | null>(null);
  const focusAuBouton = useRef(false);
  const retourRef = useRef<HTMLParagraphElement | null>(null);

  // Clavier : l'aperçu reçoit le focus quand il s'ouvre ; « Annuler » le rend au bouton.
  useEffect(() => {
    if (apercu?.etat === "apercu") sectionRef.current?.focus();
    else if (focusAuBouton.current) {
      focusAuBouton.current = false;
      boutonRef.current?.focus();
    }
  }, [apercu]);

  // Après l'envoi, le bouton disparaît : le focus passe au message de retour.
  useEffect(() => {
    if (retour && retour.etat !== "initial") retourRef.current?.focus();
  }, [retour]);

  function voir(): void {
    setRetour(null);
    setAction("apercu");
    lancer(async () => {
      if (creerAvant && !ficheCreee) {
        onDemarre?.();
        const r: CreerFicheEtPreparerContrat = await creerFicheEtPreparerContratAction({
          calendlyEventId,
        });
        setFicheCreee(r.ficheCreee);
        setApercu(r);
        return;
      }
      setApercu(await apercuContratApporteurAction({ calendlyEventId }));
    });
  }

  function confirmer(): void {
    setAction("envoi");
    lancer(async () => {
      const r = await ouvrirDossierEtEnvoyerLienAction({ calendlyEventId });
      focusAuBouton.current = true;
      setApercu(null);
      if (r.etat === "ok") {
        setEnvoye(true);
        setRetour(r);
        onEnvoye?.(r.message);
        router.refresh();
      } else if (r.etat === "erreur" && ficheCreee) {
        setRetour({ etat: "erreur", message: avecFicheCreee(r.message) });
      } else {
        setRetour(r);
      }
    });
  }

  function annuler(): void {
    focusAuBouton.current = true;
    setApercu(null);
    // La fiche existe déjà : on rafraîchit pour que l'écran la montre.
    if (ficheCreee) router.refresh();
  }

  // Rien n'est parti avant « Confirmer » : le réessai n'est pas un « renvoi ».
  const libelleBouton = ficheCreee ? "Réessayer l'envoi du lien" : libelle;
  const avecFicheCreee = (message: string): string =>
    message.startsWith("Fiche créée") ? message : `Fiche créée, lien non parti. ${message}`;

  // Les mêmes deux boutons en haut (collés, visibles dès que l'aperçu est chargé) et en bas :
  // l'aperçu est long, « Confirmer » ne doit pas finir hors de l'écran.
  const barreActions = (enHaut: boolean): React.ReactElement => (
    <div
      data-barre-actions={enHaut ? "haut" : "bas"}
      className={
        enHaut
          ? "sticky top-0 z-[1] flex flex-wrap items-center gap-[var(--space-admin-3)] border-b border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] py-[var(--space-admin-2)]"
          : "flex flex-wrap items-center gap-[var(--space-admin-3)]"
      }
    >
      <button type="button" className="admin-button" onClick={confirmer} disabled={enCours}>
        {enCours ? "Envoi…" : "Confirmer : ouvrir le dossier et envoyer"}
      </button>
      <button type="button" className="admin-button-secondary" onClick={annuler} disabled={enCours}>
        Annuler
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      {apercu?.etat === "apercu" ? (
        <section
          ref={sectionRef}
          tabIndex={-1}
          aria-label="Aperçu de l'e-mail"
          className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
        >
          {barreActions(true)}
          <p role="status">
            Ce clic ouvre le dossier de la personne et envoie cet e-mail avec le lien du contrat.
          </p>
          <LecteurEmail apercu={apercu.apercu} titre={`Aperçu : ${apercu.sujet}`} liensInertes />
          {barreActions(false)}
        </section>
      ) : envoye ? null : (
        <div>
          <button
            type="button"
            className={secondaire ? "admin-button-secondary" : "admin-button"}
            onClick={voir}
            disabled={enCours}
            ref={boutonRef}
          >
            {enCours
              ? action === "envoi"
                ? "Envoi du lien…"
                : "Préparation de l'aperçu…"
              : libelleBouton}
          </button>
        </div>
      )}
      {apercu?.etat === "erreur" ? (
        <p role="alert" className="text-[color:var(--color-admin-danger)]">
          {ficheCreee ? avecFicheCreee(apercu.message) : apercu.message}
        </p>
      ) : null}
      {retour && retour.etat !== "initial" ? (
        <p
          ref={retourRef}
          tabIndex={-1}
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
