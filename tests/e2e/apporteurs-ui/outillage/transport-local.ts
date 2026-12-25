// Garde du worker de recette : SMTP explicitement local (Mailpit), sans identifiant, base de test locale.
import { verifierAucunMessageReel } from "./bac-a-sable";

export function verifierTransport(): void {
  if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1")
    throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
  if (!process.env["SMTP_HOST"] || !process.env["SMTP_PORT"])
    throw new Error("SMTP_HOST et SMTP_PORT doivent être posés (Mailpit local)");
  verifierAucunMessageReel(process.env);
}
