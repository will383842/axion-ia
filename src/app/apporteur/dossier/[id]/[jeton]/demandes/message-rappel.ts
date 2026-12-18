// Le message rendu par « J'ai rappelé le client » quand l'action refuse : posé en cookie de 30 s par l'action, lu par la page
// des demandes et montré sous le bouton de la demande concernée. Aucun JavaScript client ; texte fixe de l'application.
import { cookies } from "next/headers";

export const COOKIE_MESSAGE_RAPPEL = "axion_rappel_message";

export interface MessageRappel {
  demandeId: string;
  message: string;
}

export function serialiserMessageRappel(demandeId: string, message: string): string {
  return JSON.stringify({ d: demandeId, m: message });
}

export async function lireMessageRappel(): Promise<MessageRappel | null> {
  try {
    const brut = (await cookies()).get(COOKIE_MESSAGE_RAPPEL)?.value;
    if (!brut) return null;
    const v: unknown = JSON.parse(brut);
    if (typeof v !== "object" || v === null) return null;
    const { d, m } = v as { d?: unknown; m?: unknown };
    return typeof d === "string" && typeof m === "string"
      ? { demandeId: d, message: m.slice(0, 300) }
      : null;
  } catch {
    return null;
  }
}
