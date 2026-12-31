// Réglages des avis : bouton général marche/arrêt + lien d'avis Google.
// Réservé au rôle super_admin.

import Link from "next/link";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { lireAffichageAvis, lireLienAvisGoogle } from "@/server/reviews/interrupteur";
import { lireNotificationRefus } from "@/server/reviews/notification-refus";
import { lireReglagePublication } from "@/server/reviews/publication";
import { statsAvisPublies } from "@/server/reviews/presence";
import { BLOC_MIN_COUNT } from "@/lib/reviews/config";
import { AvisSousMenu } from "../_composants/AvisSousMenu";
import {
  BoutonGeneralForm,
  LienGoogleForm,
  NotificationPublicationForm,
  NotificationRefusForm,
} from "./ReglagesAvisForms";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function ReglagesAvisPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, estSuperAdmin);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  const [actif, lien, stats, refusNotifie, publication] = await Promise.all([
    lireAffichageAvis(),
    lireLienAvisGoogle(),
    statsAvisPublies(),
    lireNotificationRefus(),
    lireReglagePublication(),
  ]);

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Réglages des avis"
        description="Le bouton général décide si les avis clients se voient sur le site."
      />
      <AvisSousMenu adminPrefix={adminPrefix} role="super_admin" />
      <AdminCard>
        <h2 className="text-lg font-semibold">Envois automatiques</h2>
        <p className="my-2 text-sm">
          Les demandes d&apos;avis partent seules, mais seulement si vous les allumez ici. Elles
          sont éteintes tant que vous ne l&apos;avez pas fait.
        </p>
        <ul className="list-disc pl-5 text-sm">
          <li>
            <Link href={`/fr/${adminPrefix}/avis/demandes/clients`}>Demandes aux clients</Link>
          </li>
          <li>
            <Link href={`/fr/${adminPrefix}/avis/demandes/collaborateurs`}>
              Demandes aux collaborateurs
            </Link>
          </li>
        </ul>
      </AdminCard>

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
        <h2 className="text-lg font-semibold">
          E-mail à l&apos;auteur d&apos;un avis refusé : {refusNotifie ? "allumé" : "éteint"}
        </h2>
        <p className="my-2 text-sm">
          Allumé, la personne dont l&apos;avis est refusé reçoit un e-mail avec le motif que vous
          avez choisi. Éteint, elle n&apos;est pas prévenue : l&apos;avis disparaît sans
          explication. L&apos;allumage ne vaut que pour les prochains refus : les personnes déjà
          refusées ne sont pas prévenues après coup.
        </p>
        <NotificationRefusForm actif={refusNotifie} />
      </AdminCard>

      <AdminCard>
        <h2 className="text-lg font-semibold">
          E-mail « Votre avis est publié » : {publication.actif ? "allumé" : "éteint"}
        </h2>
        <p className="my-2 text-sm">
          Allumé, l&apos;auteur reçoit un e-mail de remerciement quand son avis est publié pour la
          première fois. Seuls les avis publiés à partir de l&apos;allumage sont concernés : jamais
          ceux déjà publiés. Éteint par défaut.
        </p>
        <NotificationPublicationForm actif={publication.actif} />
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
