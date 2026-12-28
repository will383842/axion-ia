// Contacts admin — détail d'une candidature commerciale (tunnel sans CV).
//
// Même contenu que /contacts/messages/[id] (SubmissionDetailContent partagé,
// qui rend le bloc structuré `details.candidature`), mais l'URL vit sous
// /contacts/commercial : c'est elle que pointent la notification Telegram 🧲
// et l'email récap interne, et le retour ramène au bon listing.

import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { markInboxRead } from "@/features/admin-inbox/reads";
import { SubmissionDetailContent } from "../../../submissions/_v2/SubmissionDetailContent";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<{ invitation?: string | string[] }>;
}

export default async function ContactsCommercialDetailPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  // Résultat de l'invitation apporteur, posé par la redirection de l'action.
  const { invitation } = await searchParams;
  // Même droit que la rubrique « Apporteurs d'affaires » : la garde passe avant toute lecture.
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;

  // Boîte de réception : ouvrir la fiche vaut lecture (best-effort, ne throw pas).
  const session = await auth();
  await markInboxRead(session?.user?.id, "submission", id);

  return (
    <SubmissionDetailContent
      adminPrefix={adminPrefix}
      id={id}
      backHref={`/fr/${adminPrefix}/contacts/commercial`}
      backLabel="← Candidats apporteurs"
      invitation={typeof invitation === "string" ? invitation : undefined}
    />
  );
}
