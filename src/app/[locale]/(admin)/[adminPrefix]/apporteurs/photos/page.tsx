// Photos récentes des apporteurs (DS-25, écran C-08) : les dernières photos, les retirées, les refusées, l'historique.
// Droit de voir une photo d'apporteur (`peutVoirPhotoApporteur`) exigé : sans lui, écran de refus (et la route des
// images reste fermée de son côté). « Retirer cette photo » : action `retirer_photo_apporteur`, revérifiée dans l'action.

import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ListePhotos } from "@/components/admin/apporteurs/v10/photos/ListePhotos";
import { lireFiltre, listerPhotos } from "@/components/admin/apporteurs/v10/photos/lecture";
import {
  RESULTATS_RETRAIT,
  type CodeRetrait,
} from "@/components/admin/apporteurs/v10/photos/motifs";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager, peutVoirPhotoApporteur } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export default async function PhotosApporteursPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // La plus stricte des gardes : celle de l'image des photos (administrateurs) s'ajoute au droit de voir une photo.
  const administrateur = acces.role === "super_admin" || acces.role === "admin";
  if (!administrateur || !peutVoirPhotoApporteur(acces.role)) {
    return (
      <AccesRefuse
        motif="Les photos des apporteurs sont des données personnelles : seuls les administrateurs les voient."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  }
  const q = (await searchParams) ?? {};
  const filtre = lireFiltre(q.etat);
  const retrait = typeof q.retrait === "string" ? q.retrait : "";
  const message = retrait in RESULTATS_RETRAIT ? RESULTATS_RETRAIT[retrait as CodeRetrait] : null;
  const lignes = await listerPhotos(filtre);
  const base = `/fr/${adminPrefix}/apporteurs/photos`;
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Photos récentes"
        description="Les photos des apporteurs. L'examen est automatique ; ici, on peut retirer une photo après coup."
      />
      {message ? (
        <p role="status" className="admin-alert mb-4">
          {message}
        </p>
      ) : null}
      <AdminCard as="section">
        <ListePhotos
          lignes={lignes}
          filtre={filtre}
          base={base}
          peutRetirer={peutEngager(acces.role, "retirer_photo_apporteur")}
        />
      </AdminCard>
    </AdminPageShell>
  );
}
