import "server-only";
import { randomBytes } from "node:crypto";

import { hacherJetonEquipe } from "@/lib/equipe/jeton-pur";

/** Jeton du lien personnel du questionnaire : 32 octets aléatoires, base64url. Seul son sha256 est stocké. */
export function genererJetonQuestionnaire(): string {
  return randomBytes(32).toString("base64url");
}

export function hacherJetonQuestionnaire(jeton: string): string {
  return hacherJetonEquipe(jeton);
}
