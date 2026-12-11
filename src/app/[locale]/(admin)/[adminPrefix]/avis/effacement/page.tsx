// Effacement des avis d'une personne (droit à l'effacement). Réservé au rôle super_admin.
// Jamais de suppression de lignes : les avis sont mis à l'écart et les données personnelles vidées.

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { AvisSousMenu } from "../_composants/AvisSousMenu";
import { FormEffacement } from "./FormEffacement";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ adminPrefix: string }> }) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  if ((session.user as { role?: string }).role !== "super_admin") notFound();

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Effacer les avis d'une personne"
        description="À utiliser quand une personne demande l'effacement de ses données."
      />
      <AvisSousMenu adminPrefix={adminPrefix} role="super_admin" />
      <AdminCard>
        <h2 className="text-lg font-semibold">Ce que fait ce geste</h2>
        <ul className="my-2 list-disc pl-5 text-sm">
          <li>Les avis de cette adresse (clients et collaborateurs) sont retirés du site.</li>
          <li>L&apos;adresse, l&apos;empreinte réseau et les demandes d&apos;avis sont vidées.</li>
          <li>Aucune ligne n&apos;est supprimée : les avis restent en base, mis à l&apos;écart.</li>
          <li>Le geste est inscrit au journal, avec la raison choisie, sans l&apos;adresse.</li>
          <li>Il ne peut pas être défait.</li>
        </ul>
        <FormEffacement />
      </AdminCard>
    </AdminPageShell>
  );
}
