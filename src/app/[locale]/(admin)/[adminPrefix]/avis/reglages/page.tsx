// Réglages des avis : bouton général marche/arrêt + lien d'avis Google.
// Réservé au rôle super_admin.

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { lireAffichageAvis, lireLienAvisGoogle } from "@/server/reviews/interrupteur";
import { statsAvisPublies } from "@/server/reviews/presence";
import { BLOC_MIN_COUNT } from "@/lib/reviews/config";
import { BoutonGeneralForm, LienGoogleForm } from "./ReglagesAvisForms";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function ReglagesAvisPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  if ((session.user as { role?: string }).role !== "super_admin") notFound();

  const [actif, lien, stats] = await Promise.all([
    lireAffichageAvis(),
    lireLienAvisGoogle(),
    statsAvisPublies(),
  ]);

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Réglages des avis"
        description="Le bouton général décide si les avis clients se voient sur le site."
      />
      <p className="mb-4 text-sm">
        <Link href={`/fr/${adminPrefix}/avis`}>← Retour à la liste des avis</Link>
      </p>

      <AdminCard>
        <h2 className="text-lg font-semibold">
          Affichage des avis : {actif ? "allumé" : "éteint"}
        </h2>
        <p className="my-2 text-sm">
          Éteint, aucun avis n&apos;apparaît nulle part (pages, flux, plan du site, pied de page,
          e-mails). Allumé, les avis ne se voient qu&apos;à partir de {BLOC_MIN_COUNT} avis publiés.
          Le formulaire pour déposer un avis reste ouvert dans tous les cas.
          {actif ? ` Avis publiés en ce moment : ${stats.count}.` : ""}
        </p>
        <BoutonGeneralForm actif={actif} />
      </AdminCard>

      <AdminCard>
        <h2 className="text-lg font-semibold">Lien vers votre fiche Google</h2>
        <p className="my-2 text-sm">
          Après avoir déposé un avis, la personne peut aussi le publier sur Google. Sans lien, ce
          bouton n&apos;existe pas.
        </p>
        <LienGoogleForm url={lien} />
      </AdminCard>
    </AdminPageShell>
  );
}
