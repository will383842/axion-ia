// La carte du catalogue 2027, en tête de « Mes supports ». Serveur, aucun JavaScript client. Réglage éteint
// ou fichier pas encore déposé : rien. Vue console : mêmes textes, liens inertes.

import { catalogue2027Actif } from "@/features/apporteurs-reseau/supports/catalogue-2027/interrupteur";
import { poidsCatalogue } from "@/features/apporteurs-reseau/supports/catalogue-2027/disponibilite";
import { PAGES_CATALOGUE } from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";
import { tailleLisible } from "@/features/apporteurs-reseau/taille-lisible";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";

const BOUTON =
  "bg-paper border-border text-fg inline-flex min-h-[56px] items-center rounded-full border px-5 text-[18px] font-bold";

function Geste({
  href,
  libelle,
  poids,
}: {
  readonly href: string | null;
  readonly libelle: string;
  readonly poids: number;
}): React.JSX.Element {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      {href ? (
        <a href={href} className={BOUTON}>
          {libelle}
        </a>
      ) : (
        <span className={BOUTON}>{libelle}</span>
      )}
      <span className="text-[18px]">{tailleLisible(poids)}</span>
    </li>
  );
}

export async function CarteCatalogue({
  ctx,
}: {
  readonly ctx: ContexteEspace;
}): Promise<React.JSX.Element | null> {
  if (!catalogue2027Actif()) return null;
  const poids = await poidsCatalogue();
  if (!poids) return null;
  const pdf = lienDocument(ctx, "/supports/catalogue/pdf");
  const vers = (requete: string): string | null => (pdf ? `${pdf}${requete}` : null);
  return (
    <section data-carte-catalogue="" aria-labelledby="titre-catalogue" className="mt-6">
      <Bloc fond="sable">
        <h2 id="titre-catalogue" className="text-fg text-[22px] leading-snug font-extrabold">
          {T.catalogue.titre}
        </h2>
        <p className="mt-2 text-[18px] leading-relaxed">{T.catalogue.phrase(PAGES_CATALOGUE)}</p>
        <ul className="mt-4 flex flex-col gap-3">
          <Geste href={pdf} libelle={T.catalogue.lire} poids={poids.bureau} />
          <Geste href={vers("?dl=1")} libelle={T.catalogue.imprimer} poids={poids.bureau} />
          {poids.imprimeur === null ? null : (
            <Geste
              href={vers("?sortie=imprimeur&dl=1")}
              libelle={T.catalogue.faireImprimer}
              poids={poids.imprimeur}
            />
          )}
        </ul>
      </Bloc>
    </section>
  );
}
