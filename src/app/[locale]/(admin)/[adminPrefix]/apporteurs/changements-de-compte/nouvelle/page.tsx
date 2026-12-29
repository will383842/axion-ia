// Lot 9 : ouvrir une demande de changement de compte AU NOM d'un apporteur retiré ou résilié avec de
// l'argent dû. Une personne saisit l'IBAN ; il n'est jamais rendu. Mêmes barrières que la demande de l'espace.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { messageScelle, requeteScellee } from "@/features/apporteurs-reseau/message-scelle";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import Link from "next/link";

import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ouvrirDemandeConsoleAction } from "@/features/apporteurs-reseau/actions-changement-iban";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "Demande de changement de compte | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NouvelleDemandePage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // R5 : le même droit que l'envoi, pour ne pas faire déposer un RIB qui sera refusé.
  if (!peutEngager(acces.role, "facturer"))
    return (
      <AccesRefuse
        motif="Ouvrir une demande de changement de compte est réservé aux administrateurs."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  const sp = await searchParams;
  const erreur = messageScelle("erreur", sp.erreur, sp.sceau);
  const apporteurId = sp.apporteur && UUID.test(sp.apporteur) ? sp.apporteur.toLowerCase() : "";
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte`;

  async function ouvrir(fd: FormData) {
    "use server";
    const r = await ouvrirDemandeConsoleAction(fd);
    if (r.ok) redirect(base);
    redirect(`${base}/nouvelle?apporteur=${apporteurId}&${requeteScellee("erreur", r.message)}`);
  }

  return (
    <AdminPageShell width="wide">
      <Link href={base} className="text-sm font-semibold underline">
        ← Comptes bancaires
      </Link>
      <AdminPageHeader
        title="Ouvrir une demande de changement de compte"
        description="Pour un apporteur retiré du réseau ou résilié à qui il reste de l'argent dû. L'apporteur reçoit l'e-mail de confirmation à l'adresse de sa fiche ; le super administrateur décide ensuite."
      />
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur.slice(0, 200)}
        </p>
      ) : null}
      <AdminCard as="section">
        {apporteurId ? (
          <form action={ouvrir} className="flex flex-col gap-[var(--space-admin-3)]">
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <label>
              Nouvel IBAN (saisi par vous)
              <input
                name="iban"
                autoComplete="off"
                maxLength={60}
                required
                className="admin-input"
              />
            </label>
            <label>
              RIB du nouveau compte (PDF, PNG ou JPG, 10 Mo au plus)
              <input
                name="rib"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                required
              />
            </label>
            <div>
              <BoutonEnvoi className="admin-button">Ouvrir la demande</BoutonEnvoi>
            </div>
          </form>
        ) : (
          <p>Ouvrez cette page depuis la fiche de l&apos;apporteur.</p>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
