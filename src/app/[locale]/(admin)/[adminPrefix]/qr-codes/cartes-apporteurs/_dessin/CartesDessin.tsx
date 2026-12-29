// Nouveau dessin (lot 6-H3) des cartes de visite : une ligne par carte, mêmes gestes.

import { Avatar } from "@/components/admin/ui/console/Avatar";
import { AdminBadge } from "@/components/admin/ui";
import { basculerCarteApporteurAction } from "@/features/admin-qr-codes/actions";
import type { LigneCarteApporteur } from "@/features/admin-qr-codes/cartes-apporteurs";

export function CartesDessin({
  lignes,
  peutCouper,
}: {
  lignes: readonly LigneCarteApporteur[];
  peutCouper: boolean;
}): React.ReactElement {
  return (
    <ul
      aria-label="Cartes de visite des apporteurs"
      className="carte divide-y divide-[color:var(--cd-trait)]"
    >
      {lignes.map((r) => (
        <li key={r.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span aria-hidden="true">
            <Avatar nom={r.apporteur} />
          </span>
          <span className="flex-1 basis-[200px] [overflow-wrap:anywhere]">
            <span className="block text-[16px] font-semibold">{r.apporteur}</span>
            <span className="block text-[15px] text-[color:var(--cd-doux)]">
              {r.url.replace(/^https?:\/\//, "")}
            </span>
          </span>
          <AdminBadge tone={r.desactive ? "warning" : "outline"}>
            {r.desactive ? "Désactivé (accueil)" : r.etat === "en-ligne" ? "En ligne" : "Accueil"}
          </AdminBadge>
          {peutCouper ? (
            <form action={basculerCarteApporteurAction} className="ml-auto">
              <input type="hidden" name="code" value={r.code} />
              <button type="submit" className="admin-button-ghost">
                {r.desactive ? "Réactiver" : "Désactiver"}
              </button>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
