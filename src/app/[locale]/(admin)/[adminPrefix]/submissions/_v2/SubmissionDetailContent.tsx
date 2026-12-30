// Submission detail (extracted) — Sprint Notif Infra 2026-05-26.
//
// Composant Server Component partagé entre :
//   - /submissions/[id]/page.tsx (legacy redirect-to-new-path)
//   - /contacts/messages/[id]/page.tsx (nouveau canonical)
//
// La logique fetch + RBAC + render reste 1:1 avec l'ancienne page legacy
// `/submissions/[id]/page.tsx`. Extraction motivée par la migration de route
// `submissions → contacts/messages` (Chantier 2).

import { notFound, redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { auth } from "@/auth";
import { getSubmissionDetailAction } from "@/features/admin-submissions/actions";
import { findClientById, fichesDeLAdresse } from "@/server/qualiopi/crm/entrees";
import {
  EtatCommercialFiche,
  type FicheEtat,
} from "@/components/admin/contacts/EtatCommercialFiche";
import { AdminPageShell, AdminPageHeader } from "@/components/admin/ui";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";
import { lireFichePersonne } from "@/features/personne/fiche-personne";
import { SubmissionUpdateForm } from "../[id]/SubmissionUpdateForm";
import { BadgeStatut } from "./BadgeStatut";
import { GestesClassement } from "./GestesClassement";
import { statutAffiche } from "@/features/admin-submissions/statut-affiche";
import { lireStatutDernierEnvoi } from "@/features/admin-submissions/reads";
import { ReplyComposer } from "@/components/admin/contacts/ReplyComposer";
import { ReplyHistory } from "@/components/admin/contacts/ReplyHistory";
import { BlocAccuse } from "@/components/admin/accuse/AccuseReceptionAuto";
import { lireAccuseMessage } from "@/features/admin-submissions/accuse-reception";
import { resolveSubmissionLabel } from "@/features/admin-submissions/type-labels";
import { VALEUR_ILLISIBLE } from "@/features/admin-submissions/pii-tolerante";
import { formatDateFrShort } from "@/lib/format-date-fr";
import { CandidatureCommercialeDetail } from "./CandidatureCommercialeDetail";
import { CadreCandidatureSalariee, CvCandidatDetail } from "./CvCandidatDetail";
import { lireCandidatureSalariee, lireCvCandidat } from "@/lib/commercial-application/cv-candidat";
import { BlocInvitationApporteur } from "@/components/admin/contacts/BlocInvitationApporteur";
import { GestesApporteur } from "@/components/admin/contacts/GestesApporteur";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import { contratDemandeLeDe } from "@/lib/commercial-application/etape-suivi-apporteur";
import { ApresEchangeApporteur } from "@/components/admin/contacts/ApresEchangeApporteur";
import { AppelsRelanceApporteur } from "@/components/admin/contacts/AppelsRelanceApporteur";
import { RendezVousApporteur } from "@/components/admin/contacts/RendezVousApporteur";
import { ReponsesRecuesApporteur } from "@/components/admin/contacts/ReponsesRecuesApporteur";
import { PiecesJointesMessage } from "@/components/admin/contacts/PiecesJointesMessage";
import { BandeauProchaineEtape } from "@/components/admin/contacts/BandeauProchaineEtape";
import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import { FilConversation } from "@/components/admin/echanges/FilConversation";
import { filAReponseRecue, lireFilConversation } from "@/features/echanges/fil-conversation";
import {
  lireEmailsAdressesA,
  peutVoirEmailsDesFiches,
  type EmailDeLaFiche,
} from "@/features/admin-emails/emails-de-la-personne";
import { adressesConnuesDeLaCandidature } from "@/features/apporteurs-reseau/adresses-de-la-personne";

interface Props {
  adminPrefix: string;
  id: string;
  /** Lien de retour vers le listing (varie selon la route appelante). */
  backHref: string;
  backLabel?: string;
  /** `?invitation=` après l'envoi d'une invitation apporteur (fiche Commercial). */
  invitation?: string | undefined;
}

export async function SubmissionDetailContent({
  adminPrefix,
  id,
  backHref,
  backLabel = "← Tous les messages",
  invitation,
}: Props): Promise<React.ReactElement> {
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const submission = await getSubmissionDetailAction(id);
  if (!submission) notFound();

  // Une adresse non déchiffrée s'affiche comme telle, mais n'est jamais utilisée (envoi, recherche, lien).
  const courriel = submission.contactEmail === VALEUR_ILLISIBLE ? "" : submission.contactEmail;

  // ── LIEN VERS LA FICHE PERSONNE (2026-09-04) ─────────────────────────────
  // Cette page montre UNE trace. La fiche personne les montre TOUTES, par
  // l'empreinte de l'adresse — premier contact, dossier, candidature emploi,
  // message. Sans ce lien, l'écran existe et personne ne l'atteint.
  //
  // 🔑 On compte les AUTRES traces ici plutôt que d'afficher un lien nu : un
  // lien qui ne mène qu'à la ligne qu'on regarde déjà se clique une fois, puis
  // plus jamais. Le nombre dit s'il y a quelque chose à y voir.
  const empreintePersonne = hashEmailForLookup(courriel);
  const autresTraces = empreintePersonne
    ? (
        await lireFichePersonne(
          empreintePersonne,
          peutOuvrirRubriqueApporteurs((session.user as { role?: string }).role),
        )
      ).traces.length - 1
    : 0;

  // Form v2 (2026-05-28) — extrait unifiedType depuis details JSON pour
  // afficher le label fin (presse, recrutement, etc.) plutôt que le type DB
  // générique « contact ». Cf. submission-type-labels.ts.
  const details =
    submission.details &&
    typeof submission.details === "object" &&
    !Array.isArray(submission.details)
      ? (submission.details as Record<string, unknown>)
      : null;
  const unifiedType =
    details && typeof details.unifiedType === "string" ? details.unifiedType : null;
  const typeLabel = resolveSubmissionLabel(submission.type, unifiedType);
  // Contact du réseau d'apporteurs — premier contact, dossier, capture ou
  // saisie manuelle : tous portent ce couple. La fiche lui propose alors
  // l'invitation à l'échange de 15 minutes (2026-09-19).
  const estContactApporteur = estApporteur(details);

  // Le geste ATTENDU sur une demande de devis/formation est « créer le devis »,
  // pas seulement « convertir en client » : quand le client existe déjà (même
  // e-mail, insensible à la casse), la conversion ferait un doublon et le devis
  // exigeait de repartir de zéro dans qualiopi/devis/new (relevé P1-09,
  // audit réservation 2026-08-26). Même appariement que qualiopi/entrees.
  //
  // 🔴 Aucun geste CLIENT sur un apporteur (2026-09-19). La fiche est partagée
  //    par tous les canaux : elle proposait « Convertir » (ou « Créer
  //    le devis » quand l'adresse était connue) et une carte « Identité
  //    société » vide à quelqu'un qui RECOMMANDE Axion-IA. Au pire, une fiche
  //    client et un devis créés pour un apporteur. La recherche du client
  //    n'est donc même pas faite : son seul usage est ce bouton.
  // Depuis le lot L1a : la fiche liée au message (`ficheClientId`) passe d'abord, l'adresse
  // ensuite. Plusieurs fiches à la même adresse = « à trancher » : aucun devis proposé.
  let etatFiche: FicheEtat = { type: "aucune" };
  if (!estContactApporteur) {
    const liee = submission.ficheClientId ? await findClientById(submission.ficheClientId) : null;
    if (liee) {
      etatFiche = { type: "fiche", ...liee };
    } else if (courriel) {
      const fiches = await fichesDeLAdresse(courriel);
      if (fiches.length === 1 && fiches[0]) etatFiche = { type: "fiche", ...fiches[0] };
      else if (fiches.length > 1) etatFiche = { type: "a-trancher", nombre: fiches.length };
    }
  }
  const clientExistant = etatFiche.type === "fiche" ? etatFiche : null;

  // Présentation lisible : on SORT le message + les métas utiles (ville/source)
  // du JSON brut pour les afficher en clair. Le reste (JSON, IP, User-Agent) part
  // dans un repli « Informations techniques » masqué par défaut.
  const messageText = details && typeof details.message === "string" ? details.message.trim() : "";
  const ville = details && typeof details.ville === "string" ? details.ville : null;
  const sourceUrl = details && typeof details.source === "string" ? details.source : null;
  const detailsEquipe =
    details && typeof details.equipe === "object" && details.equipe !== null
      ? (details.equipe as Record<string, unknown>)
      : null;
  const rappelSouhaite = details?.rappelSouhaite === true || detailsEquipe?.rappelSouhaite === true;
  // Candidature commerciale (tunnel sans CV 2026-08-12) : bloc structuré rendu
  // par un composant dédié (expériences en accordéon, chips IA/zone). Le pitch
  // vit déjà dans `details.message` → la carte Message générique est masquée
  // pour ne pas l'afficher deux fois.
  const candidature =
    details && details.candidature && typeof details.candidature === "object"
      ? (details.candidature as Record<string, unknown>)
      : null;
  // Preuve de consentement — vit à la RACINE de `details`, pas dans
  // `details.candidature` : sans ce passage explicite, la fiche candidature ne
  // pouvait PAS l'afficher (elle ne reçoit que le sous-objet).
  const vivierConsentAt =
    details && typeof details.vivierConsentAt === "string" ? details.vivierConsentAt : null;
  const consentVersion =
    details && typeof details.consentVersion === "string" ? details.consentVersion : null;
  // Score de tri (C1) — vit lui aussi à la RACINE de `details`. Absent sur
  // toutes les candidatures antérieures au 2026-08-23 : la fiche doit s'en
  // passer sans broncher, pas afficher « 0 » (une note fausse est pire que
  // pas de note).
  const score = details && typeof details.score === "number" ? details.score : null;
  const scorePriorite =
    details && typeof details.scorePriorite === "string" ? details.scorePriorite : null;
  // CV + analyse, et candidature à un poste salarié (2026-09-28) — lus
  // seulement sur un dossier apporteur : ailleurs, ces blocs n'ont pas de sens.
  const candidatureSalariee = estContactApporteur ? lireCandidatureSalariee(details) : null;
  const cvCandidat = estContactApporteur ? lireCvCandidat(details) : null;
  // L'accusé de réception automatique (2026-09-18) — lu avec la même règle que
  // la liste. Ce n'est pas une réponse : il s'affiche à côté de l'historique.
  const origine = details && typeof details.origine === "string" ? details.origine : null;
  // Information ACCESSOIRE : si le journal ne répond pas, la fiche s'affiche
  // sans le bloc — elle ne tombe jamais pour ça.
  let accuse: Awaited<ReturnType<typeof lireAccuseMessage>> = null;
  try {
    accuse = await lireAccuseMessage({
      id: submission.id,
      contactEmail: courriel,
      submittedAt: submission.submittedAt,
      origine,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { ecran: "fiche-message", etape: "accuse" } });
  }

  const titreSociete =
    submission.companyName && submission.companyName !== "—"
      ? submission.companyName
      : submission.contactName;
  const role = (session.user as { role?: string | null }).role;

  // Le statut du contact, le même badge que dans la liste. Sur une fiche apporteur, l'étape du
  // bandeau le remplace : rien n'est montré ici.
  const sansSuiteAt =
    details && typeof details.sansSuiteAt === "string" ? details.sansSuiteAt : null;
  const statut = estContactApporteur
    ? null
    : statutAffiche({
        status: submission.status,
        sansSuiteAt,
        archivedAt: submission.archivedAt,
        lastReplyStatus: await lireStatutDernierEnvoi(submission.id),
        replyCount: submission.replyCount,
      });

  // ── LES E-MAILS ENVOYÉS À CETTE PERSONNE (2026-11-30) ────────────────────
  // La fiche ne montrait qu'un lien vers le journal, filtré sur la seule
  // adresse de la candidature. Or `email_logs` rattache chaque ligne à une
  // entité, et ce rattachement ne couvre pas tous les courriers d'une même
  // personne : l'e-mail « apporteur-issue-retenu » part sur la clé de sa
  // CANDIDATURE, un courrier de dossier sur celle de son `ApporteurReseau`.
  // On lit donc par ADRESSE, avec les DEUX adresses connues de la personne :
  // celle de la candidature (déjà déchiffrée par `getSubmissionDetailAction`)
  // et celle de son dossier apporteur, quand elle existe
  // (`adressesConnuesDeLaCandidature` déchiffre la sienne — les deux champs
  // sont chiffrés en base, aucune comparaison SQL n'y est possible).
  //
  // Réservé aux administrateurs (`peutVoirEmailsDesFiches`) : les objets citent
  // des montants et des noms de tiers. Et comme l'accusé de réception, ce bloc
  // est ACCESSOIRE : si le journal ne répond pas, on l'écrit (« illisible ») et
  // la fiche s'affiche quand même — elle ne tombe jamais pour lui.
  const voitEmails = peutVoirEmailsDesFiches(role);
  // Le numéro n'est donné au fil (lien « Appeler ») qu'au rôle qui voit les coordonnées des fiches.
  const numeroAppel =
    voitEmails && submission.contactPhone !== VALEUR_ILLISIBLE
      ? (submission.contactPhone ?? null)
      : null;
  // Faits de la fiche rangés dans la chronologie des e-mails : le clic du bouton de l'e-mail « après
  // l'échange » (jamais un e-mail lui-même, donc absent du journal des envois).
  const contratDemandeLe = contratDemandeLeDe(details);
  const evenementsFiche = contratDemandeLe
    ? [
        {
          date: contratDemandeLe,
          libelle: "Contrat demandé par le candidat (bouton de l'e-mail)",
        },
      ]
    : [];
  let adressesEmails: string[] = [];
  let emailsEnvoyes: EmailDeLaFiche[] = [];
  let emailsTronques = false;
  let emailsIllisibles = false;
  if (voitEmails) {
    try {
      adressesEmails = await adressesConnuesDeLaCandidature(submission.id, courriel);
      const lus = await lireEmailsAdressesA(adressesEmails);
      emailsEnvoyes = lus.emails;
      emailsTronques = lus.tronque;
    } catch (err) {
      emailsIllisibles = true;
      Sentry.captureException(err, { tags: { ecran: "fiche-message", etape: "emails-envoyes" } });
    }
  }

  // ── LE FIL DES ÉCHANGES (lot L5b, 2026-12) ───────────────────────────────
  // Pour une demande ordinaire (pas un dossier apporteur) : le message, l'accusé, nos réponses et
  // CE QUE LA PERSONNE A RÉPONDU, dans l'ordre. Montré seulement quand une réponse de la personne
  // est arrivée ; sinon la fiche garde sa présentation d'avant. Information ACCESSOIRE : la lecture
  // du fil ne lève jamais (une source illisible est annoncée dans le fil lui-même).
  const fil = estContactApporteur
    ? null
    : await lireFilConversation(submission.id, { voitCorps: voitEmails }, (source, err) => {
        Sentry.captureException(err, {
          tags: { ecran: "fiche-message", etape: `fil-${source}` },
        });
      }).catch((err: unknown) => {
        Sentry.captureException(err, { tags: { ecran: "fiche-message", etape: "fil" } });
        return null;
      });
  const filVisible = fil !== null && filAReponseRecue(fil);
  // Une réponse de la console qui n'est pas partie : le détail des envois (renvoyer) s'ouvre tout seul.
  const envoiEnEchec = !!fil?.entrees.some((e) => e.source === "console" && e.nonPartie);

  return (
    <AdminPageShell>
      <AdminPageHeader
        title={
          estContactApporteur
            ? `Candidat apporteur · ${submission.contactName}`
            : `${typeLabel} · ${titreSociete}`
        }
        description={`Reçue le ${formatDateFrShort(submission.submittedAt)} · langue ${submission.locale.toUpperCase()}`}
        meta={statut ? <BadgeStatut statut={statut} /> : undefined}
        breadcrumbs={
          <a href={backHref} className="admin-link admin-back">
            {backLabel}
          </a>
        }
        actions={
          <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
            {empreintePersonne ? (
              <a
                href={`/fr/${adminPrefix}/contacts/personne/${empreintePersonne}`}
                className="admin-button-secondary"
              >
                Fiche de la personne
                {autresTraces > 0
                  ? ` · ${autresTraces} autre${autresTraces > 1 ? "s" : ""} trace${autresTraces > 1 ? "s" : ""}`
                  : ""}
              </a>
            ) : null}
            {/* Le devis ne se propose que sur UNE fiche sûre. « Convertir » a disparu :
                un prospect devient client tout seul quand un devis est accepté. */}
            {clientExistant ? (
              <a
                href={`/fr/${adminPrefix}/qualiopi/devis/new?clientId=${clientExistant.id}`}
                className="admin-button"
              >
                Créer le devis · {clientExistant.raisonSociale}
              </a>
            ) : null}
            {/* Demande « À rappeler » : aucune adresse, donc aucune réponse par e-mail à proposer. */}
            {courriel ? (
              <ReplyComposer
                submissionId={submission.id}
                contactName={submission.contactName}
                contactEmail={courriel}
                defaultSubject={
                  estContactApporteur ? "Re: votre candidature" : `Re: votre demande ${typeLabel}`
                }
              />
            ) : null}
          </div>
        }
      />
      <div className="admin-detail-grid">
        {estContactApporteur ? null : (
          <EtatCommercialFiche
            etat={etatFiche}
            adminPrefix={adminPrefix}
            {...(submission.deletedAt || submission.archivedAt || !courriel
              ? {}
              : { submissionId: submission.id })}
          />
        )}
        {estContactApporteur ? (
          <>
            {/* Ordre de la fiche apporteur : où en est la personne, ce qu'elle a
                répondu, l'échange et son résultat, qui elle est, les notes — puis,
                repliés, l'invitation, les liens, l'historique et le technique. */}
            <BandeauProchaineEtape
              submissionId={submission.id}
              adminPrefix={adminPrefix}
              role={role}
              details={details}
            />
            <ReponsesRecuesApporteur submissionId={submission.id} />
            <RendezVousApporteur submissionId={submission.id} role={role} />
            <AppelsRelanceApporteur
              submissionId={submission.id}
              role={role}
              nom={submission.contactName || "ce candidat"}
            />
            {/* Les gestes de la fiche : classer, ou noter que la personne ne veut plus rien recevoir. */}
            <div className="admin-card p-[var(--space-admin-4)]">
              <GestesApporteur
                id={submission.id}
                close={submission.status === "archived" || submission.archivedAt !== null}
                reponduAilleurs={typeof details?.["reponduHorsCircuitAt"] === "string"}
              />
              {/* « Après l'échange » (2026-12-08) : l'e-mail envoyé à la main, ses rappels, la demande de contrat. */}
              <ApresEchangeApporteur
                submissionId={submission.id}
                contactEmailHash={empreintePersonne ?? null}
                details={details}
                nom={(submission.contactName ?? "").trim().split(/\s+/)[0] || "ce candidat"}
                role={role}
              />
            </div>
            {candidatureSalariee ? <CadreCandidatureSalariee info={candidatureSalariee} /> : null}
          </>
        ) : candidatureSalariee ? (
          <CadreCandidatureSalariee info={candidatureSalariee} />
        ) : null}
        {cvCandidat ? (
          <CvCandidatDetail
            cv={cvCandidat}
            cvHref={`/fr/${adminPrefix}/contacts/commercial/${submission.id}/cv`}
          />
        ) : null}
        {candidature ? (
          <CandidatureCommercialeDetail
            candidature={candidature}
            vivierConsentAt={vivierConsentAt}
            consentVersion={consentVersion}
            score={score}
            scorePriorite={scorePriorite}
          />
        ) : null}
        {messageText && !candidature ? (
          <div className="admin-card admin-card-wide">
            <h2 className="admin-h2">Message</h2>
            <p
              className="text-[length:var(--text-admin-base)] leading-[var(--lh-admin-body)] text-[color:var(--color-admin-fg)]"
              style={{ whiteSpace: "pre-wrap" }}
            >
              {messageText}
            </p>
            {rappelSouhaite ? (
              <p
                className="mt-[var(--space-admin-4)] font-semibold text-[color:var(--color-admin-fg)]"
                data-testid="rappel-souhaite"
              >
                Rappel souhaité : la personne préfère être rappelée.
              </p>
            ) : null}
            {(ville || sourceUrl) && (
              <p className="mt-[var(--space-admin-4)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                {ville ? <>{ville}</> : null}
                {ville && sourceUrl ? " · " : null}
                {sourceUrl ? <>reçu via {sourceUrl}</> : null}
              </p>
            )}
          </div>
        ) : null}
        <PiecesJointesMessage adminPrefix={adminPrefix} submissionId={submission.id} />
        {estContactApporteur ? null : (
          <div className="admin-card">
            <h2 className="admin-h2">Identité société</h2>
            <dl className="admin-dl">
              <DT>Société</DT>
              <DD>{submission.companyName}</DD>
              {submission.sector && (
                <>
                  <DT>Secteur</DT>
                  <DD>{submission.sector}</DD>
                </>
              )}
              {submission.employeesCount && (
                <>
                  <DT>Effectif</DT>
                  <DD>{submission.employeesCount}</DD>
                </>
              )}
              {submission.address && (
                <>
                  <DT>Adresse</DT>
                  <DD>{submission.address}</DD>
                </>
              )}
            </dl>
          </div>
        )}
        <div className="admin-card">
          <h2 className="admin-h2">Contact</h2>
          <dl className="admin-dl">
            <DT>Nom</DT>
            <DD>{submission.contactName}</DD>
            <DT>Email</DT>
            <DD>
              {courriel ? (
                <a href={`mailto:${courriel}`} className="admin-link">
                  {courriel}
                </a>
              ) : (
                submission.contactEmail || "Non laissé"
              )}
            </DD>
            {submission.contactPhone && (
              <>
                <DT>Téléphone</DT>
                <DD>
                  {submission.contactPhone === VALEUR_ILLISIBLE ? (
                    submission.contactPhone
                  ) : (
                    <a href={`tel:${submission.contactPhone}`} className="admin-link">
                      {submission.contactPhone}
                    </a>
                  )}
                </DD>
              </>
            )}
            {submission.contactRole && (
              <>
                <DT>Rôle</DT>
                <DD>{submission.contactRole}</DD>
              </>
            )}
          </dl>
        </div>
        <div className="admin-card admin-card-wide">
          {/* « Workflow admin » était un mot de développeur : ce bloc sert à
              SUIVRE la demande : la classer, notes, personne en charge. Une fiche
              apporteur a ses propres gestes, plus haut. */}
          <h2 className="admin-h2">{estContactApporteur ? "Notes internes" : "Suivi"}</h2>
          {!estContactApporteur && !submission.deletedAt ? (
            <GestesClassement
              id={submission.id}
              role={role}
              status={submission.status}
              archive={submission.status === "archived" || submission.archivedAt !== null}
              sansSuite={sansSuiteAt !== null}
            />
          ) : null}
          <SubmissionUpdateForm
            id={submission.id}
            currentInternalNotes={submission.internalNotes}
            currentAssignedTo={submission.assignedTo}
          />
        </div>
        {estContactApporteur ? (
          <>
            <BlocInvitationApporteur
              submissionId={submission.id}
              resultat={invitation}
              details={details}
            />
            <details className="admin-card admin-card-wide">
              <summary className="cursor-pointer text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg-muted)] select-none">
                Liens : e-mails envoyés, trame d&apos;échange
              </summary>
              <div className="flex flex-wrap gap-[var(--space-admin-4)]">
                {courriel ? (
                  <a
                    href={`/fr/${adminPrefix}/emails-envoyes?fenetre=0&destinataire=${encodeURIComponent(courriel)}`}
                    className="admin-link"
                  >
                    E-mails envoyés à cette personne ›
                  </a>
                ) : null}
                <a
                  href={`/fr/${adminPrefix}/imprimes/trame-echange-apporteur`}
                  className="admin-link"
                >
                  Trame d&apos;échange apporteur (à imprimer) ›
                </a>
              </div>
            </details>
            <details className="admin-card admin-card-wide">
              <summary className="cursor-pointer text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg-muted)] select-none">
                Historique des réponses envoyées
              </summary>
              {accuse ? <BlocAccuse accuse={accuse} /> : null}
              <ReplyHistory submissionId={submission.id} numeroAppel={numeroAppel} />
            </details>
          </>
        ) : filVisible && fil ? (
          <>
            <FilConversation fil={fil} />
            {/* Le détail des envois (état de livraison, renvoyer) reste là, replié : le fil ne le remplace pas. */}
            <details className="admin-card admin-card-wide" open={envoiEnEchec}>
              <summary className="cursor-pointer text-[14px] font-semibold text-[color:var(--color-admin-fg-muted)] select-none">
                Détail des envois depuis la console (état, renvoyer)
              </summary>
              {accuse ? <BlocAccuse accuse={accuse} /> : null}
              <ReplyHistory submissionId={submission.id} />
            </details>
          </>
        ) : (
          <>
            {accuse ? <BlocAccuse accuse={accuse} /> : null}
            <ReplyHistory submissionId={submission.id} numeroAppel={numeroAppel} />
          </>
        )}
        {/* Le tableau est large (sept colonnes) : il occupe toute la grille.
            Le composant est partagé par toutes les fiches d'une personne ; ici
            il ne fait que MONTRER ce que la fiche a lu, et à quelles adresses. */}
        {voitEmails ? (
          <div className="admin-card-wide">
            <EmailsEnvoyesDeLaFiche
              titre="E-mails envoyés"
              emails={emailsEnvoyes}
              base={`/fr/${adminPrefix}`}
              tronque={emailsTronques}
              adresses={adressesEmails}
              panne={emailsIllisibles}
              evenements={evenementsFiche}
            />
          </div>
        ) : null}
        <details className="admin-card admin-card-wide">
          <summary className="cursor-pointer text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg-muted)] select-none">
            Informations techniques (données brutes, IP, navigateur)
          </summary>
          <dl className="admin-dl mt-[var(--space-admin-4)]">
            {submission.ipAddress && (
              <>
                <DT>IP</DT>
                <DD>{submission.ipAddress}</DD>
              </>
            )}
            {submission.userAgent && (
              <>
                <DT>User-Agent</DT>
                <DD className="admin-meta-small">{submission.userAgent}</DD>
              </>
            )}
          </dl>
          <pre className="admin-json mt-[var(--space-admin-4)]">
            {JSON.stringify(submission.details, null, 2)}
          </pre>
        </details>
      </div>
    </AdminPageShell>
  );
}

function DT({ children }: { children: React.ReactNode }) {
  return <dt className="admin-dt">{children}</dt>;
}
function DD({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dd className={`admin-dd ${className ?? ""}`}>{children}</dd>;
}
