import {
  MSG_CODE_REFUSE,
  MSG_MOT_DE_PASSE_ACTUEL_INCORRECT,
} from "@/features/admin-auth/messages-identite";

interface Props {
  prefixe: string;
  disabled: boolean;
  /** Message d'erreur affiché par le formulaire, sous l'identifiant `erreurId`. */
  erreur: string;
  erreurId: string;
}

/** Identité de la personne connectée, exigée avant une action sensible. */
export function ConfirmationIdentite({ prefixe, disabled, erreur, erreurId }: Props) {
  const relier = (fautif: boolean) =>
    fautif ? ({ "aria-invalid": true, "aria-describedby": erreurId } as const) : {};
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
          {...relier(erreur === MSG_MOT_DE_PASSE_ACTUEL_INCORRECT)}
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
          {...relier(erreur === MSG_CODE_REFUSE)}
        />
      </div>
    </>
  );
}
