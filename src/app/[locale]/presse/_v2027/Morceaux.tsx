import Link from "next/link";

import type { MorceauReponse } from "./contenu-2027";
import { Nw } from "./Nw";

/** Réponse de FAQ : texte et liens internes (préfixe `/fr` posé ici) ou « mailto: » (laissé tel quel). */
export function Morceaux({ liste }: { liste: ReadonlyArray<MorceauReponse> }) {
  return (
    <>
      {liste.map((m, i) =>
        typeof m === "string" ? (
          <Nw key={i}>{m}</Nw>
        ) : m.href.startsWith("mailto:") ? (
          <a key={i} href={m.href}>
            <Nw>{m.texte}</Nw>
          </a>
        ) : (
          <Link key={i} href={`/fr${m.href}`} prefetch={false}>
            <Nw>{m.texte}</Nw>
          </Link>
        ),
      )}
    </>
  );
}
