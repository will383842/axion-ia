import { Link } from "@/i18n/navigation";
import { Fleche } from "./SectionPersonne";

/**
 * « Devenir collaborateur d'Axion-IA.com » (maquette v4, avant les liens du pied) : fond clair, une phrase,
 * un lien. Le mot « réseau » n'apparaît que dans ce lien (« Rejoindre le réseau Axion-IA.com »), seul
 * endroit autorisé côté clients. Page du fondateur : le lien invite à rejoindre « l'équipe ».
 */
export function BandeauDevenirCollaborateur({ fondateur = false }: { fondateur?: boolean }) {
  return (
    <section
      id="devenir-collaborateur"
      aria-labelledby="devenir-collaborateur-titre"
      data-fond="clair"
      className="s fond arc dev"
    >
      <div className="w">
        <h2 id="devenir-collaborateur-titre">Devenir collaborateur d&apos;Axion-IA.com</h2>
        <p className="dev-t">
          Vous connaissez des dirigeants dans votre ville ? Rejoignez Axion-IA.com.
        </p>
        <p className="rej-l">
          <Link href={"/devenir-commercial-ia" as never} className="lt">
            {fondateur ? "Rejoindre l'équipe Axion-IA.com" : "Rejoindre le réseau Axion-IA.com"}
            <Fleche />
          </Link>
        </p>
      </div>
    </section>
  );
}
