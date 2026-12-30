/**
 * Refus pour le plafond MENSUEL d'un fournisseur : le seul `cost_cap_reached` qui guérit seul (1er du
 * mois). Le code ne suffit pas à le reconnaître : il sert aussi au plafond par contenu, à la
 * configuration absente et au plafond à 0, qui ne doivent pas être reportés sans fin.
 */
import { ProviderError } from "./IProvider";
import type { ProviderKey } from "../../../../prisma/generated/client";

export class PlafondMensuelError extends ProviderError {
  constructor(message: string, provider: ProviderKey) {
    super(message, "cost_cap_reached", provider, false);
  }
}

/** Le fournisseur désactivé l'a-t-il été par le plafond mensuel (et non à la main) ? */
export function coupeParPlafond(extraConfig: unknown): boolean {
  return Boolean(
    (extraConfig as { disabled_by_cost_cap?: unknown } | null | undefined)?.disabled_by_cost_cap,
  );
}
