import { createElement } from "react";
import { Link } from "@/i18n/navigation";
import type { ContenuFiche } from "@/lib/equipe";
import { SectionFiche } from "./visuels/SectionFiche";
import { Fleche } from "./SectionPersonne";
import type { EnteteProp } from "./BlocsTransformation";
import { iconeConnue, iconeDe } from "./visuels/icones";

/** Repli des services : l'ordre des cartes décide quand `icone` est absente ou inconnue. */
const ORDRE_CLES: ReadonlyArray<string> = [
  "transformation",
  "mise-en-place",
  "automatisation",
  "formation",
  "coaching",
];

type Service = NonNullable<ContenuFiche["services"]>["items"][number] & {
  icone?: string;
  enAvant?: boolean;
};

function Pictogramme({
  service,
  rang,
  className,
}: {
  service: Service;
  rang: number;
  className: string;
}) {
  const cle = iconeConnue(service.icone) ? service.icone : ORDRE_CLES[rang % ORDRE_CLES.length];
  return createElement(iconeDe(cle), { "aria-hidden": "true", className });
}

function Liens({ liens, clair }: { liens: Service["liens"]; clair?: boolean }) {
  return (
    <p className={clair ? "lk" : "lk lk-sv"}>
      {liens.map((l) => (
        <Link key={l.href} href={l.href as never} className="lt">
          {l.libelle}
          <Fleche />
        </Link>
      ))}
    </p>
  );
}

/** Services : le nom en H3, une carte mise en avant (la première), icônes, liens en bas. */
export function MetiersCollaborateur({
  donnees,
  entete,
  id = "services",
}: {
  donnees: NonNullable<ContenuFiche["services"]>;
  entete?: EnteteProp;
  id?: string;
}) {
  const items = [...(donnees.items as ReadonlyArray<Service>)];
  // Carte mise en avant : celle qui la demande (`enAvant`) ou la « transformation » ;
  // aucune des deux : aucune carte n'est mise en avant.
  const rang = items.findIndex((s) => s.enAvant || s.id === "transformation");
  const vedette = rang >= 0 ? items.splice(rang, 1)[0] : undefined;
  const autres = items;
  return (
    <SectionFiche
      id={id}
      ton="vif"
      entete={entete ?? { surTitre: "Services", question: donnees.titre, reponse: donnees.intro }}
    >
      <div className="vg">
        {vedette ? (
          <article id={vedette.id} data-service-vedette="" className="vedette rv">
            <div className="vh">
              <span />
              <Pictogramme service={vedette} rang={0} className="big" />
            </div>
            <h3>{vedette.nom}</h3>
            <p>{vedette.texte}</p>
            <Liens liens={vedette.liens} clair />
          </article>
        ) : null}
        {autres.map((s, i) => (
          <article key={s.id} id={s.id} className={`sv sv${(i % 3) + 1} hv rv`}>
            <Pictogramme service={s} rang={i + 1} className="ill" />
            <h3>{s.nom}</h3>
            <p>{s.texte}</p>
            <Liens liens={s.liens} />
          </article>
        ))}
      </div>
    </SectionFiche>
  );
}
