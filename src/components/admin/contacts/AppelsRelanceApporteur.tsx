// Fiche apporteur — l'historique des appels de relance (« À appeler », 2026-12-09).
//
// Réservé aux rôles qui peuvent contresigner (même droit que le geste). Les notes sont déchiffrées
// ICI, côté serveur, et jamais écrites au journal. Information ACCESSOIRE : si la lecture échoue
// (ou si la table n'est pas encore migrée), la fiche s'affiche sans ce bloc.

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { peutEngager } from "@/server/auth/habilitations";
import { formatDateFrShort } from "@/lib/format-date-fr";
import { origineEnBase } from "@/features/apporteurs-reseau/expiration-lien";
import { retraitDe } from "@/features/apporteurs-reseau/retrait";
import { BoutonNoterAppel } from "./BoutonNoterAppel";

const LIBELLE_DECISION: Readonly<Record<string, string>> = {
  va_signer: "Il va signer",
  rappeler: "À rappeler",
  clore: "Dossier classé",
};

export async function AppelsRelanceApporteur({
  submissionId,
  role,
  nom,
}: {
  submissionId: string;
  role: string | null | undefined;
  nom: string;
}) {
  if (!peutEngager(role, "contresigner")) return null;
  const d = await lire(submissionId);
  if (!d) return null;
  const { dossierId, eligible, appels } = d;
  return (
    <section className="admin-card p-[var(--space-admin-4)]" aria-labelledby="appels-titre">
      <h2 id="appels-titre" className="admin-h2">
        Appels de relance
      </h2>
      {appels.length === 0 ? (
        <p>Aucun appel noté.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-2)]">
          {appels.map((a) => (
            <li key={a.id}>
              <strong>{formatDateFrShort(a.appeleAt)}</strong> · {a.joint ? "Joint" : "Messagerie"}{" "}
              · {LIBELLE_DECISION[a.decision] ?? a.decision}
              {a.revoirLe ? ` le ${formatDateFrShort(a.revoirLe)}` : ""}
              {a.parNom ? ` · ${a.parNom}` : ""}
              {a.notes ? <p>{a.notes}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {eligible ? (
        <div className="mt-[var(--space-admin-3)]">
          <BoutonNoterAppel apporteurId={dossierId} nom={nom} nombreAppels={appels.length} />
        </div>
      ) : null}
    </section>
  );
}

async function lire(submissionId: string) {
  try {
    const fiche = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { contactEmailHash: true },
    });
    const dossier = await prisma.apporteurReseau.findFirst({
      where: {
        OR: [
          { submissionId },
          ...(fiche?.contactEmailHash ? [{ emailHash: fiche.contactEmailHash }] : []),
        ],
      },
      // Plusieurs dossiers possibles pour la même personne : le plus récent, toujours.
      orderBy: { creeAt: "desc" },
      select: {
        id: true,
        statut: true,
        signeParApporteurAt: true,
        submissionId: true,
        effaceLe: true,
      },
    });
    if (!dossier) return null;
    const lignes = await prisma.apporteurAppel.findMany({
      where: { apporteurId: dossier.id },
      orderBy: { appeleAt: "desc" },
      select: {
        id: true,
        appeleAt: true,
        joint: true,
        notes: true,
        decision: true,
        revoirLe: true,
        parNom: true,
      },
    });
    // Le bouton suit le serveur : ni signé, ni effacé, ni classé ; et un contrat PARTI (sans lui, le
    // dossier n'est pas « à appeler »).
    let eligible =
      dossier.statut === "dossier_en_cours" &&
      dossier.signeParApporteurAt === null &&
      dossier.effaceLe === null;
    if (eligible && (await retraitDe(dossier.id))) eligible = false;
    if (
      eligible &&
      !(await origineEnBase(dossier.id, dossier.submissionId, { partisSeulement: true }))
    )
      eligible = false;
    if (lignes.length === 0 && !eligible) return null;
    // Notes déchiffrées côté serveur, jamais journalisées.
    const appels = lignes.map((l) => ({ ...l, notes: l.notes ? decryptPii(l.notes) : null }));
    return { dossierId: dossier.id, eligible, appels };
  } catch (err) {
    Sentry.captureException(err, { tags: { ecran: "fiche-apporteur", etape: "appels" } });
    return null;
  }
}
