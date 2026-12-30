// Fiche CRM6 — une ligne : l'apporteur est-il arrivé dans le CRM ? `null` (canal éteint ou statut
// sans envoi) ne rend rien. Jamais « à jour » : on ne sait que la date du dernier envoi accepté.
import type { SuiviReseau } from "@/server/crm-sync/suivi-reseau";

const le = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

function texte(s: SuiviReseau): string {
  switch (s.etat) {
    case "synchronise":
      return s.etape
        ? `CRM Pro : ${s.etape}, reçu le ${le(s.acquitteLe)}`
        : `CRM Pro : synchronisé le ${le(s.acquitteLe)}`;
    case "en_attente":
      return s.dernierEssaiLe
        ? `CRM Pro : envoi en attente (dernier essai le ${le(s.dernierEssaiLe)})`
        : "CRM Pro : pas encore reçu";
    case "refuse":
      return "CRM Pro : refusé";
    case "ignore":
      return "CRM Pro : envoi ignoré par le CRM";
    case "dernier_essai_echoue":
      return `CRM Pro : dernier essai échoué (dernier succès le ${le(s.dernierSuccesLe)})`;
    case "non_disponible":
      return "CRM Pro : état non disponible";
  }
}

export function BlocSyncCrm({ suivi }: { suivi: SuiviReseau | null }) {
  if (!suivi) return null;
  return (
    <p className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
      {texte(suivi)}
    </p>
  );
}
