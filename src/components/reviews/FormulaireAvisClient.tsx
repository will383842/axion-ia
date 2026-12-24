"use client";
// use-client: les champs reprennent la saisie rendue par l'action (`CadreFormulaireAvis`).
// Formulaire de la page `/avis/donner/<id>/<jeton>` : pas de captcha, e-mail non redemandé.

import { CadreFormulaireAvis, type EnvoiAvis } from "./CadreFormulaireAvis";
import { ChampsAvisClient, type ValeursInitiales } from "./ChampsAvisClient";

export function FormulaireAvisClient({
  valeurs,
  replie,
  ...envoi
}: EnvoiAvis & { valeurs: ValeursInitiales; replie: boolean }) {
  return (
    <CadreFormulaireAvis {...envoi}>
      {(saisie) => (
        <ChampsAvisClient avecEmail={false} replie={replie} valeurs={valeurs} saisie={saisie} />
      )}
    </CadreFormulaireAvis>
  );
}
