/**
 * Pont entre le plafond du jour (`plafond-jour.ts`, `reports-et-reservation.ts`) et les alertes
 * de budget (`../alertes-budget.ts`) : lit la dépense du jour, puis signale. Ne lève JAMAIS et
 * ne change jamais la décision de report : à appeler après avoir tranché.
 */
import {
  portsAlerteBudgetReels,
  signalerBudget,
  signalerSiProche,
  type PortsAlerteBudget,
} from "../alertes-budget";
import { depenseDuJourParisUsd } from "./plafond-jour";

export async function alerterBlocageJour(p: {
  readonly motif: "plafond_atteint" | "registre_illisible";
  readonly plafondUsd: number;
  readonly lireDepense?: () => Promise<number>;
  readonly ports?: PortsAlerteBudget;
}): Promise<boolean> {
  try {
    const ports = p.ports ?? portsAlerteBudgetReels;
    if (p.motif === "registre_illisible") {
      return await signalerBudget({ budget: "jour_illisible", niveau: "blocage" }, ports);
    }
    let depense: number | undefined;
    try {
      const v = await (p.lireDepense ?? (() => depenseDuJourParisUsd()))();
      depense = Number.isFinite(v) && v >= 0 ? v : undefined;
    } catch {
      depense = undefined;
    }
    return await signalerBudget(
      {
        budget: "jour",
        niveau: "blocage",
        // Registre muet entre-temps : on affiche le plafond comme montant atteint.
        depenseUsd: depense ?? p.plafondUsd,
        plafondUsd: p.plafondUsd,
      },
      ports,
    );
  } catch {
    return false;
  }
}

/** Le job passe : avertit une fois par jour à 80 % du budget du jour. */
export async function avertirSiJourProche(p: {
  readonly plafondUsd: number;
  readonly lireDepense?: () => Promise<number>;
  readonly ports?: PortsAlerteBudget;
}): Promise<boolean> {
  try {
    const depense = await (p.lireDepense ?? (() => depenseDuJourParisUsd()))();
    return await signalerSiProche("jour", depense, p.plafondUsd, p.ports);
  } catch {
    return false;
  }
}
