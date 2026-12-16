// OUTILLAGE DU BAC À SABLE « Pages collaborateurs » (essais Z1). Jamais en CI, jamais contre la production.
// GARDE STRICTE : ce module REFUSE de se charger sans PAGES_COLLABORATEURS_BAC_A_SABLE=1 ET sans une
// DATABASE_URL locale (127.0.0.1 ou localhost). Il n'envoie aucun e-mail : les identifiants SMTP sont
// refusés s'ils sont posés, et le worker d'e-mails n'est jamais lancé (seul le worker de textes l'est).
// Données fictives uniquement (@exemple.invalid).

export function verifierBacASable(env: NodeJS.ProcessEnv = process.env): void {
  if (env["PAGES_COLLABORATEURS_BAC_A_SABLE"] !== "1") {
    throw new Error("Bac à sable refusé : PAGES_COLLABORATEURS_BAC_A_SABLE=1 est requis.");
  }
  const url = env["DATABASE_URL"] ?? "";
  let hote = "";
  try {
    hote = new URL(url).hostname;
  } catch {
    /* URL illisible : refusée plus bas */
  }
  if (hote !== "127.0.0.1" && hote !== "localhost") {
    throw new Error("Bac à sable refusé : DATABASE_URL doit viser 127.0.0.1 ou localhost.");
  }
  if (env["SMTP_HOST"] || env["SMTP_USER"] || env["SMTP_PASS"]) {
    throw new Error(
      "Bac à sable refusé : aucun identifiant SMTP ne doit être posé (aucun e-mail).",
    );
  }
}

verifierBacASable();

export const ADRESSE_FICTIVE = (prenom: string): string =>
  `${prenom.toLowerCase()}.essai@exemple.invalid`;
export const BASE_APP = process.env["E2E_BASE_URL"] ?? "http://localhost:3000";
