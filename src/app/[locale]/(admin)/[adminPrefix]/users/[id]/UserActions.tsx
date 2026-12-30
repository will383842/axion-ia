"use client";
// use-client: useActionState pour 3 actions (update + reset 2FA + reset pwd).

import { useActionState, useState } from "react";
import {
  updateAdminUserAction,
  reset2FACrossUserAction,
  resetPasswordCrossUserAction,
  type UpdateUserState,
  type Reset2FAState,
  type ResetPasswordState,
} from "@/features/admin-users/actions";
import { ROLES_ADMIN, LIBELLES_ROLE } from "@/features/admin-users/roles";

const initU: UpdateUserState = { ok: false, error: "" };
const init2FA: Reset2FAState = { ok: false, error: "" };
const initPwd: ResetPasswordState = { ok: false, error: "" };

interface Props {
  userId: string;
  userName: string;
  currentRole: string;
  currentStatus: string;
  twoFactorEnabled: boolean;
  isSuperAdmin: boolean;
  cibleSuperAdmin: boolean;
  dernierSuperAdmin: boolean;
}

/** Identité de la personne connectée, exigée avant une action sensible. */
function ConfirmationIdentite({ prefixe, disabled }: { prefixe: string; disabled: boolean }) {
  return (
    <>
      <div className="admin-field">
        <label htmlFor={`${prefixe}-password`} className="admin-label">
          Votre mot de passe actuel
        </label>
        <input
          id={`${prefixe}-password`}
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="admin-input"
          disabled={disabled}
        />
      </div>
      <div className="admin-field">
        <label htmlFor={`${prefixe}-code`} className="admin-label">
          Votre code à 6 chiffres ou code de secours (si votre double authentification est active)
        </label>
        <input
          id={`${prefixe}-code`}
          name="code"
          type="text"
          autoComplete="one-time-code"
          className="admin-input"
          disabled={disabled}
        />
      </div>
    </>
  );
}

export function UserActions({
  userId,
  userName,
  currentRole,
  currentStatus,
  twoFactorEnabled,
  isSuperAdmin,
  cibleSuperAdmin,
  dernierSuperAdmin,
}: Props) {
  const [uState, uAction, uPending] = useActionState(updateAdminUserAction, initU);
  const [resetState, resetAction, resetPending] = useActionState(reset2FACrossUserAction, init2FA);
  const [pwdState, pwdAction, pwdPending] = useActionState(resetPasswordCrossUserAction, initPwd);
  const [confirm2FA, setConfirm2FA] = useState(false);
  const [confirmPwd, setConfirmPwd] = useState(false);
  const [roleChoisi, setRoleChoisi] = useState(currentRole);

  // Seul un super-admin modifie un super-admin ; le dernier super-admin actif
  // ne peut être ni suspendu ni rétrogradé (le serveur applique les mêmes règles).
  const toutBloque = cibleSuperAdmin && !isSuperAdmin;
  const rolePuisStatutBloques = toutBloque || dernierSuperAdmin;
  const explication = toutBloque
    ? "Seul un super-admin peut modifier le compte d'un super-admin."
    : dernierSuperAdmin
      ? "C'est le dernier super-admin actif : son rôle et son statut ne peuvent pas changer. Nommez d'abord un autre super-admin."
      : null;

  return (
    <div className="admin-actions-stack">
      {/* Update name + role + status */}
      {/* React remet le formulaire à zéro après l'envoi : le choix suit. */}
      <form action={uAction} className="admin-form" onReset={() => setRoleChoisi(currentRole)}>
        <input type="hidden" name="id" value={userId} />
        <div className="admin-form-row">
          <div className="admin-field">
            <label htmlFor="name" className="admin-label">
              Nom
            </label>
            <input
              id="name"
              name="name"
              type="text"
              defaultValue={userName}
              className="admin-input"
              disabled={uPending || toutBloque}
            />
          </div>
          {isSuperAdmin && (
            <div className="admin-field">
              <label htmlFor="role" className="admin-label">
                Rôle (modifiable par un Super Admin uniquement)
              </label>
              <select
                id="role"
                name="role"
                defaultValue={currentRole}
                onChange={(e) => setRoleChoisi(e.target.value)}
                className="admin-input"
                disabled={uPending || rolePuisStatutBloques}
              >
                {/* 🔴 `D6-2-M1` — cf. `CreateUserForm`. Deux surfaces distinctes :
                    pouvoir créer un compte « secrétaire » sans pouvoir promouvoir
                    un compte existant laisserait la moitié du geste impossible. */}
                {ROLES_ADMIN.map((role) => (
                  <option key={role} value={role}>
                    {LIBELLES_ROLE[role]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="admin-field">
            <label htmlFor="status" className="admin-label">
              Statut
            </label>
            <select
              id="status"
              name="status"
              defaultValue={currentStatus}
              className="admin-input"
              disabled={uPending || rolePuisStatutBloques}
            >
              <option value="active">Actif</option>
              <option value="suspended">Suspendu</option>
            </select>
          </div>
        </div>
        {roleChoisi !== currentRole && <ConfirmationIdentite prefixe="role" disabled={uPending} />}
        {explication && <p className="admin-meta">{explication}</p>}
        {uState.ok ? (
          <p role="status" className="admin-alert admin-alert-success">
            Mise à jour enregistrée.
          </p>
        ) : uState.error ? (
          <p role="alert" className="admin-alert admin-alert-error">
            {uState.error}
          </p>
        ) : null}
        <button type="submit" disabled={uPending || toutBloque} className="admin-button">
          {uPending ? "Enregistrement…" : "Mettre à jour"}
        </button>
      </form>

      {/* Reset 2FA cross-user (super_admin only) */}
      {isSuperAdmin && twoFactorEnabled && (
        <div className="admin-card admin-card-inline">
          <h3 className="admin-h2">Réinitialiser la double authentification</h3>
          <p className="admin-meta">
            Cette personne devra reconfigurer sa double authentification à sa prochaine connexion.
            L&apos;opération est enregistrée dans le journal.
          </p>
          {!confirm2FA ? (
            <button
              type="button"
              className="admin-button-ghost"
              onClick={() => setConfirm2FA(true)}
            >
              Réinitialiser…
            </button>
          ) : (
            <form action={resetAction} className="admin-form">
              <input type="hidden" name="id" value={userId} />
              <ConfirmationIdentite prefixe="reset-2fa" disabled={resetPending} />
              <div className="admin-filters-actions">
                <button
                  type="submit"
                  className="admin-button admin-button-refuse"
                  disabled={resetPending}
                >
                  {resetPending ? "Réinitialisation…" : "Confirmer la réinitialisation"}
                </button>
                <button
                  type="button"
                  className="admin-button-ghost"
                  onClick={() => setConfirm2FA(false)}
                  disabled={resetPending}
                >
                  Annuler
                </button>
              </div>
            </form>
          )}
          {resetState.ok && (
            <p role="status" className="admin-alert admin-alert-success">
              Double authentification réinitialisée. Cette personne devra la reconfigurer à sa
              prochaine connexion.
            </p>
          )}
          {!resetState.ok && resetState.error && (
            <p role="alert" className="admin-alert admin-alert-error">
              {resetState.error}
            </p>
          )}
        </div>
      )}

      {/* Reset password cross-user (super_admin only) */}
      {isSuperAdmin && (
        <div className="admin-card admin-card-inline">
          <h3 className="admin-h2">Réinitialiser le mot de passe</h3>
          <p className="admin-meta">
            Définit un nouveau mot de passe, que vous communiquerez de manière sécurisée.
            L&apos;opération est enregistrée dans le journal.
          </p>
          {!confirmPwd ? (
            <button
              type="button"
              className="admin-button-ghost"
              onClick={() => setConfirmPwd(true)}
            >
              Réinitialiser…
            </button>
          ) : (
            <form action={pwdAction} className="admin-form">
              <input type="hidden" name="id" value={userId} />
              <div className="admin-field">
                <label htmlFor="newPassword" className="admin-label">
                  Nouveau mot de passe (12 caractères minimum)
                </label>
                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  required
                  minLength={12}
                  className="admin-input"
                  disabled={pwdPending}
                  autoComplete="new-password"
                />
              </div>
              <ConfirmationIdentite prefixe="reset-mdp" disabled={pwdPending} />
              <div className="admin-filters-actions">
                <button
                  type="submit"
                  className="admin-button admin-button-refuse"
                  disabled={pwdPending}
                >
                  {pwdPending ? "Réinitialisation…" : "Confirmer la réinitialisation"}
                </button>
                <button
                  type="button"
                  className="admin-button-ghost"
                  onClick={() => setConfirmPwd(false)}
                  disabled={pwdPending}
                >
                  Annuler
                </button>
              </div>
            </form>
          )}
          {pwdState.ok && (
            <p role="status" className="admin-alert admin-alert-success">
              Mot de passe réinitialisé. Communiquez-le de manière sécurisée.
            </p>
          )}
          {!pwdState.ok && pwdState.error && (
            <p role="alert" className="admin-alert admin-alert-error">
              {pwdState.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
