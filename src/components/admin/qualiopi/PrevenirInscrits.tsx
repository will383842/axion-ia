/**
 * L5d, temps 2 — bloc « Prévenir les inscrits » de la fiche session : ce qui a changé et combien
 * de personnes sont visées, AVANT le clic. Composant serveur ; seul le bouton est client.
 */

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { lireAnnonce, lireDestinataires } from "@/server/qualiopi/sessions/lecture-annonce";
import { PrevenirInscritsBouton } from "@/components/admin/qualiopi/PrevenirInscritsBouton";

const CAS = {
  annulation: "La session est annulée.",
  report: "La session est reportée.",
  modification: "La session a changé :",
} as const;

const CHANGEMENTS = { dates: "les dates", lieu: "le lieu", formateur: "le formateur" } as const;

export async function PrevenirInscrits({
  sessionId,
  baseSessions,
}: {
  sessionId: string;
  baseSessions: string;
}) {
  const lu = await lireAnnonce(sessionId, new Date());
  if (lu === null) return null;
  const { session, verdict } = lu;

  const nouvelle =
    session.statut === "reportee"
      ? await prisma.trainingSession.findFirst({
          where: { sessionReporteeId: sessionId },
          select: { id: true },
        })
      : null;
  const destinataires =
    verdict.type === "changement" ? await lireDestinataires({ ...session, id: sessionId }) : null;

  return (
    <div className="mt-[var(--space-admin-4)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
      <h3 className="mb-2 font-semibold">Prévenir les inscrits</h3>
      {verdict.type === "refus" ? (
        <p className="text-sm">
          {verdict.motif}{" "}
          {nouvelle ? (
            <Link className="underline" href={`${baseSessions}/${nouvelle.id}`}>
              Ouvrir la nouvelle session
            </Link>
          ) : null}
        </p>
      ) : (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            {CAS[verdict.cas]}
            {verdict.changements.length > 0
              ? ` ${verdict.changements.map((c) => CHANGEMENTS[c]).join(", ")}.`
              : ""}
          </p>
          {verdict.nonCitesAuReport.length > 0 ? (
            <p>
              L&apos;e-mail de report ne cite pas :{" "}
              {verdict.nonCitesAuReport.map((c) => CHANGEMENTS[c]).join(", ")}. Une fois le report
              envoyé, cliquez de nouveau pour l&apos;annoncer.
            </p>
          ) : null}
          <p>
            Personnes visées : {destinataires?.stagiaires.length ?? 0} stagiaire(s) et{" "}
            {destinataires?.entreprises.length ?? 0} entreprise(s). Les formateurs ne sont pas
            concernés par ce bouton.
          </p>
          <p>
            Aucun e-mail ne part sans votre validation.{" "}
            <strong>
              Validez-les avant le démarrage de la session : un e-mail pas encore validé à ce
              moment-là sera retenu et ne partira pas.
            </strong>
          </p>
          <PrevenirInscritsBouton sessionId={sessionId} />
        </div>
      )}
    </div>
  );
}
