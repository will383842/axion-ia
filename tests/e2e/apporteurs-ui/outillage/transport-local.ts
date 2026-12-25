// Garde du worker de recette : SMTP explicitement local (Mailpit), sans identifiant, base de test locale.
import { verifierAucunMessageReel } from "./bac-a-sable";

const HOTES_REDIS_LOCAUX = ["localhost", "127.0.0.1", "::1", "[::1]"];

/** `REDIS_URL` posé : seulement un hôte local. Aucune connexion ; le message ne reprend pas l'adresse. */
export function verifierRedisLocal(url: string | undefined = process.env["REDIS_URL"]): void {
  if (!url) return;
  let hote = "";
  try {
    hote = new URL(url).hostname;
  } catch {
    /* illisible : refusée */
  }
  if (!HOTES_REDIS_LOCAUX.includes(hote))
    throw new Error("Bac à sable refusé : REDIS_URL doit viser un hôte local.");
}

export function verifierTransport(): void {
  if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1")
    throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
  if (!process.env["SMTP_HOST"] || !process.env["SMTP_PORT"])
    throw new Error("SMTP_HOST et SMTP_PORT doivent être posés (Mailpit local)");
  verifierRedisLocal();
  verifierAucunMessageReel(process.env);
}
