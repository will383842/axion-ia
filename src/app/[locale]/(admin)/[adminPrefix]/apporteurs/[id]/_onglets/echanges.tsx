// Fiche apporteur : onglet « Échanges » (sorti tel quel de `page.tsx`).
import { EmailsEnvoyesApporteur } from "@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur";
import { lireEmailsEnvoyesDeLApporteur } from "@/features/admin-emails/emails-de-l-apporteur";
import { BlocRendezVousCalendly } from "@/components/admin/apporteurs/fiche/BlocRendezVousCalendly";
import { lireRendezVousCalendlyDeLaFiche } from "@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche";
import { DocumentsRemis } from "@/components/admin/apporteurs/fiche/DocumentsRemis";
import { lireDocumentsRemisDeLApporteur } from "@/features/apporteurs-reseau/documents-annexes-console";
import { HistoriqueEmails } from "@/components/admin/apporteurs/fiche/HistoriqueEmails";
import { MessagesRecus } from "@/components/admin/apporteurs/fiche/MessagesRecus";
import { lireMessagesRecus } from "@/features/apporteurs-reseau/messages-recus";
import { marquerMessageReponduAction } from "@/features/apporteurs-reseau/actions-messages";
import { lireHistoriqueEmailsApporteurDetail } from "@/features/apporteurs-reseau/requetes-console";
import { ReserveAdmin, type Fiche } from "./communs";
import { EchangesDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/EchangesDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

// ───────────────────────── Onglet « Échanges » ─────────────────────────
export async function OngletEchanges({
  fiche,
  adminPrefix,
  voitPii,
  voitEmails,
  voitContratEtPieces,
  peutAgir,
  v10,
  erreur,
}: {
  /** Message scellé d'une action de l'onglet (« Répondu » qui échoue). */
  erreur?: string | null | undefined;
  fiche: Fiche;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  /** Droit de la route du contrat : sans lui, ses pièces jointes n'ont pas de lien. */
  voitContratEtPieces: boolean;
  /** Droit de la route des documents envoyés (« contresigner »). */
  peutAgir: boolean;
  /** IMP-19 : console V10 allumée — « Documents remis » est dans l'onglet Documents, « E-mails envoyés » ici. */
  v10: boolean;
}) {
  const { dossier: d } = fiche;
  // Messages reçus (e-mails + demandes d'aide) : contenu personnel, réservé aux rôles autorisés.
  let panneMessages = false;
  const messagesRecus = voitPii
    ? await lireMessagesRecus(d.id).catch(() => {
        panneMessages = true;
        return [];
      })
    : null;
  // « Rendez-vous Calendly » : administrateurs seulement ; une panne de lecture est affichée.
  const rendezVousCalendly = voitEmails
    ? await lireRendezVousCalendlyDeLaFiche(fiche.submissionId)
    : null;
  // Une panne de lecture du journal ne doit pas casser la fiche : on l'affiche (« panne »).
  let panneEmails = false;
  const historique = voitEmails
    ? await lireHistoriqueEmailsApporteurDetail(d.id, d.email).catch(() => {
        panneEmails = true;
        return { emails: [], tronque: false, adresses: [] as string[] };
      })
    : { emails: [], tronque: false, adresses: [] as string[] };

  // « Documents remis » : même public que l'historique des e-mails (administrateurs).
  const documentsRemis =
    voitEmails && !v10
      ? await lireDocumentsRemisDeLApporteur(d.id)
      : { documents: [], panne: false };
  // IMP-19 : section « E-mails envoyés » (ex-Activité), administrateurs seulement, panne dite.
  const emailsEnvoyes = voitEmails && v10 ? await lireEmailsEnvoyesDeLApporteur(d.id) : null;

  if (!messagesRecus && !voitEmails) return <ReserveAdmin quoi="Messages et e-mails" />;
  // Lot 6-H6 : nouveau dessin, mêmes données et mêmes gestes ; éteint, la suite est inchangée.
  if (consoleDessinActif()) {
    const rdv = rendezVousCalendly;
    return (
      <EchangesDessin
        messages={messagesRecus}
        panneMessages={panneMessages}
        apporteurId={d.id}
        erreur={erreur}
        {...(peutAgir ? { repondre: marquerMessageReponduAction } : {})}
        nombreEmails={
          voitEmails && !panneEmails
            ? `${historique.emails.length}${historique.tronque ? "+" : ""}`
            : null
        }
        rendezVousAVenir={
          rdv?.etat === "rattaches"
            ? rdv.rendezVous.filter((r) => r.statut === "a_venir").length
            : rdv?.etat === "aucun"
              ? 0
              : null
        }
        rendezVous={
          rdv ? (
            <BlocRendezVousCalendly lecture={rdv} hrefBase={`/fr/${adminPrefix}/contacts/appels`} />
          ) : null
        }
        envoyes={
          voitEmails ? (
            <>
              <HistoriqueEmails
                emails={historique.emails}
                tronque={historique.tronque}
                adresses={historique.adresses}
                panne={panneEmails}
                base={`/fr/${adminPrefix}`}
                apporteurId={d.id}
                peutOuvrirContrat={voitContratEtPieces}
                peutOuvrirDocuments={peutAgir}
              />
              {!v10 ? (
                <DocumentsRemis
                  documents={documentsRemis.documents}
                  panne={documentsRemis.panne}
                  peutOuvrir={peutAgir}
                  baseDocuments={`/fr/${adminPrefix}/apporteurs/documents`}
                />
              ) : null}
              {emailsEnvoyes ? (
                <EmailsEnvoyesApporteur
                  emails={emailsEnvoyes.emails}
                  tronque={emailsEnvoyes.tronque}
                  panne={emailsEnvoyes.panne}
                  apporteurId={d.id}
                  base={`/fr/${adminPrefix}`}
                />
              ) : null}
            </>
          ) : null
        }
        envoyesEnPanne={panneEmails || documentsRemis.panne || Boolean(emailsEnvoyes?.panne)}
      />
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {rendezVousCalendly ? (
        <BlocRendezVousCalendly
          lecture={rendezVousCalendly}
          hrefBase={`/fr/${adminPrefix}/contacts/appels`}
        />
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur.slice(0, 400)}
        </p>
      ) : null}
      {messagesRecus ? (
        <MessagesRecus
          messages={messagesRecus}
          panne={panneMessages}
          apporteurId={d.id}
          {...(peutAgir ? { repondre: marquerMessageReponduAction } : {})}
        />
      ) : null}
      {voitEmails ? (
        <HistoriqueEmails
          emails={historique.emails}
          tronque={historique.tronque}
          adresses={historique.adresses}
          panne={panneEmails}
          base={`/fr/${adminPrefix}`}
          apporteurId={d.id}
          peutOuvrirContrat={voitContratEtPieces}
          peutOuvrirDocuments={peutAgir}
        />
      ) : null}
      {voitEmails && !v10 ? (
        <DocumentsRemis
          documents={documentsRemis.documents}
          panne={documentsRemis.panne}
          peutOuvrir={peutAgir}
          baseDocuments={`/fr/${adminPrefix}/apporteurs/documents`}
        />
      ) : null}
      {emailsEnvoyes ? (
        <EmailsEnvoyesApporteur
          emails={emailsEnvoyes.emails}
          tronque={emailsEnvoyes.tronque}
          panne={emailsEnvoyes.panne}
          apporteurId={d.id}
          base={`/fr/${adminPrefix}`}
        />
      ) : null}
    </div>
  );
}
