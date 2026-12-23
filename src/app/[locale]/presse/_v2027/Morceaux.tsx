import Link from "next/link";

import type { MorceauReponse } from "./contenu-2027";

/** Réponse de FAQ : texte et liens internes (préfixe `/fr` posé ici) ou « mailto: » (laissé tel quel). */
export function Morceaux({ liste }: { liste: ReadonlyArray<MorceauReponse> }) {
  return (
    <>
      {liste.map((m, i) =>
        typeof m === "string" ? (
          m
        ) : m.href.startsWith("mailto:") ? (
          <a key={i} href={m.href}>
            {m.texte}
          </a>
        ) : (
          <Link key={i} href={`/fr${m.href}`} prefetch={false}>
            {m.texte}
          </Link>
        ),
      )}
    </>
  );
}

/**
 * Titre saisi en console (communiqué, retombée) : espaces insécables à l'affichage, pour qu'un « : », un « ? » ou un « » »
 * ne commence jamais une ligne. Affichage seulement : le JSON-LD garde le texte d'origine.
 */
export function typo(s: string): string {
  return s
    .replace(/ ([?!;])/g, "\u202f$1")
    .replace(/ ([:»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0");
}
