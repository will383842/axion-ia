// Reply history timeline — Server Component (Sprint Notif Infra 2026-05-26).
//
// Affiche toutes les SubmissionReply liees a une Submission, triees par
// repliedAt desc. Statut delivery visuel + bouton retry pour les replies
// failed. Un rebond (adresse refusée) n'est jamais rejouable. Le HTML enregistré
// est toujours MASQUÉ à l'affichage : il peut porter le lien d'opposition du
// destinataire (jeton), qu'aucun écran de la console ne doit montrer.
//
// Lot L4c : bandeaux de pré-vol (adresse morte, mise à l'écart, opposition, plainte), boutons
// « Renvoyer » / « Renvoyer à une autre adresse », lien « Appeler » (`tel:`) pour le rôle autorisé.
//
// Lot L4b : les libellés d'état viennent d'`etatLivraison` (source unique, honnête : « Partie » n'est
// jamais « Reçue »). Police jamais sous 14 px (`text-sm` = 15 px) ; la forme et le libellé disent
// l'état, la couleur n'est qu'un renfort.

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { prisma } from "@/lib/prisma";
import { enveloppeExpedition } from "@/lib/email/enveloppe";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { etatLivraison, type TonEtatLivraison } from "@/lib/email/etat-livraison";
import { lireDernierAppelWebhook } from "@/server/email/webhook-battement";
import { estIssueInconnue } from "@/lib/email/reponse-manuelle-etat";
import { lireBandeauPreVol } from "@/features/admin-submissions/pre-vol-reponse";
import {
  delaiRenvoiAtteint,
  libelleRefusEnvoi,
  lienAppel,
} from "@/features/admin-submissions/libelles-renvoi";
import { BoutonsRenvoiReponse } from "./BoutonsRenvoiReponse";
import { RetryFailedReplyButton } from "./RetryFailedReplyButton";
import { MarquerEnvoyeeButton } from "./MarquerEnvoyeeButton";

interface Props {
  submissionId: string;
  /**
   * Numéro de la personne, DÉJÀ filtré par l'appelant : il ne le donne que si le rôle voit les
   * coordonnées des fiches (`peutVoirEmailsDesFiches`). Sans numéro, aucun lien « Appeler ».
   */
  numeroAppel?: string | null;
}

// Classes de pastille existantes dans `admin.css` (le ton « success » / « danger » d'avant n'y était
// défini nulle part : la pastille n'avait ni fond ni couleur).
const CLASSE_PASTILLE: Record<TonEtatLivraison, string> = {
  neutre: "admin-badge-archived",
  succes: "admin-badge-processed",
  attention: "admin-badge-warning",
  danger: "admin-badge-error",
};

/** Ce qu'on conseille quand la réponse n'est pas arrivée : « Réessayer » n'y sert à rien. */
const CONSIGNE_NON_REMISE = "Vérifiez l'adresse avant d'écrire de nouveau.";
const CONSIGNE_INDESIRABLE =
  "La personne a classé ce message en indésirable : ne lui écrivez plus sans son accord.";

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function lireAvecColonnes(submissionId: string) {
  return prisma.submissionReply.findMany({
    where: { submissionId },
    orderBy: { repliedAt: "desc" },
    select: {
      id: true,
      repliedAt: true,
      repliedByName: true,
      subject: true,
      bodyHtml: true,
      bodyText: true,
      deliveryStatus: true,
      providerMessageId: true,
      sentAt: true,
      failedAt: true,
      errorMsg: true,
      retryCount: true,
      livraisonEvenement: true,
      livraisonLe: true,
      livraisonMotif: true,
    },
  });
}

async function lireSansColonnes(submissionId: string) {
  const lignes = await prisma.submissionReply.findMany({
    where: { submissionId },
    orderBy: { repliedAt: "desc" },
    select: {
      id: true,
      repliedAt: true,
      repliedByName: true,
      subject: true,
      bodyHtml: true,
      bodyText: true,
      deliveryStatus: true,
      providerMessageId: true,
      sentAt: true,
      failedAt: true,
      errorMsg: true,
      retryCount: true,
    },
  });
  return lignes.map((l) => ({
    ...l,
    livraisonEvenement: null as string | null,
    livraisonLe: null as Date | null,
    livraisonMotif: null as string | null,
  }));
}

/**
 * Les réponses d'une demande. Lit les colonnes de livraison (L4a) ; si la base n'est pas encore
 * migrée (P2022, fenêtre entre le code et la migration), relit sans elles : l'écran reste lisible.
 */
async function lireReponses(
  submissionId: string,
): Promise<Awaited<ReturnType<typeof lireAvecColonnes>>> {
  try {
    return await lireAvecColonnes(submissionId);
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== "P2022") throw e;
    return lireSansColonnes(submissionId);
  }
}

export async function ReplyHistory({
  submissionId,
  numeroAppel = null,
}: Props): Promise<React.ReactElement> {
  const replies = await lireReponses(submissionId);
  const bandeau = await lireBandeauPreVol(submissionId);
  const lienTel = lienAppel(numeroAppel);
  const aUnePlainte = replies.some((r) => r.deliveryStatus === "complained");
  const contexte = {
    dernierAppelWebhook: await lireDernierAppelWebhook(),
    maintenant: new Date(),
  };

  const enveloppe = enveloppeExpedition();

  const bandeaux = (
    <>
      {bandeau?.refus && (
        <p
          role="alert"
          className="mt-3 rounded bg-[color:var(--color-admin-danger-bg)] p-2 text-sm text-[color:var(--color-admin-danger-fg)]"
        >
          {libelleRefusEnvoi(bandeau.refus)}
        </p>
      )}
      {bandeau?.opposition && (
        <p
          role="status"
          className="mt-3 rounded bg-[color:var(--color-admin-warning-bg)] p-2 text-sm text-[color:var(--color-admin-warning-fg)]"
        >
          ⚠ Cette personne a demandé à ne plus être sollicitée. Une réponse à sa demande peut
          partir, mais n&apos;ajoutez rien qui ressemble à une relance.
        </p>
      )}
      {aUnePlainte && (
        <p
          role="status"
          className="mt-3 rounded bg-[color:var(--color-admin-warning-bg)] p-2 text-sm text-[color:var(--color-admin-warning-fg)]"
        >
          ⚠ Cette personne a déjà classé l&apos;une de vos réponses en indésirable.
        </p>
      )}
    </>
  );

  if (replies.length === 0) {
    return (
      <div className="admin-card admin-card-wide">
        <h2 className="admin-h2">Réponses envoyées depuis la console</h2>
        {bandeaux}
        <p className="text-sm text-[color:var(--color-admin-fg-muted)]">
          Aucune réponse envoyée pour le moment.
        </p>
      </div>
    );
  }

  return (
    <div className="admin-card admin-card-wide">
      <h2 className="admin-h2">Réponses envoyées depuis la console ({replies.length})</h2>
      {bandeaux}
      <ul className="mt-4 space-y-3">
        {replies.map((r) => {
          const etat = etatLivraison(
            {
              deliveryStatus: r.deliveryStatus,
              sentAt: r.sentAt,
              errorMsg: r.errorMsg,
              livraisonEvenement: r.livraisonEvenement ?? null,
              livraisonMotif: r.livraisonMotif ?? null,
            },
            contexte,
          );
          // Seul un échec d'envoi se rejoue ; un rebond demande d'écrire de nouveau.
          const isRetryable = r.deliveryStatus === "failed";
          const nonRemise = r.deliveryStatus === "bounced" || r.deliveryStatus === "complained";
          const consigne =
            r.deliveryStatus === "complained" ? CONSIGNE_INDESIRABLE : CONSIGNE_NON_REMISE;
          const incertain = estIssueInconnue(r.errorMsg);
          // « Renvoyer » : une réponse non remise, ou « retardée » depuis plus de 24 h. Jamais sur
          // une plainte (la personne a demandé qu'on n'écrive plus) ni sur une réponse en cours.
          const retardeeAssezLongtemps =
            etat.code === "retardee" && delaiRenvoiAtteint(r.sentAt, contexte.maintenant);
          const peutRenvoyer =
            etat.code === "non-remise-adresse" ||
            etat.code === "non-remise-refusee" ||
            retardeeAssezLongtemps;
          const peutAppeler =
            lienTel !== null &&
            (etat.code === "non-remise-adresse" ||
              etat.code === "non-remise-refusee" ||
              etat.code === "retardee");
          const masque = masquerSecretsEmail({
            subject: r.subject,
            html: r.bodyHtml,
            text: r.bodyText,
          });
          return (
            <li
              key={r.id}
              className="rounded-lg border border-[color:var(--color-admin-border-default)] bg-[color:var(--color-admin-paper)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">
                    Réponse envoyée par {r.repliedByName} · {formatDateTime(r.repliedAt)}
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--color-admin-fg-muted)]">
                    Sujet : {r.subject}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium ${CLASSE_PASTILLE[etat.ton]}`}
                >
                  <span aria-hidden="true">{etat.symbole}</span>
                  {etat.libelle}
                  {r.retryCount > 0 ? ` · tentative ${r.retryCount}` : ""}
                </span>
              </div>

              {etat.precision && (
                <p className="mt-2 text-sm text-[color:var(--color-admin-fg-muted)]">
                  {etat.precision}
                </p>
              )}

              {etat.avertissement && (
                <p
                  role="status"
                  className="mt-2 rounded bg-[color:var(--color-admin-warning-bg)] p-2 text-sm text-[color:var(--color-admin-warning-fg)]"
                >
                  ⚠ {etat.avertissement}
                </p>
              )}

              {r.errorMsg && (
                <p className="mt-2 rounded bg-[color:var(--color-admin-danger-bg)] p-2 text-sm text-[color:var(--color-admin-danger-fg)]">
                  Erreur : {r.errorMsg.slice(0, 300)}
                </p>
              )}

              {nonRemise && (
                <p
                  role="status"
                  className="mt-2 rounded bg-[color:var(--color-admin-warning-bg)] p-2 text-sm text-[color:var(--color-admin-warning-fg)]"
                >
                  {consigne}
                </p>
              )}

              {/* Le texte est visible d'emblée ; seule la mise en forme se déplie. */}
              <div className="mt-3 rounded bg-[color:var(--color-admin-bg-subtle)] p-3 text-sm whitespace-pre-wrap">
                {masque.text}
              </div>
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-[color:var(--color-admin-fg-muted)]">
                  Voir la mise en forme envoyée
                </summary>
                <div className="mt-2">
                  <LecteurEmail
                    html={masque.html}
                    texte={masque.text}
                    de={enveloppe.from}
                    repondreA={enveloppe.replyTo}
                    objet={masque.subject}
                    titre={`Réponse envoyée : ${masque.subject}`}
                  />
                </div>
              </details>

              {etat.code === "retardee" && !retardeeAssezLongtemps && (
                <p className="mt-2 text-sm text-[color:var(--color-admin-fg-muted)]">
                  Notre service réessaie seul. Le renvoi sera possible 24 h après le premier essai.
                </p>
              )}

              {isRetryable && <RetryFailedReplyButton replyId={r.id} incertain={incertain} />}
              {r.deliveryStatus === "failed" && incertain && (
                <MarquerEnvoyeeButton replyId={r.id} gabarit="submission-reply" />
              )}
              {peutRenvoyer && (
                <BoutonsRenvoiReponse
                  replyId={r.id}
                  memeAdresse={etat.code !== "non-remise-adresse"}
                />
              )}
              {peutAppeler && lienTel && (
                <p className="mt-3">
                  <a href={lienTel} className="admin-button-ghost">
                    Appeler
                  </a>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
