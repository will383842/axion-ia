// Détail d'une candidature — PII déchiffrées, réponses lisibles (label question),
// download CV authentifié, formulaire de suivi (statut/notes/assignation/suppr).

import { estCandidatureFormateurFreelance } from "@/lib/careers/formateur-freelance";
import {
  invitationAutoFormateursAllumee,
  lireEtatsEntree,
} from "@/server/qualiopi/formateurs-independants/etats-entree";
import Link from "next/link";
import { Fragment } from "react";
import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import { markInboxRead } from "@/features/admin-inbox/reads";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminBadge,
  AdminEmptyState,
} from "@/components/admin/ui";
import { Film, MessageSquare, CalendarClock, HelpCircle } from "lucide-react";
import { LIBELLE_MOTIF_REFUS } from "@/content/recrutement/statuts";
import {
  TuilesCandidature,
  CarteEtat,
  PastilleEtat,
  PastilleStatut,
  EncadreTeinte,
  estEtatMedia,
  tonDeEtat,
} from "./FicheVisuelle";
import { getApplicationDetailAction } from "@/features/admin-job-applications/actions";
import { getJobOfferDetailAction } from "@/features/admin-job-offers/actions";
import { LienFichePersonne } from "../../_composants/LienFichePersonne";
import { ApplicationStatusForm } from "./ApplicationStatusForm";
import { FriseCandidature } from "./FriseCandidature";
import { ComposerReponse } from "./ComposerReponse";
import { ConsignerAuJournal } from "./ConsignerAuJournal";
import { ReponsesRecuesCandidat } from "./ReponsesRecuesCandidat";
import { lireFrise, lireEntretiens } from "@/features/admin-job-applications/timeline";
import { lireAccuseReception } from "@/features/admin-job-applications/accuse-reception";
import { Entretiens } from "./Entretiens";
import { DeposerCv } from "./DeposerCv";
import { PhotoApercu } from "./PhotoApercu";
import { ProposerReseauApporteurs } from "./ProposerReseauApporteurs";
import { CreerFicheFormateur } from "./CreerFicheFormateur";
import { InvitationFormateur } from "./InvitationFormateur";
import { resumeInvitationFormateur } from "@/lib/careers/invitation-formateur-resume";
import {
  estCandidatureFormateur,
  mentionActivationFormateur,
  peutCreerFicheFormateur,
  statutFormateurDepuisOffre,
} from "@/lib/careers/fiche-formateur";
import { peutEngager } from "@/server/auth/habilitations";
import { ficheApporteurDeLaCandidature } from "@/features/admin-job-applications/proposer-reseau";
import { lireEmailsEnvoyesCandidature } from "@/features/admin-job-applications/emails-envoyes-candidature";
import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import { estLienCalendlyValide } from "@/lib/commercial-application/kit-apporteur";
import { adminPath } from "@/lib/admin-path";
import {
  MESSAGE_FICHIER_ABSENT,
  MESSAGE_STOCKAGE_INACCESSIBLE,
} from "@/server/careers/refus-ouverture";
import {
  EFFET_D_UNE_ACTION,
  LIBELLE_ANTISPAM_NON_VERIFIE,
} from "@/lib/careers/antispam-non-verifie";
// Date affichée en FR (audit UX : ISO brut "2026-07-31" illisible pour Will).
import { formatDateFrShort } from "@/lib/format-date-fr";
import { liensInsertionComposeur } from "@/lib/imprimes/liens-email";
import { env } from "@/env";
import { parseScreeningQuestions, valeurAffichee } from "@/lib/careers/screening-answers";
import { extraireLiensVideo, montreDuTravail, sourcesDeLiens } from "@/lib/careers/liens-video";
import { prisma } from "@/lib/prisma";
import { resumeInvitationDeLaFiche } from "@/server/qualiopi/formateurs-independants/suivi-invitations";
import { relancerAnalysesEnAttente } from "@/server/careers/videos-candidat";
import { tailleLisible, VIDEO_NON_CONTROLEE } from "@/lib/careers/videos";
import { isVideoFreelanceOffer } from "@/lib/careers/video-editor-offer";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
}

function yn(v: boolean | null): string {
  return v === true ? "Oui" : v === false ? "Non" : "—";
}

export default async function ApplicationDetailPage({ params }: PageProps) {
  const { adminPrefix, id } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  // Même règle que `requireAdminRead()`, vérifiée AVANT tout appel de données.
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirDossierCandidat);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  const a = await getApplicationDetailAction(id);
  // Boîte de réception (2026-07-29) — « non lu » façon boîte mail : ouvrir la
  // fiche vaut lecture, sans geste. Best-effort : `markInboxRead` ne throw
  // jamais, une demande client s'affiche même si l'accusé échoue.
  await markInboxRead(session?.user?.id, "job_application", id);

  if (!a) notFound();

  // Labels des questions de l'offre → rendu lisible des réponses (pas de JSON brut).
  //
  // 🔴 SANS CE GARDE, LA FICHE CANDIDAT REND UNE 500. Mesuré le 2026-09-04 sur
  // la base de recette, avec un vrai dossier sans offre :
  //
  //     prisma.jobOffer.findUnique({ where: { id: null } })
  //     -> Invalid `prisma.jobOffer.findUnique()` invocation
  //
  // ⚠️ J'avais d'abord écrit ici qu'« une requête sur `id: undefined` ne lève
  // pas : elle ne trouve rien ». C'est FAUX pour `findUnique`, qui valide son
  // argument et LÈVE. Le garde n'évite donc pas un affichage incomplet — il
  // évite un plantage de la page entière.
  //
  // `offerId` est `null` dans deux cas depuis le lot 6 : l'offre a été supprimée
  // (elle n'emporte plus le dossier) ou la candidature est spontanée. Dans les
  // deux cas la page reste entière, parce que le poste se lit sur
  // `offerTitleSnap`, figé à la soumission.
  const offer = a.offerId === null ? null : await getJobOfferDetailAction(a.offerId);

  // La frise porte le corps des messages envoyés, donc le nom de la personne :
  // sa lecture réapplique le prédicat d'ouverture du dossier plutôt que de se
  // fier à la garde de la page. Deux étages qui ne peuvent pas diverger.
  const acteur = { role: (session.user as { role?: string }).role };
  const [frise, entretiens, accuse, ficheApporteur] = await Promise.all([
    lireFrise(a.id, acteur),
    lireEntretiens(a.id, acteur),
    // L'accusé de réception automatique : parti, en échec, ou introuvable.
    // Même prédicat que la frise — il lit l'adresse du candidat.
    lireAccuseReception({ id: a.id, email: a.email, submittedAt: a.submittedAt }, acteur),
    // « Proposer le réseau d'apporteurs » (2026-09-28) : la fiche apporteur
    // déjà née de cette candidature, pour afficher le lien plutôt que le bouton.
    ficheApporteurDeLaCandidature(a.id),
  ]);
  // E4 — « E-mails envoyés » : ce qui est réellement SORTI vers cette personne.
  // La frise raconte les faits du dossier ; le journal, lui, dit l'objet parti,
  // le destinataire et le statut d'envoi — deux mémoires différentes, et un
  // rebond ne se voit que dans la seconde.
  //
  // Réservé aux administrateurs (`peutVoirEmailsDesFiches`) : les objets citent
  // des décisions et des noms de tiers. `a.email` est DÉJÀ déchiffré par
  // `getApplicationDetailAction` — lire la colonne brute ne trouverait rien.
  // La lecture ne lève jamais : un journal illisible se dit à l'écran.
  const emailsEnvoyes = peutVoirEmailsDesFiches(acteur.role)
    ? await lireEmailsEnvoyesCandidature({
        email: a.email,
        ficheApporteurId: ficheApporteur?.id ?? null,
      })
    : null;
  const questions = parseScreeningQuestions(offer?.screeningQuestions);
  const qParId = new Map(questions.map((q) => [q.id, q]));
  const qLabels: Record<string, string> = {};
  for (const q of questions) qLabels[q.id] = q.labelFr ?? q.id;

  // Formulaire COURT des offres vidéo freelance (2026-09-26) : ni poste, ni
  // expérience, ni disponibilité, ni prétention, ni LinkedIn, ni photo ne sont
  // demandés. Afficher ces lignes à « — » ferait croire à un dossier incomplet ;
  // elles ne réapparaissent que si une valeur existe (dossier antérieur).
  const formulaireCourt = isVideoFreelanceOffer(offer?.slug);
  const montrer = (v: unknown) => !formulaireCourt || (v !== null && v !== undefined && v !== "");

  // « Ses vidéos » (Will, 2026-09-28) : tous les liens vers son travail, d'où
  // qu'ils viennent — formulaire, petit mot, portfolio, et ce qui est arrivé par
  // e-mail et a été recopié au journal. Nos propres messages sont exclus : ils ne
  // portent que nos liens.
  const liens = extraireLiensVideo(
    sourcesDeLiens(
      {
        answers: a.answers,
        motivation: a.motivation,
        linkedinUrl: a.linkedinUrl,
        evenements: frise.map((e) => ({
          type: e.type,
          summary: e.summary,
          occurredAt: e.occurredAt,
          body: e.body,
        })),
      },
      formatDateFrShort,
    ),
  );
  // État de chaque lien au dernier passage du lundi (table absente = rien à dire).
  const etats = new Map(
    (
      await prisma.jobApplicationLink
        .findMany({
          where: { applicationId: a.id },
          select: { url: true, etat: true, verifieLe: true, mortDepuis: true },
        })
        .catch(() => [])
    ).map((l) => [l.url, l]),
  );
  // Vidéos DÉPOSÉES (2026-09-28) : lues ici, relancées si l'antivirus a été
  // interrompu (aucune tâche planifiée ne les reprend).
  await relancerAnalysesEnAttente(a.id);
  const videos = await prisma.jobApplicationVideo
    .findMany({
      where: { applicationId: a.id, statut: { in: ["analyse", "disponible", "rejetee"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, nomOriginal: true, taille: true, statut: true, motifRejet: true },
    })
    .catch(() => []);
  // Un seul compte pour la tuile et pour la phrase « aucune » : une vidéo refusée n'est pas un
  // travail à voir, un lien n'en est un que s'il en montre.
  const travaux =
    videos.filter((v) => v.statut !== "rejetee").length + liens.filter(montreDuTravail).length;

  // Ce que la candidature dit de son poste : l'offre si elle existe encore,
  // sinon l'intitulé figé (spontanée, offre supprimée). Forme du prédicat U2 :
  // offre IMBRIQUÉE (cf. `PosteCandidature`).
  const indicesPoste = {
    offerTitleSnap: a.offerTitleSnap,
    offer: offer
      ? {
          slug: offer.slug,
          titleFr: offer.titleFr,
          employmentType: offer.employmentType,
          secondaryEmploymentType: offer.secondaryEmploymentType,
        }
      : null,
  };
  // U3 — une candidature de FORMATEUR (freelance ou salarié) ne reçoit ni le
  // lien de l'échange apporteur, ni la proposition du réseau d'apporteurs.
  const candidatureFormateur = estCandidatureFormateur(indicesPoste);
  // Lot L0c-2 — modèles « formateur » du composeur (`formateurs.modeles_composeur`).
  const modelesFormateur =
    estCandidatureFormateurFreelance(indicesPoste) && (await lireEtatsEntree()).modeles_composeur;

  // L10/U6 — « Fiche formateur ». La carte n'apparaît que si la fiche existe,
  // ou si la passerelle s'ouvre ET que la personne connectée peut référencer
  // un intervenant (direction : même garde que l'action).
  const formateurLie = a.trainerId
    ? await prisma.trainer
        .findUnique({
          where: { id: a.trainerId },
          select: { id: true, actif: true, sousTraitantNda: true },
        })
        .catch(() => null)
    : null;
  // Lot L-INV — l'invitation à l'échange (`formateurs.invitation_auto` ET
  // `formateurs.suivi_echange`, comme le balayage F1).
  const invitationFormateur =
    estCandidatureFormateurFreelance(indicesPoste) && (await invitationAutoFormateursAllumee())
      ? await prisma.jobApplication
          .findUnique({
            where: { id: a.id },
            select: { invitationFormateurAt: true, rattrapageAt: true, clotureSansSuiteAt: true },
          })
          .catch(() => null)
      : null;
  // V1-A-2 / V1-A-4 : le motif qui retient l'invitation, ou le « à décider » après J+14.
  const resumeInvitation = invitationFormateur
    ? await resumeInvitationDeLaFiche(a.id).catch(() =>
        resumeInvitationFormateur(invitationFormateur),
      )
    : null;
  const montrerFicheFormateur =
    formateurLie !== null ||
    (peutEngager(acteur.role, "contresigner") &&
      peutCreerFicheFormateur({ status: a.status, ...indicesPoste }));

  return (
    <AdminPageShell>
      <AdminPageHeader
        title={`${a.civility ? `${a.civility} ` : ""}${a.firstName} ${a.lastName}`}
        description={`Candidature · ${a.offerTitleSnap} · ${formatDateFrShort(a.submittedAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
            <LienFichePersonne adminPrefix={adminPrefix} email={a.email} />
            <Link href={`/fr/${adminPrefix}/contacts/candidatures`} className="admin-button-ghost">
              ← Liste
            </Link>
          </div>
        }
      />

      <div className="mb-[var(--space-admin-6)] space-y-[var(--space-admin-4)]">
        <div>
          <PastilleStatut statut={a.status} />
          {a.antispamNonVerifie ? (
            <>
              {" "}
              <AdminBadge tone="warning">{LIBELLE_ANTISPAM_NON_VERIFIE}</AdminBadge>
            </>
          ) : null}
        </div>
        {a.antispamNonVerifie ? <p className="admin-meta-small">{EFFET_D_UNE_ACTION}</p> : null}

        {/* Le motif de la décision reste VISIBLE, jamais replié : c'est ce que
          le fondateur doit relire avant de répondre au candidat. */}
        {a.rejectionReason && (a.status === "rejected" || a.status === "withdrawn") ? (
          <EncadreTeinte ton="error" titre="Motif :">
            {LIBELLE_MOTIF_REFUS[a.rejectionReason]}
          </EncadreTeinte>
        ) : null}

        <TuilesCandidature
          tuiles={[
            {
              libelle: "Travaux à voir",
              valeur: travaux,
              ton: travaux > 0 ? "success" : "default",
              icone: Film,
            },
            {
              libelle: "Entretiens",
              valeur: entretiens.length,
              ton: entretiens.length > 0 ? "info" : "default",
              icone: CalendarClock,
            },
            {
              libelle: "Événements au journal",
              valeur: frise.length,
              ton: "default",
              icone: MessageSquare,
            },
            {
              libelle: "Réponses aux questions",
              valeur: Object.keys(a.answers).length,
              ton: "default",
              icone: HelpCircle,
            },
          ]}
        />
      </div>

      <AdminCard>
        <dl className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-y-2 text-sm [&>dd]:[overflow-wrap:anywhere]">
          <dt className="font-medium">Email</dt>
          <dd>{a.email}</dd>
          <dt className="font-medium">Téléphone</dt>
          <dd>{a.phone}</dd>
          <dt className="font-medium">Ville</dt>
          <dd>{a.city ?? "—"}</dd>
          {montrer(a.currentRole) ? (
            <>
              <dt className="font-medium">Poste actuel</dt>
              <dd>{a.currentRole ?? "—"}</dd>
            </>
          ) : null}
          {montrer(a.experienceBand) ? (
            <>
              <dt className="font-medium">Expérience</dt>
              <dd>{a.experienceBand ?? "—"}</dd>
            </>
          ) : null}
          {montrer(a.availability) ? (
            <>
              <dt className="font-medium">Disponibilité</dt>
              <dd>{a.availability ?? "—"}</dd>
            </>
          ) : null}
          {montrer(a.salaryExpectation) ? (
            <>
              <dt className="font-medium">Prétention de revenus</dt>
              <dd>{a.salaryExpectation ?? "—"}</dd>
            </>
          ) : null}
          {montrer(a.linkedinUrl) ? (
            <>
              <dt className="font-medium">LinkedIn</dt>
              <dd>
                {a.linkedinUrl ? (
                  <a href={a.linkedinUrl} target="_blank" rel="noopener" className="admin-link">
                    {a.linkedinUrl}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </>
          ) : null}
          {montrer(a.hasDriverLicense) ? (
            <>
              <dt className="font-medium">Permis</dt>
              <dd>{yn(a.hasDriverLicense)}</dd>
            </>
          ) : null}
          {montrer(a.hasVehicle) ? (
            <>
              <dt className="font-medium">Véhicule</dt>
              <dd>{yn(a.hasVehicle)}</dd>
            </>
          ) : null}
          <dt className="font-medium">CV</dt>
          <dd>
            {a.hasCv && a.cvAbsent ? (
              <span className="font-semibold text-[color:var(--color-admin-destructive)]">
                {a.stockageInaccessible ? MESSAGE_STOCKAGE_INACCESSIBLE : MESSAGE_FICHIER_ABSENT}
              </span>
            ) : a.hasCv ? (
              // Pas de <Link> : le préchargement écrirait un faux accès au CV à chaque ouverture de la fiche.
              // Pas de `download` : le texte d'un refus de l'antivirus ne s'afficherait pas. La route
              // impose déjà le téléchargement.
              <a
                href={`/fr/${adminPrefix}/contacts/candidatures/${a.id}/cv`}
                className="admin-link"
              >
                Télécharger {a.cvOriginalName ?? ""}
              </a>
            ) : (
              <DeposerCv applicationId={a.id} />
            )}
          </dd>
          {montrer(a.hasPhoto || null) ? (
            <>
              <dt className="font-medium">Photo</dt>
              <dd>
                {a.hasPhoto && a.photoAbsent ? (
                  <span className="font-semibold text-[color:var(--color-admin-destructive)]">
                    {a.stockageInaccessible
                      ? MESSAGE_STOCKAGE_INACCESSIBLE
                      : MESSAGE_FICHIER_ABSENT}
                  </span>
                ) : a.hasPhoto ? (
                  <PhotoCandidat
                    href={`/fr/${adminPrefix}/contacts/candidatures/${a.id}/photo`}
                    mimeType={a.photoMimeType}
                    nomOriginal={a.photoOriginalName}
                  />
                ) : (
                  "non fournie"
                )}
              </dd>
            </>
          ) : null}
        </dl>
      </AdminCard>

      {a.motivation ? (
        <AdminCard>
          <h3 className="admin-section-title">Petit mot du candidat</h3>
          <p className="text-sm whitespace-pre-wrap">{a.motivation}</p>
        </AdminCard>
      ) : null}

      <AdminCard>
        <h3 className="admin-section-title">Ses vidéos</h3>
        {videos.length > 0 ? (
          <div className="mb-[var(--space-admin-4)] space-y-[var(--space-admin-4)]">
            {videos.map((v) => (
              <CarteEtat key={v.id} ton={estEtatMedia(v.statut) ? tonDeEtat(v.statut) : "neutral"}>
                <p className="text-sm font-medium">
                  {v.nomOriginal}{" "}
                  <span className="admin-meta-small">· {tailleLisible(v.taille)}</span>{" "}
                  {v.statut === "analyse" && v.motifRejet === VIDEO_NON_CONTROLEE ? (
                    <AdminBadge tone="warning">Non contrôlée</AdminBadge>
                  ) : estEtatMedia(v.statut) ? (
                    <PastilleEtat etat={v.statut} />
                  ) : null}
                  {v.statut === "analyse" && v.motifRejet === VIDEO_NON_CONTROLEE ? (
                    <span className="admin-meta-small"> · {v.motifRejet}</span>
                  ) : null}
                  {v.statut === "rejetee" ? (
                    <span className="admin-meta-small"> · {v.motifRejet ?? "motif inconnu"}</span>
                  ) : null}
                </p>
                {v.statut === "disponible" ? (
                  <video
                    controls
                    preload="metadata"
                    src={`/fr/${adminPrefix}/contacts/candidatures/${a.id}/video/${v.id}`}
                    style={{ width: "100%", maxWidth: 360, maxHeight: 480, background: "black" }}
                  />
                ) : null}
              </CarteEtat>
            ))}
          </div>
        ) : null}
        {travaux === 0 ? (
          <AdminEmptyState
            variant="inline"
            icon={<Film size={20} />}
            title="Aucune vidéo ni lien vers son travail"
            description="Vous pouvez lui demander 2 ou 3 montages."
          />
        ) : null}
        {liens.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {liens.map((l) => (
              <li key={l.url}>
                <AdminBadge tone="neutral">{l.plateforme}</AdminBadge>{" "}
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-link"
                  style={{ wordBreak: "break-all" }}
                >
                  {l.url}
                </a>{" "}
                <span className="admin-meta-small">· {l.source}</span>
                {(() => {
                  const e = etats.get(l.url.slice(0, 2000));
                  if (!e) return null;
                  if (e.etat === "mort")
                    return (
                      <>
                        {" "}
                        <AdminBadge tone="destructive">
                          lien mort depuis le {formatDateFrShort(e.mortDepuis ?? e.verifieLe)}
                        </AdminBadge>
                      </>
                    );
                  if (e.etat === "vivant")
                    return (
                      <span className="admin-meta-small">
                        {" "}
                        · vérifié le {formatDateFrShort(e.verifieLe)}
                      </span>
                    );
                  return null;
                })()}
              </li>
            ))}
          </ul>
        ) : null}
      </AdminCard>

      {Object.keys(a.answers).length > 0 ? (
        <AdminCard>
          <h3 className="admin-section-title">Réponses aux questions</h3>
          <dl className="space-y-3 text-sm">
            {/* Dans l'ordre des QUESTIONS, pas dans celui de la base : Postgres
                range les clés d'un JSONB à sa façon (mesuré le 2026-09-26 : les
                prix sortaient mélangés au matériel et aux liens). Une réponse à
                une question retirée depuis garde sa place, à la fin. */}
            {[
              ...Object.keys(qLabels).filter((qid) => qid in a.answers),
              ...Object.keys(a.answers).filter((qid) => !(qid in qLabels)),
            ]
              .map((qid) => [qid, a.answers[qid]] as const)
              .map(([qid, val]) => (
                <Fragment key={qid}>
                  <dt className="font-medium">{qLabels[qid] ?? qid}</dt>
                  <dd className="text-fg-muted whitespace-pre-wrap">
                    {val ? valeurAffichee(qParId.get(qid), val) : val}
                  </dd>
                </Fragment>
              ))}
          </dl>
        </AdminCard>
      ) : null}

      {/* Lot 1 — LA FRISE, avant le formulaire de suivi.
          Ce qu'on veut savoir en ouvrant un dossier n'est pas « quel est son
          statut » mais « où en est-on avec cette personne ». L'histoire d'abord,
          la décision ensuite. */}
      {/* Les entretiens AVANT l'historique : c'est ce qui est en cours, et
          c'est le geste qu'on vient poser. La frise raconte, elle attend. */}
      <AdminCard>
        <h3 className="admin-section-title">Entretiens</h3>
        <Entretiens
          applicationId={a.id}
          entretiens={entretiens.map((e) => ({
            id: e.id,
            round: e.round,
            mode: e.mode,
            state: e.state,
            scheduledAt: e.scheduledAt.toISOString(),
            heldAt: e.heldAt?.toISOString() ?? null,
            location: e.location,
            conductedByName: e.conductedByName,
            debrief: e.debrief,
            outcome: e.outcome,
          }))}
        />
      </AdminCard>

      <AdminCard>
        <h3 className="admin-section-title">Historique</h3>
        <div className="mb-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-3)]">
          <ComposerReponse
            applicationId={a.id}
            prenom={a.firstName}
            poste={a.offerTitleSnap}
            // Calculés ICI, côté serveur : `liensInsertionComposeur` tire
            // `@/content/imprimes` (donc `pricing.ts`) et lit `env` — deux
            // imports qu'un composant CLIENT ne doit pas tirer dans son
            // bundle pour trois boutons. Même doctrine que `OPTIONS_STATUT`
            // dans `ApplicationsV2.tsx`.
            liensInsertion={liensInsertionComposeur(env.CALENDLY_APPORTEUR_URL, {
              candidatureFormateur,
              ...(modelesFormateur ? { echangeFormateurPour: a.id } : {}),
            })}
            modelesFormateur={modelesFormateur}
          />
          <ConsignerAuJournal applicationId={a.id} />
        </div>
        {/* Lot L3 (2026-10-07) — les réponses du candidat relevées dans la boîte
            Zoho Mail, avec « Ouvrir dans Zoho ». Rien tant qu'aucune n'est arrivée. */}
        <ReponsesRecuesCandidat applicationId={a.id} role={acteur.role} />
        <FriseCandidature entrees={frise} accuse={accuse} />
      </AdminCard>

      {/* E4 — les e-mails partis vers cette personne, dans le tableau que
          partagent toutes ses fiches. Ici les lignes rattachées à SA
          candidature sont voulues (accusé de réception, réponses du composeur,
          invitation à l'échange) : c'est le seul écran qui les demande, et il
          est déjà réservé aux administrateurs. */}
      {emailsEnvoyes ? (
        <EmailsEnvoyesDeLaFiche
          titre="E-mails envoyés"
          emails={emailsEnvoyes.emails}
          base={`/fr/${adminPrefix}`}
          tronque={emailsEnvoyes.tronque}
          adresses={emailsEnvoyes.adresses}
          panne={emailsEnvoyes.panne}
        />
      ) : null}

      {/* 2026-09-28 (Will) — proposer AUSSI le réseau d'apporteurs d'affaires
          indépendants à une personne qui a postulé à une offre salariée. La
          candidature au poste n'en est pas modifiée. Jamais à un formateur (U3). */}
      {candidatureFormateur ? null : (
        <AdminCard>
          <h3 className="admin-section-title">Réseau d&apos;apporteurs</h3>
          <ProposerReseauApporteurs
            applicationId={a.id}
            ficheExistante={
              ficheApporteur
                ? {
                    lien: adminPath("fr", `contacts/commercial/${ficheApporteur.id}`),
                    creeeLe: formatDateFrShort(ficheApporteur.creeeLe),
                  }
                : null
            }
            lienCalendlyConfigure={estLienCalendlyValide(env.CALENDLY_APPORTEUR_URL ?? "")}
          />
        </AdminCard>
      )}

      {invitationFormateur ? (
        <AdminCard>
          <h3 className="admin-section-title">Invitation à l&apos;échange</h3>
          <InvitationFormateur
            candidatureId={a.id}
            peutDeclarer={peutEngager(acteur.role, "habiliter_formateur")}
            resume={resumeInvitation ?? resumeInvitationFormateur(invitationFormateur)}
          />
          {/* V2-N-6 — l'issue de l'échange (« Retenu »…) se note dans Rendez-vous : la
              fiche n'y menait pas, il fallait savoir où chercher. */}
          <p className="admin-meta-small mt-[var(--space-admin-3)]">
            L&apos;échange a eu lieu ? Notez son issue dans{" "}
            <Link href={`/fr/${adminPrefix}/rendez-vous?vue=point`} className="admin-link">
              Rendez-vous › À faire le point
            </Link>
            .
          </p>
        </AdminCard>
      ) : null}
      {montrerFicheFormateur ? (
        <AdminCard>
          <h3 className="admin-section-title">Fiche formateur</h3>
          <CreerFicheFormateur
            applicationId={a.id}
            statutPropose={statutFormateurDepuisOffre(indicesPoste)}
            ficheExistante={
              formateurLie
                ? {
                    lien: adminPath("fr", `qualiopi/formateurs/${formateurLie.id}`),
                    mention: mentionActivationFormateur(formateurLie),
                  }
                : null
            }
          />
        </AdminCard>
      ) : null}

      <AdminCard>
        <h3 className="admin-section-title">Suivi</h3>
        <ApplicationStatusForm
          id={a.id}
          status={a.status}
          internalNotes={a.internalNotes}
          assignedTo={a.assignedTo}
          rejectionReason={a.rejectionReason}
          needsAttention={a.needsAttention}
        />
      </AdminCard>
    </AdminPageShell>
  );
}

/**
 * Photo du candidat : affichée quand le navigateur sait la rendre, proposée en
 * téléchargement sinon.
 *
 * 🔴 Le téléversement accepte le HEIC — format par défaut des iPhone — qu'aucun
 * navigateur hors Safari ne sait afficher, et que la route de consultation sert
 * donc en `application/octet-stream`. Une balise `<img>` inconditionnelle
 * produirait une image cassée : on aurait demandé une photo au candidat pour ne
 * jamais la voir, sans qu'aucune erreur ne le signale.
 */
const TYPES_AFFICHABLES = new Set(["image/jpeg", "image/png", "image/webp"]);

function PhotoCandidat({
  href,
  mimeType,
  nomOriginal,
}: {
  href: string;
  mimeType: string | null;
  nomOriginal: string | null;
}): React.ReactElement {
  if (mimeType && TYPES_AFFICHABLES.has(mimeType)) {
    return (
      <>
        <PhotoApercu
          href={href}
          alt={`Photo de candidature${nomOriginal ? ` (${nomOriginal})` : ""}`}
        />
        <p className="admin-meta-small">
          <a href={href} target="_blank" rel="noreferrer" className="admin-link">
            Ouvrir la photo
          </a>
        </p>
      </>
    );
  }

  return (
    <>
      <a href={href} className="admin-link">
        Télécharger {nomOriginal ?? "la photo"}
      </a>
      <p className="admin-meta-small">
        Format non affichable dans le navigateur{mimeType ? ` (${mimeType})` : ""} — souvent une
        photo iPhone au format HEIC.
      </p>
    </>
  );
}
