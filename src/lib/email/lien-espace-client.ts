// Lien d'accès admis dans un e-mail de l'espace client (ADR 0086, lot L3). Même doctrine que `lien-signature.ts`.

import { SITE_URL } from "@/lib/site-url";

const CHEMIN_ACCES = /^\/fr\/espace-client\/acces\/[A-Za-z0-9_.-]{16,}$/;

/**
 * Le lien d'accès admis : `https`, hôte de `SITE_URL`, chemin `/fr/espace-client/acces/<jeton>`, ni
 * identifiant, ni requête, ni fragment. `http` n'est admis que si `SITE_URL` l'est (poste local).
 * Rend l'adresse normalisée, ou `null`.
 */
export function lienEspaceClientValide(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  try {
    const u = new URL(valeur);
    const site = new URL(SITE_URL);
    const ok =
      (u.protocol === "https:" || u.protocol === site.protocol) &&
      u.host === site.host &&
      u.username === "" &&
      u.password === "" &&
      u.search === "" &&
      u.hash === "" &&
      CHEMIN_ACCES.test(u.pathname);
    return ok ? u.href : null;
  } catch {
    return null;
  }
}
