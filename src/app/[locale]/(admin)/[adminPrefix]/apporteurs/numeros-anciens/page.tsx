/**
 * Console : numéros d'entreprises vérifiées depuis plus de cinq ans. L'écran PROPOSE le retrait, rien ne part tout
 * seul. Éteint sans `APPORTEUR_EFFACEMENT_CONSOLE_ENABLED`. Le retrait est réservé au super administrateur.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { retirerNumerosAnciensFormAction } from "@/features/apporteurs-reseau/actions-effacement";
import { effacementConsoleActif } from "@/features/apporteurs-reseau/interrupteur-effacement-console";
import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import { limiteDesNumeros, lireNumerosAnciens } from "@/features/apporteurs-reseau/numeros-anciens";
import { gardePage } from "@/server/auth/garde-page";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Numéros vérifiés anciens | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const jour = (d: Date) =>
  d.toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

export default async function NumerosAnciensPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (!effacementConsoleActif()) notFound();
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const limite = limiteDesNumeros(new Date());
  const [anciens, sp] = await Promise.all([lireNumerosAnciens(limite), searchParams]);
  const retour = messageScelle("retour", sp.retour, sp.sceau);
  const erreur = messageScelle("erreur", sp.erreur, sp.sceau);

  return (
    <AdminPageShell width="wide">
      <Link href={`/fr/${adminPrefix}/apporteurs`} className="text-sm font-semibold underline">
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title="Numéros vérifiés depuis plus de cinq ans"
        description="Notre notice annonce cinq ans. Rien n'est retiré tout seul : c'est vous qui décidez."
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
      <AdminCard as="section">
        {anciens.nombre === 0 ? (
          <p>Aucun numéro de plus de cinq ans. Rien à faire.</p>
        ) : (
          <div className="flex flex-col gap-[var(--space-admin-3)]">
            <p>
              Vérifications concernées : <strong>{anciens.nombre}</strong>, faites avant le{" "}
              {jour(limite)}. Apporteurs concernés : {anciens.apporteurs}.
              {anciens.plusAncien ? ` La plus ancienne : ${jour(anciens.plusAncien)}.` : null}
            </p>
            <p>
              Le SIREN et le SIRET seront vidés. La réponse donnée et les dates restent. Gardez-les
              si une contestation est en cours.
            </p>
            {peutEngager(acces.role, "effacer_apporteur") ? (
              <form
                action={retirerNumerosAnciensFormAction}
                className="flex flex-col gap-[var(--space-admin-3)]"
              >
                <input type="hidden" name="limite" value={limite.toISOString()} />
                <label className="flex min-h-11 items-center gap-[var(--space-admin-2)]">
                  <input type="checkbox" name="lu" value="oui" required />
                  Aucune contestation en cours ne porte sur ces vérifications.
                </label>
                <label className="flex min-h-11 items-center gap-[var(--space-admin-2)]">
                  <input type="checkbox" name="compris" value="oui" required />
                  Je comprends que cela ne peut pas être annulé.
                </label>
                <div>
                  <BoutonEnvoi className="admin-button-danger">Retirer ces numéros</BoutonEnvoi>
                </div>
              </form>
            ) : (
              <p>{MOTIF_REFUS.effacer_apporteur}</p>
            )}
          </div>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
