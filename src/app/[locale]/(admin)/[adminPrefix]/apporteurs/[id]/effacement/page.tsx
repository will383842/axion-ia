/**
 * Console : effacer un apporteur à sa demande. Super administrateur seul, éteint sans
 * `APPORTEUR_EFFACEMENT_CONSOLE_ENABLED` (la page n'existe pas). Montre d'abord ce qui sera vidé et ce qui est gardé,
 * puis demande deux confirmations. Composant serveur, formulaires HTML ; l'action refait tous les contrôles.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminButton, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { effacerApporteurFormAction } from "@/features/apporteurs-reseau/actions-effacement";
import { apercuEffacement, type LigneApercu } from "@/features/apporteurs-reseau/effacement-apercu";
import { effacementConsoleActif } from "@/features/apporteurs-reseau/interrupteur-effacement-console";
import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { gardePage } from "@/server/auth/garde-page";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Effacer un apporteur | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Liste({ lignes }: { lignes: readonly LigneApercu[] }) {
  return (
    <ul className="flex flex-col gap-[var(--space-admin-2)]">
      {lignes.map((l) => (
        <li key={l.libelle}>
          {l.libelle}
          {l.nombre === undefined ? null : ` : ${l.nombre}`}
        </li>
      ))}
    </ul>
  );
}

export default async function EffacementApporteurPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!effacementConsoleActif()) notFound();
  const { adminPrefix, id: brut } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!peutEngager(acces.role, "effacer_apporteur"))
    return (
      <AccesRefuse
        motif={MOTIF_REFUS.effacer_apporteur}
        retourHref={`/fr/${adminPrefix}/apporteurs`}
      />
    );
  if (!UUID.test(brut)) notFound();
  const id = brut.toLowerCase();
  const [apercu, fiche, sp] = await Promise.all([
    apercuEffacement(id),
    prisma.apporteurReseau.findUnique({ where: { id }, select: { prenom: true, nom: true } }),
    searchParams,
  ]);
  if (!apercu || !fiche) notFound();
  const retour = messageScelle("retour", sp.retour, sp.sceau);
  const erreur = messageScelle("erreur", sp.erreur, sp.sceau);
  const nom = `${decryptPii(fiche.prenom) ?? ""} ${decryptPii(fiche.nom) ?? ""}`.trim();
  const ici = `/fr/${adminPrefix}/apporteurs/${id}/effacement`;
  const conserve = apercu.issue === "conserve";

  return (
    <AdminPageShell width="wide">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/${id}?onglet=fin`}
        className="text-sm font-semibold underline"
      >
        ← Fiche de l&apos;apporteur
      </Link>
      <AdminPageHeader
        title="Effacer cet apporteur"
        description="À faire seulement quand la personne le demande, après avoir vérifié son identité."
      />
      {retour ? (
        <p role="status" className="admin-alert admin-alert-success">
          {retour}
        </p>
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur}
        </p>
      ) : null}

      {apercu.dejaEffaceLe ? (
        <AdminCard as="section">
          <p>
            Dossier effacé le{" "}
            {apercu.dejaEffaceLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}. Il
            n&apos;y a plus rien à faire ici.
          </p>
        </AdminCard>
      ) : (
        <>
          <p>
            Personne : <strong>{nom}</strong>.{" "}
            {conserve
              ? "Un contrat ou une commission existe : la loi oblige à garder une partie du dossier."
              : "Ni contrat signé des deux côtés, ni commission : toute son identité sera effacée."}
          </p>
          {apercu.avertissements.map((a) => (
            <p key={a} role="note" className="admin-alert admin-alert-warning">
              {a}
            </p>
          ))}
          <div className="grid gap-[var(--space-admin-4)] md:grid-cols-2">
            <AdminCard as="section">
              <h2 className="mb-[var(--space-admin-3)] font-semibold">Sera effacé</h2>
              {apercu.vide.length > 0 ? <Liste lignes={apercu.vide} /> : <p>Rien de plus.</p>}
            </AdminCard>
            <AdminCard as="section">
              <h2 className="mb-[var(--space-admin-3)] font-semibold">Sera gardé</h2>
              <Liste lignes={apercu.garde} />
              {conserve ? (
                <p className="mt-[var(--space-admin-3)]">
                  Factures et pièces comptables : dix ans après la clôture de l&apos;exercice.
                </p>
              ) : null}
            </AdminCard>
          </div>
          <p>
            Ce geste ne touche ni sa candidature, ni ses rendez-vous, ni les e-mails envoyés, ni la
            lettre d&apos;information :{" "}
            <Link href={`/fr/${adminPrefix}/conformite-rgpd`} className="underline">
              ouvrir Conformité RGPD
            </Link>
            .
          </p>

          <AdminCard as="section">
            {sp.lu === "oui" ? (
              <form
                action={effacerApporteurFormAction}
                className="flex flex-col gap-[var(--space-admin-3)]"
              >
                <h2 className="font-semibold">2. Confirmer</h2>
                <input type="hidden" name="apporteurId" value={id} />
                <input type="hidden" name="version" value={apercu.version} />
                <input type="hidden" name="lu" value="oui" />
                <label className="flex flex-col gap-1">
                  <span>
                    Tapez le nom : <strong>{nom}</strong>
                  </span>
                  <input
                    name="nomTape"
                    className="admin-input"
                    autoComplete="off"
                    maxLength={200}
                    required
                  />
                </label>
                <label className="flex items-center gap-[var(--space-admin-2)]">
                  <input type="checkbox" name="compris" value="oui" required />
                  Je comprends que cela ne peut pas être annulé.
                </label>
                <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
                  <BoutonEnvoi className="admin-button-danger">Effacer</BoutonEnvoi>
                  <Link href={ici} className="underline">
                    Ne rien effacer
                  </Link>
                </div>
              </form>
            ) : (
              <form action={ici} className="flex flex-col gap-[var(--space-admin-3)]">
                <h2 className="font-semibold">1. Relire</h2>
                <label className="flex items-center gap-[var(--space-admin-2)]">
                  <input type="checkbox" name="lu" value="oui" required />
                  J&apos;ai lu ce qui sera effacé et ce qui sera gardé.
                </label>
                <div>
                  <AdminButton type="submit" variant="secondary">
                    Continuer
                  </AdminButton>
                </div>
              </form>
            )}
          </AdminCard>
        </>
      )}
    </AdminPageShell>
  );
}
