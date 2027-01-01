/**
 * « Mes ressources » v2027 (maquette-espace-ressources, écrans espace client) : la MÊME liste que la page actuelle
 * (`listClientResources`), mêmes liens (une fiche « client » n'en a pas). Aucun nombre écrit en dur : tout vient des données. SERVEUR seulement.
 */
import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { SceneUsage } from "@/components/pages-2027/usage/ScenesUsage";
import { Icone } from "@/components/espace-ressources/v2027/Icone";

export interface RessourceClient {
  entryId: string;
  titre: string;
  extrait: string | null;
  type: string;
  audience: string;
  href: string | null;
  typeLibelle: string;
}

export function MesRessources2027({
  ressources,
  personne,
  quitter,
}: {
  ressources: RessourceClient[];
  personne: string | null;
  /** Action serveur existante qui ferme la session ayant ouvert cette page (celle de la console). */
  quitter?: () => Promise<void>;
}) {
  return (
    <Chassis
      barre
      cle="espace-ressources"
      libelle="Espace ressources"
      courant="ressources"
      personne={personne}
      deconnexion={
        quitter ? (
          <form action={quitter}>
            <button type="submit" className="quit" aria-label="Quitter l’espace">
              <Icone nom="out" />
              <span>Quitter</span>
            </button>
          </form>
        ) : null
      }
      large={ressources.length > 0}
      pied="long"
      feuillesEnPlus={["ressources-attestation"]}
    >
      <header className="pt us-tete">
        <div className="us-tete-tx">
          <p className="surt">Espace ressources</p>
          <h1>
            Mes <em>ressources</em>
          </h1>
          {ressources.length > 0 ? (
            <p>
              Des ressources réservées aux clients d’<span className="nw">Axion-IA.com</span>.
            </p>
          ) : null}
        </div>
        <SceneUsage nom="supports" classe="us-scene us-scene--tete" />
      </header>
      {ressources.length === 0 ? (
        <section className="etat neu">
          <span className="ico">
            <Icone nom="folder" />
          </span>
          <h2 className="et-t">Rien ici pour l’instant</h2>
          <p className="et-l">
            Les ressources réservées aux clients apparaissent ici dès leur publication.
          </p>
        </section>
      ) : (
        <ul className="cols2" style={{ display: "grid", gap: 14 }}>
          {ressources.map((r) => (
            <li className="card" key={r.entryId}>
              <div className="row">
                <span className="pic">
                  <Icone nom="doc" />
                </span>
                <div className="grow">
                  <p style={{ marginBottom: 6 }}>
                    <span className="tag neu">
                      <Icone nom="info" />
                      {r.typeLibelle}
                    </span>{" "}
                    {r.audience === "client" ? (
                      <span className="tag att">
                        <Icone nom="clock" />
                        Réservé client
                      </span>
                    ) : null}
                  </p>
                  <h2>{r.titre}</h2>
                  {r.extrait ? <p className="m">{r.extrait}</p> : null}
                  {r.href ? (
                    <p style={{ marginTop: 10 }}>
                      <a className="lnk" href={r.href}>
                        <Icone nom="chev" />
                        Ouvrir
                      </a>
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Chassis>
  );
}
