import { ExternalLink } from "lucide-react";

/**
 * « En bref » : la fiche d'identité reste une `dl` (extraction), habillée en cartes colorées légèrement
 * penchées (maquette v4, `.k`). `jeton` (couleur de catégorie) ne sert plus : la palette de la fiche
 * choisit les couleurs.
 */
export function GrilleEnBref({
  lignes,
  lien,
}: {
  lignes: ReadonlyArray<{ terme: string; valeur: string; icone?: string }>;
  jeton?: string;
  lien?: { href: string; libelle: string; rel: string };
}) {
  return (
    <div>
      <dl className="enbref">
        {lignes.map((l, i) => (
          <div key={l.terme} className={`k pose k${(i % 5) + 1}`}>
            <dt>{l.terme}</dt>
            <dd>{l.valeur}</dd>
          </div>
        ))}
      </dl>
      {lien ? (
        <p className="enbref-lien">
          <a href={lien.href} rel={lien.rel} target="_blank" className="lt">
            {lien.libelle}
            <ExternalLink aria-hidden="true" focusable="false" />
            <span className="sr"> (nouvel onglet)</span>
          </a>
        </p>
      ) : null}
    </div>
  );
}
