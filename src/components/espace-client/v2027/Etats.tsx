/** Chargement et erreur, communs aux quatre pages. */
import { ChassisClient } from "./ChassisClient";
import { LienAction } from "./Elements";
import { Picto } from "./Pictos";
import type { CadreEspace, PageEspace } from "./types";

interface Props {
  cadre: CadreEspace;
  courant?: PageEspace;
}

/** Hauteurs fixes, proches de l'écran final : la page ne saute pas à l'arrivée du contenu. */
export function EcranChargement({ cadre, courant }: Props) {
  return (
    <ChassisClient cadre={cadre} {...(courant ? { courant } : {})}>
      <div aria-busy="true">
        <h1 className="sr">Chargement en cours</h1>
        <span className="sr" role="status">
          Chargement en cours
        </span>
        <span className="sk t" />
        <span className="sk sk-l" />
        <span className="sk b sk-etape" />
        <span className="sk b sk-bouton" />
        <span className="sk sk-titre" />
        <span className="sk b sk-carte" />
        <span className="sk b sk-carte" />
      </div>
    </ChassisClient>
  );
}

export function EcranErreur({ cadre, courant, reessayerHref }: Props & { reessayerHref: string }) {
  return (
    <ChassisClient cadre={cadre} {...(courant ? { courant } : {})}>
      <h1 className="sr">Mon espace</h1>
      <section className="etat err vide-e" role="alert">
        <span className="ico">
          <Picto nom="alert" />
        </span>
        <h2 className="et-t">L’affichage n’a pas abouti.</h2>
        <p className="et-l">Réessayez dans un instant.</p>
        <div className="et-a">
          <LienAction lien={{ libelle: "Réessayer", href: reessayerHref, picto: "refresh" }} />
          <LienAction lien={{ libelle: "Nous écrire", href: cadre.liens.ecrire }} allure="texte" />
        </div>
      </section>
    </ChassisClient>
  );
}
