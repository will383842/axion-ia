// Fiche apporteur : onglet « Supports » (sorti tel quel de `page.tsx`).
import { AdminCard } from "@/components/admin/ui";
import { LienVoirEspace } from "@/components/admin/apporteurs/espace/LienVoirEspace";
import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";
import { ReserveAdmin } from "./communs";

// ───────────────────────── Onglet « Supports » (IMP-19) ─────────────────────────
// Aucun nouveau comportement : les supports de l'apporteur se voient dans son espace, par le lien
// « Voir son espace » existant (même garde `peutEmprunterEspace`, rien ne se modifie d'ici).
export function OngletSupports({
  role,
  adminPrefix,
  apporteurId,
}: {
  role: string | undefined;
  adminPrefix: string;
  apporteurId: string;
}) {
  if (!peutVoirEspaceApporteur(role)) return <ReserveAdmin quoi="Supports" />;
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Supports</h2>
      <p className="mb-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
        Carte de visite, fiches, bannières et photos de profil se voient dans son espace, tels que
        la personne les voit.
      </p>
      <LienVoirEspace role={role} adminPrefix={adminPrefix} apporteurId={apporteurId} />
    </AdminCard>
  );
}
