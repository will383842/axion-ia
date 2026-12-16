import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/**
 * « Ma page » v2 est-elle allumée (`equipe.ma_page_v2`) ? Clé absente, valeur illisible, base en panne ou build
 * (`stub.invalid`) : `false`. Aucun bouton ne l'écrit : seule la commande d'INT-1 le fait.
 */
export async function maPageV2Active(): Promise<boolean> {
  return interrupteurEquipeActif("equipe.ma_page_v2");
}
