import { createHmac } from "node:crypto";

import { secretEmpreinte } from "@/lib/security/empreinte-secret";

/**
 * L'IDENTITÉ D'UN ENVOI DE CANDIDATURE — reconnaître un renvoi, sans migration.
 *
 * Quand la candidature est enregistrée mais que la réponse se perd, la personne
 * renvoie. L'identifiant de la ligne est donc CALCULÉ à partir de l'envoi : le
 * renvoi vise la même ligne, et la clé primaire refuse la seconde.
 *
 *  · l'identifiant aléatoire du formulaire distingue deux envois voulus ;
 *  · toute la saisie entre dans le calcul : une correction faite avant le renvoi
 *    donne une autre candidature (jamais une correction perdue), et l'identifiant
 *    d'autrui, seul, ne mène à rien ;
 *  · l'empreinte est à clé : la référence affichée ne dit rien de l'envoi.
 *
 * `null` au moindre doute : la candidature est alors acceptée comme avant.
 */

const DOMAINE = "candidature-envoi-v1";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Change d'un essai à l'autre, ou ne dit rien de la saisie. */
const HORS_SAISIE = new Set(["cf-turnstile-response", "website", "ax_reserve", "landingPath"]);

export function identiteDeLEnvoi(formData: FormData): string | null {
  try {
    const envoiId = formData.get("envoiId");
    if (typeof envoiId !== "string" || !UUID.test(envoiId)) return null;
    const cle = secretEmpreinte();
    if (!cle && process.env.NODE_ENV === "production") return null;

    const saisie = [...formData.entries()]
      .filter(([k]) => !HORS_SAISIE.has(k) && !k.startsWith("$"))
      .map(([k, v]) => [k, typeof v === "string" ? v : `${v.name}|${v.size}|${v.type}`]);
    const h = createHmac("sha256", cle ?? "dev-seulement")
      .update(`${DOMAINE}:${JSON.stringify(saisie)}`)
      .digest("hex");
    // Mis à la forme d'un UUID v4, comme les autres identifiants de la table.
    const variante = ((parseInt(h.charAt(16), 16) & 0x3) | 0x8).toString(16);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
  } catch {
    return null;
  }
}
