// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Kill switch V2 — AdminPageShell + AdminPageHeader + AdminCard.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import { activateKillSwitch, deactivateKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { formatDateFr } from "@/lib/format-date-fr";
import { RefusAvantQuestion, TexteObligatoire } from "./RaisonObligatoire";

interface KillSwitchState {
  active: boolean;
  activatedAt: string | null;
  reason: string | null;
}

interface Props {
  state: KillSwitchState;
}

export function KillSwitchV2({ state }: Props): React.ReactElement {
  async function activate(formData: FormData) {
    "use server";
    const reason = String(formData.get("reason") ?? "").trim();
    if (reason.length < 3) {
      return { ok: false as const, message: "La raison doit faire au moins 3 caractères." };
    }
    return activateKillSwitch(reason);
  }

  async function deactivate() {
    "use server";
    return deactivateKillSwitch();
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Arrêt d'urgence"
        description="Arrêt immédiat de toutes les générations de contenu. Tant que l'interrupteur est actif, aucune génération de contenu n'est lancée."
      />

      <AdminCard
        {...(state.active
          ? { className: "border-l-4 border-l-[color:var(--color-admin-destructive)]" }
          : {})}
      >
        <h2 className="admin-h2">
          {state.active ? "Arrêt d'urgence ACTIF" : "Arrêt d'urgence inactif"}
        </h2>
        {state.active ? (
          <>
            <p className="admin-meta-block">
              <strong>Activé le :</strong> {formatDateFr(state.activatedAt)}
            </p>
            <p className="admin-meta-block">
              <strong>Raison :</strong> {state.reason ?? "—"}
            </p>
            <FormulaireAction action={deactivate}>
              <ConfirmSubmitButton
                className="admin-button"
                confirmMessage="Relancer la génération de contenu ? Les tâches en attente reprendront."
              >
                Relancer les générations
              </ConfirmSubmitButton>
            </FormulaireAction>
          </>
        ) : (
          <FormulaireAction action={activate}>
            <div className="admin-field">
              <label htmlFor="reason" className="admin-label">
                Raison (min 3 caractères, max 280)
              </label>
              <TexteObligatoire
                id="reason"
                name="reason"
                className="admin-input"
                rows={3}
                minLength={3}
                maxLength={280}
                placeholder="Ex. incident chez un fournisseur — pause d'urgence"
              />
            </div>
            <RefusAvantQuestion>
              <ConfirmSubmitButton
                className="admin-button-danger"
                confirmMessage="Arrêter toute la génération de contenu ? Plus aucune tâche ne démarrera tant que l'interrupteur est actif."
              >
                Arrêter les générations
              </ConfirmSubmitButton>
            </RefusAvantQuestion>
          </FormulaireAction>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
