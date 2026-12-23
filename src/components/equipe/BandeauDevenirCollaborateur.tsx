import { Link } from "@/i18n/navigation";
import { Fleche } from "./SectionPersonne";
import { avecMarque } from "./marque";

/**
 * « Devenir collaborateur d'Axion-IA.com » (maquette v4, avant le pied) : fond mocha, une phrase, un lien,
 * puis, si la route les donne, les liens « pour aller plus loin » sous un trait pointillé. Le lien dit
 * « Rejoindre l'équipe Axion-IA.com » pour tous (le mot « réseau » ne paraît plus côté clients).
 */
export function BandeauDevenirCollaborateur({
  liens,
}: {
  /** Conservé pour les appelants ; le lien est le même pour tous. */
  fondateur?: boolean;
  /** Liens vers les pages voisines (adresses du routage) ; absents : aucun trait ni liste. */
  liens?: ReadonlyArray<{ href: string; libelle: string }>;
}) {
  return (
    <section
      id="devenir-collaborateur"
      aria-labelledby="devenir-collaborateur-titre"
      data-fond="fonce"
      className="s noir rej arc dev"
    >
      <div className="w">
        <h2 id="devenir-collaborateur-titre">
          <span>{avecMarque("Devenir collaborateur d'Axion-IA.com")}</span>
        </h2>
        <p className="dev-t">
          {avecMarque("Vous connaissez des dirigeants dans votre ville ? Rejoignez Axion-IA.com.")}
        </p>
        <Link href={"/devenir-commercial-ia" as never} className="lt">
          <span>
            {"Rejoindre l'équipe "}
            <span className="nw">Axion-IA.com</span>
          </span>
          <Fleche />
        </Link>
        {liens && liens.length > 0 ? (
          <nav className="pf" aria-label="Pour aller plus loin">
            <ul>
              {liens.map((l) => (
                <li key={l.href}>
                  <Link href={l.href as never}>
                    <span>{avecMarque(l.libelle)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </section>
  );
}
