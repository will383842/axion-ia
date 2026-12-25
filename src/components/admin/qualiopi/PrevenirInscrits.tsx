/**
 * L5d, temps 2 — bloc « Prévenir les inscrits » de la fiche session : ce qui a changé et combien
 * de personnes sont visées, AVANT le clic. Composant serveur ; seul le bouton est client.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { lireAnnonce } from "@/server/qualiopi/sessions/lecture-annonce";
import { PrevenirInscritsBouton } from "@/components/admin/qualiopi/PrevenirInscritsBouton";

const CAS = {
  annulation: "La session est annulée.",
  report: "La session est reportée.",
  modification: "La session a changé :",
} as const;

const CHANGEMENTS = { dates: "les dates", lieu: "le lieu", formateur: "le formateur" } as const;

const fr = (jour: string): string => jour.split("-").reverse().join("/");
const periode = (debut: string, fin: string): string =>
  debut === fin ? `le ${fr(debut)}` : `du ${fr(debut)} au ${fr(fin)}`;
const uniques = <T,>(v: readonly T[]): T[] => [...new Set(v)];

export async function PrevenirInscrits({
  sessionId,
  baseSessions,
  peutEcrire,
}: {
  sessionId: string;
  baseSessions: string;
  peutEcrire: boolean;
}) {
  let lu: Awaited<ReturnType<typeof lireAnnonce>>;
  try {
    lu = await lireAnnonce(sessionId, new Date());
  } catch (err) {
    Sentry.captureException(err, { tags: { component: "PrevenirInscrits" } });
    return (
      <Cadre>
        <p role="alert" className="text-sm">
          Impossible de vérifier qui prévenir pour le moment. Rechargez la page avant de préparer.
        </p>
      </Cadre>
    );
  }
  if (lu === null) return null;
  const { session, refus } = lu;

  const nouvelle =
    session.statut === "reportee"
      ? await prisma.trainingSession.findFirst({
          where: { sessionReporteeId: sessionId },
          select: { id: true },
        })
      : null;
  if (refus !== null) {
    return (
      <Cadre>
        <p className="text-sm">
          {refus}{" "}
          {nouvelle ? (
            <Link className="underline" href={`${baseSessions}/${nouvelle.id}`}>
              Ouvrir la nouvelle session
            </Link>
          ) : null}
        </p>
      </Cadre>
    );
  }

  const vises = <D extends { verdict: { type: string } }>(l: readonly D[]) =>
    l.filter((d) => d.verdict.type === "changement");
  const stagiaires = vises(lu.stagiaires);
  const entreprises = vises(lu.entreprises);
  const verdicts = [...stagiaires, ...entreprises].flatMap(({ verdict }) =>
    verdict.type === "changement" ? [verdict] : [],
  );
  // L'union de ce qui sera annoncé, tous destinataires confondus.
  const changements = uniques(verdicts.flatMap((v) => v.changements));
  const nonCites = uniques(verdicts.flatMap((v) => v.nonCitesAuReport));
  const dates = uniques(
    verdicts
      .filter((v) => v.cas === "report" || v.changements.includes("dates"))
      .map((v) => {
        const avant = periode(v.ancienDebut, v.ancienneFin);
        const apres = periode(v.annonce.debut, v.annonce.fin);
        return avant === apres
          ? `Mêmes jours (${apres}) : horaires ou journées.`
          : `Dates : ${avant} → ${apres}.`;
      }),
  );

  return (
    <Cadre>
      <div className="flex flex-col gap-2 text-sm">
        {uniques(verdicts.map((v) => v.cas)).map((cas) => (
          <p key={cas}>
            {CAS[cas]}
            {cas === "modification" && changements.length > 0
              ? ` ${changements.map((c) => CHANGEMENTS[c]).join(", ")}.`
              : ""}
          </p>
        ))}
        {dates.map((d) => (
          <p key={d}>{d}</p>
        ))}
        {verdicts.some((v) => v.incertain) ? (
          <p>
            Les journées ont été modifiées ; nous ne pouvons pas dire si les horaires ont changé.
          </p>
        ) : null}
        {nonCites.length > 0 ? (
          <p>
            L&apos;e-mail de report ne cite pas : {nonCites.map((c) => CHANGEMENTS[c]).join(", ")}.
            Une fois le report envoyé, cliquez de nouveau pour l&apos;annoncer.
          </p>
        ) : null}
        <p>
          Personnes visées : {stagiaires.length} stagiaire(s) et {entreprises.length} entreprise(s).
          Les formateurs ne sont pas concernés par ce bouton.
        </p>
        <p>
          Aucun e-mail ne part sans votre validation.{" "}
          <strong>
            Validez-les avant le démarrage de la session : un e-mail pas encore validé à ce
            moment-là sera retenu et ne partira pas.
          </strong>
        </p>
        {peutEcrire ? <PrevenirInscritsBouton sessionId={sessionId} /> : null}
      </div>
    </Cadre>
  );
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <div className="mt-[var(--space-admin-4)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
      <h3 className="mb-2 font-semibold">Prévenir les inscrits</h3>
      {children}
    </div>
  );
}
