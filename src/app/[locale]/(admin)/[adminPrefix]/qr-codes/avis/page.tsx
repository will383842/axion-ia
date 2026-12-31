// Sous-onglet « Avis du catalogue » de la barre latérale.
// Route statique et non `?category=` : le surlignage de la sidebar compare le
// chemin, jamais la query string (voir QrCodesView).
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirLesAvis } from "@/server/auth/habilitations";
import { QrCodesView } from "../QrCodesView";
import { qrCategoryByRoute } from "@/features/admin-qr-codes/categories";

export const dynamic = "force-dynamic";

const CAT = qrCategoryByRoute("avis")!;

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
}) {
  const { locale, adminPrefix } = await params;
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirLesAvis);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  return (
    <QrCodesView
      locale={locale}
      adminPrefix={adminPrefix}
      category={CAT.value}
      title={CAT.label}
      description={CAT.description}
    />
  );
}
