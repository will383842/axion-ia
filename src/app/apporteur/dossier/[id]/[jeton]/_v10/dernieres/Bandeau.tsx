// Le bandeau de tête des dernières pages (maquettes jugées) : fond franc, titre dont le dernier mot est en
// italique, texte, actions et un dessin. Aucun texte ici : tout vient de la page. Sans état, sans script.
import type { ReactNode } from "react";

export type FondBandeau = "encre" | "vert" | "sable" | "terracotta";

export function TitreBandeau({ titre }: { titre: string }) {
  const mots = titre.trim().split(" ");
  const dernier = mots.length > 1 ? mots.pop() : undefined;
  return (
    <>
      {mots.join(" ")}
      {dernier ? (
        <>
          {" "}
          <em data-accent="">{dernier}</em>
        </>
      ) : null}
    </>
  );
}

export function Bandeau({
  fond = "encre",
  titre,
  id,
  dessin,
  children,
}: {
  fond?: FondBandeau;
  titre: string;
  id?: string | undefined;
  dessin?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      className="sb-bloc sb-bandeau sb-tete"
      data-fond={fond}
      {...(id ? { "aria-labelledby": id } : {})}
    >
      <div className="sb-bandeau-texte">
        <h1 id={id} tabIndex={-1} className="sb-titre-page font-extrabold outline-none">
          <TitreBandeau titre={titre} />
        </h1>
        {children}
      </div>
      {dessin ? <div className="sb-bandeau-dessin">{dessin}</div> : null}
    </section>
  );
}
