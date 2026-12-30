/**
 * Interrupteur du contrat 2.13 (avenant n° 4), ÉTEINT par défaut : valeur exacte « true » ET interrupteur 2.11 actif
 * (la 2.13 contient les règles de la 2.11 : mêmes gardes) ET versement mensuel allumé : la 2.13 promet un versement
 * le 10 du mois, que le site ne calcule ni n'affiche sans lui. Il ne dépend PAS de l'interrupteur 2.12, qui reste
 * éteint.
 *
 * Ce garde ne voit que les réglages de CE conteneur : le versement mensuel se pose aussi sur le worker.
 */
import { contrat2_11Actif } from "./interrupteur-contrat-2-11";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";

export function contrat2_13Actif(env: Record<string, string | undefined> = process.env): boolean {
  return (
    env.APPORTEURS_CONTRAT_2_13 === "true" && contrat2_11Actif(env) && versementMensuelActif(env)
  );
}
