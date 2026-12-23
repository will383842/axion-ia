import type { TexteAccent } from "./texte";

/** Titre de page ou de section. Une page = un seul `niveau={1}`. Le mot d'accent est en italique. */
export function Titre({
  niveau,
  texte,
  large = false,
  id,
}: {
  niveau: 1 | 2 | 3;
  texte: TexteAccent;
  large?: boolean;
  id?: string;
}) {
  const Balise = `h${niveau}` as "h1" | "h2" | "h3";
  const classe = `p27-h p27-h--${niveau}${large ? " p27-h--large" : ""}`;
  return (
    <Balise id={id} className={classe}>
      {typeof texte === "string" ? (
        texte
      ) : (
        <>
          {texte.avant}
          <em className="p27-acc">{texte.accent}</em>
          {texte.apres}
        </>
      )}
    </Balise>
  );
}
