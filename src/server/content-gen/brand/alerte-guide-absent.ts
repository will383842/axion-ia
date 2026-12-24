/**
 * AUD-L9b — reporter la génération quand le Guide de conviction n'est pas chargé.
 *
 * Module PUR (aucune E/S). Interrupteur `CONTENU_ARRET_SANS_GUIDE_V1`, ÉTEINT par défaut : sans la
 * chaîne exacte « true », le worker ne change rien. Le report et l'envoi sont faits par le worker.
 */
import { guideConvictionActif } from "./guide-conviction";

type EnvArretSansGuide = Record<string, string | undefined>;

/** Interrupteur : la valeur doit être exactement « true ». */
export function arretSansGuideActif(env: EnvArretSansGuide = process.env): boolean {
  return env["CONTENU_ARRET_SANS_GUIDE_V1"] === "true";
}

/** Reporter : interrupteur allumé ET guide non chargé. */
export function doitReporterSansGuide(env: EnvArretSansGuide = process.env): boolean {
  return arretSansGuideActif(env) && !guideConvictionActif(env);
}

/** Texte de l'alerte : aucun secret, aucune adresse. */
export function texteAlerteGuideAbsent(): string {
  return (
    "*Articles en attente : guide de conviction absent*\n" +
    "Le guide de conviction n'est pas chargé : la génération est reportée à demain matin, sans dépense.\n" +
    "→ Sur le worker : CONTENU_GUIDE_CONVICTION_V1=true, ou couper CONTENU_ARRET_SANS_GUIDE_V1."
  );
}
