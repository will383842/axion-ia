// Nouveau dessin (lot 6-H3) des cartes de visite : une carte par QR, mêmes gestes.

import { Avatar } from "@/components/admin/ui/console/Avatar";
import { AdminBadge } from "@/components/admin/ui";
import { basculerCarteApporteurAction } from "@/features/admin-qr-codes/actions";
import type { LigneCarteApporteur } from "@/features/admin-qr-codes/cartes-apporteurs";

export function CartesDessin({
  lignes,
  images = {},
  peutCouper,
}: {
  lignes: readonly LigneCarteApporteur[];
  /** Le QR de chaque code, en `data:`. */
  images?: Readonly<Record<string, string>>;
  peutCouper: boolean;
}): React.ReactElement {
  return (
    <ul
      aria-label="Cartes de visite des apporteurs"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {lignes.map((r) => (
        <li
          key={r.code}
          className={`carte flex items-start gap-4 p-4 ${r.desactive ? "border-2! border-dashed! border-[color:var(--cd-controle)]!" : ""}`}
        >
          {images[r.code] ? (
            // eslint-disable-next-line @next/next/no-img-element -- image `data:`, pas d'optimiseur
            <img
              src={images[r.code]}
              alt=""
              width={96}
              height={96}
              className={`h-24 w-24 shrink-0 ${r.desactive ? "opacity-50" : ""}`}
            />
          ) : (
            <span aria-hidden="true">
              <Avatar nom={r.apporteur} />
            </span>
          )}
          <div className="flex flex-1 flex-col items-start gap-2">
            <span className="[overflow-wrap:anywhere]">
              <span className="block text-[16px] font-semibold">{r.apporteur}</span>
              <span className="block text-[15px] text-[color:var(--cd-doux)]">
                {r.url.replace(/^https?:\/\//, "")}
              </span>
            </span>
            <AdminBadge plein tone={!r.desactive && r.etat === "en-ligne" ? "success" : "neutral"}>
              {r.desactive ? "Désactivé (accueil)" : r.etat === "en-ligne" ? "En ligne" : "Accueil"}
            </AdminBadge>
            {peutCouper ? (
              <form action={basculerCarteApporteurAction}>
                <input type="hidden" name="code" value={r.code} />
                <button type="submit" className="admin-button-ghost">
                  {r.desactive ? "Réactiver" : "Désactiver"}
                </button>
              </form>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
