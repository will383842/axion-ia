// Empreinte du jeton personnel de l'équipe (questionnaire, retrait). Module PUR : sans `server-only`,
// importable par le worker. Seul son sha256 est stocké en base.
import { createHash } from "node:crypto";

export function hacherJetonEquipe(jeton: string): string {
  return createHash("sha256").update(jeton, "utf8").digest("hex");
}
