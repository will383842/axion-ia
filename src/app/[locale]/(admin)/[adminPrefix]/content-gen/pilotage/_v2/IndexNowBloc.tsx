// Onglet « IA et Bing » : prévenir les moteurs qu'une page a changé (IndexNow). Composant serveur ;
// seul le bouton est client (il affiche le résultat du clic).

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import { CHEMINS_NOTIFIES } from "@/lib/indexnow-chemins";
import { pingIndexNowAction } from "@/server/actions/content-gen/indexnow-ping";
import { IndexNowPingButton } from "./IndexNowPingButton";

export function IndexNowBloc({ cleConfiguree }: { readonly cleConfiguree: boolean }) {
  return (
    <AdminCard>
      <h2 className="text-base font-semibold">Prévenir Bing et les autres moteurs</h2>
      <p className="admin-meta-block">
        Bing et les moteurs compatibles sont prévenus en quelques secondes quand une page change, au
        lieu de plusieurs semaines en attendant leur passage. Les articles du blog sont signalés
        automatiquement à la publication ; le bouton signale à la main les {CHEMINS_NOTIFIES.length}{" "}
        pages stratégiques, utile après un gros changement.
      </p>
      <p className="admin-meta-block">
        <AdminBadge tone={cleConfiguree ? "success" : "warning"}>
          {cleConfiguree ? "Clé en place" : "Clé absente"}
        </AdminBadge>
      </p>
      <IndexNowPingButton
        action={pingIndexNowAction}
        disabled={!cleConfiguree}
        titre={
          cleConfiguree
            ? `Prévenir les moteurs que ces ${CHEMINS_NOTIFIES.length} pages ont changé`
            : "La clé de notification n'est pas configurée sur le serveur"
        }
      />
      <p className="admin-meta-small mt-[var(--space-admin-3)]">
        Pages signalées ({CHEMINS_NOTIFIES.length}) : {CHEMINS_NOTIFIES.join(" · ")}
      </p>
    </AdminCard>
  );
}
