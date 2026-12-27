/**
 * Portail : documents d'un DEVIS, en lecture seule, par lien public.
 *
 * URL : /{locale}/portail/documents/{token}
 *
 * ÉTEINTE par défaut (interrupteur `qualiopi.devis_documents.actif`) : éteinte, la page n'existe pas (404) et
 * le jeton n'est même pas lu. En « essai » : jeu d'exemple, pour les seules fiches d'essai.
 *
 * Le jeton est celui de `portail/signer/[token]`, vérifié par la MÊME fonction. Tout refus rend le même écran,
 * sans motif. ⚠️ Ce jeton permet aussi de signer : l'adresse se protège comme celle de la page de signature.
 *
 * `force-dynamic` : Next pose lui-même `Cache-Control: … no-store`, comme pour `portail/signer`. Route
 * délibérément absente de `pathnames` (`sitemap.ts` l'y pousserait).
 *
 * Server Component. FR en dur, comme le reste du portail.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { refuserSiLocaleInconnue } from "@/server/auth/garde-route-console";
import { etatDocumentsDevis } from "@/server/qualiopi/devis/interrupteur-documents";
import { lireDocumentsDevis } from "@/server/qualiopi/devis/documents-devis";
import {
  tracerPremierUsageDocument,
  verifierTokenDocument,
} from "@/server/qualiopi/documents/signature/token-document";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Documents de votre devis",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; token: string }>;
}

export default async function DocumentsDevisPage({ params }: PageProps) {
  const { locale, token } = await params;
  // Langue inconnue : page introuvable avant toute lecture du jeton.
  if (refuserSiLocaleInconnue(locale) !== null) notFound();

  // Contrat du build SSG (ADR 0026).
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) notFound();

  const etat = await etatDocumentsDevis();
  if (etat === "eteint") notFound();

  // Chargé à la demande, comme tout `_v2027/` : jamais d'import statique depuis une page.
  const { DocumentsDevis2027, LienDocumentsRefuse2027 } =
    await import("../../_v2027/DocumentsDevis");

  // Sans écriture : un visiteur refusé plus bas ne doit pas marquer le lien comme utilisé.
  const verif = await verifierTokenDocument(token, { tracerUsage: false });
  // Un devis se consulte au titre du client seulement.
  if (!verif.ok || verif.partie !== "client") return <LienDocumentsRefuse2027 />;

  const lecture = await lireDocumentsDevis(verif.documentGenereId, etat);
  if (lecture.etat === "absente") notFound();
  if (lecture.etat === "refus") return <LienDocumentsRefuse2027 />;
  await tracerPremierUsageDocument(verif.tokenId);

  // Route existante, gardée par le même jeton : l'adresse de stockage n'est signée qu'au clic.
  const pdfHref = `/${locale}/portail/signer/${token}/pdf`;
  return (
    <DocumentsDevis2027
      essai={lecture.essai}
      pieces={lecture.pieces.map(({ cle, intitule, type, date, telechargeable }) => ({
        cle,
        intitule,
        type,
        date,
        href: telechargeable ? pdfHref : null,
      }))}
    />
  );
}
