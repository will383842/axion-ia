/**
 * La recherche dans « Mon carnet » (« Nom ou ville »). Le texte peut être le nom d'une personne : il ne
 * passe JAMAIS par une adresse de page. Il est gardé dix minutes dans un cookie lisible du seul serveur,
 * chiffré et lié à l'apporteur. L'adresse ne porte que `cherche=1`. Rien n'est écrit en base ni au journal.
 */

import type { EntrepriseCarnet } from "@/features/apporteurs-reseau/carnet/service";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";

export const COOKIE_RECHERCHE_CARNET = "carnet_recherche";
export const COOKIE_RECHERCHE_CARNET_SECONDES = 600;
export const LONGUEUR_RECHERCHE = 80;

export function scellerRecherche(apporteurId: string, texte: string): string {
  return encryptPii(JSON.stringify({ apporteurId, texte }));
}

/** `null` : absente, abîmée, vide, ou d'un autre apporteur. */
export function ouvrirRecherche(apporteurId: string, brut: string | undefined): string | null {
  if (!brut) return null;
  try {
    const lu = JSON.parse(decryptPii(brut) ?? "") as { apporteurId?: unknown; texte?: unknown };
    return lu.apporteurId === apporteurId && typeof lu.texte === "string" && lu.texte
      ? lu.texte
      : null;
  } catch {
    return null;
  }
}

/** Sans accents ni majuscules : « evry » trouve « Évry ». */
const simple = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr");

/** Chaque mot tapé se lit dans le nom de l'entreprise, sa ville, ou le prénom et le nom d'une personne. */
export function chercherDansLeCarnet(
  carnet: readonly EntrepriseCarnet[],
  texte: string,
): EntrepriseCarnet[] {
  const mots = simple(texte).split(/\s+/).filter(Boolean);
  return carnet.filter((e) => {
    const ou = simple(
      [e.entreprise, e.ville, ...e.personnes.flatMap((p) => [p.prenom, p.nom])]
        .filter(Boolean)
        .join(" "),
    );
    return mots.every((m) => ou.includes(m));
  });
}
