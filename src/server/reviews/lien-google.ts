// Lien d'avis de la fiche Google (C5) — réglage de la console, clé `avis.lien_google`.
// Vide, absent, illisible ou non https = pas de bouton « Publier aussi sur Google ».
// Jamais d'exception : un dépôt d'avis ne doit pas échouer parce que ce réglage est illisible.

import { prisma } from "@/lib/prisma";
import { AVIS_GOOGLE_SETTING_KEY } from "@/lib/reviews/config";

export async function lireLienGoogle(): Promise<string | null> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return null;
  try {
    const ligne = await prisma.siteSetting.findUnique({
      where: { key: AVIS_GOOGLE_SETTING_KEY },
      select: { value: true },
    });
    const v = ligne?.value;
    const brut =
      typeof v === "string"
        ? v
        : v &&
            typeof v === "object" &&
            "url" in v &&
            typeof (v as { url: unknown }).url === "string"
          ? (v as { url: string }).url
          : "";
    const lien = brut.trim();
    if (!lien) return null;
    const url = new URL(lien);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
