/** Accueil de l'espace client : la prochaine étape, puis les prestations. */
import { CartePrestation } from "./CartePrestation";
import { ChassisClient } from "./ChassisClient";
import { Etiquette, LienAction } from "./Elements";
import { Picto } from "./Pictos";
import { LIBELLE_ROLE, type CadreEspace, type Lien, type PrestationResumee } from "./types";

/** Au-delà, les autres sont derrière « Voir toutes les prestations ». */
const MAX_OUVERTES = 4;

export interface ProchaineEtape {
  readonly etat: "a_faire" | "a_jour";
  readonly titre: string;
  readonly texte?: string;
  readonly action?: Lien;
  /** Plusieurs tâches : « 1 sur N », avec le lien vers la liste. */
  readonly autres?: { readonly total: number; readonly href: string };
}

export interface AccueilProps {
  cadre: CadreEspace;
  prenom: string;
  /** `null` : espace ouvert avant la première prestation. */
  prochaineEtape: ProchaineEtape | null;
  ouvertes: readonly PrestationResumee[];
  terminees: readonly PrestationResumee[];
  toutesHref: string;
  /** Page publique des prestations, montrée quand l'espace est encore vide. */
  offresHref: string;
}

function CarteEtape({ etape }: { etape: ProchaineEtape }) {
  const aFaire = etape.etat === "a_faire";
  return (
    <section className={`card etape ${aFaire ? "ouvert" : ""}`} aria-labelledby="ec-etape">
      <h2 className="surt2" id="ec-etape">
        Votre prochaine étape
      </h2>
      {aFaire ? (
        <Etiquette ton="att" picto="clock">
          À faire
        </Etiquette>
      ) : (
        <Etiquette ton="ok" picto="ok">
          À jour
        </Etiquette>
      )}
      <p className="tache">{etape.titre}</p>
      {etape.texte ? <p className="m">{etape.texte}</p> : null}
      {etape.action ? <LienAction lien={etape.action} /> : null}
      {etape.autres && etape.autres.total > 1 ? (
        <p className="micro">
          <strong>{`1 sur ${etape.autres.total}.`}</strong>{" "}
          <a className="lnk" href={etape.autres.href}>
            {`Voir les ${etape.autres.total} à faire`}
          </a>
        </p>
      ) : null}
    </section>
  );
}

function Liste({ prestations }: { prestations: readonly PrestationResumee[] }) {
  return (
    <ul className="liste-p">
      {prestations.map((p) => (
        <li key={p.cle}>
          <CartePrestation prestation={p} />
        </li>
      ))}
    </ul>
  );
}

export function Accueil({
  cadre,
  prenom,
  prochaineEtape,
  ouvertes,
  terminees,
  toutesHref,
  offresHref,
}: AccueilProps) {
  const vide = ouvertes.length === 0 && terminees.length === 0;
  const ecrire: Lien = { libelle: "Nous écrire", href: cadre.liens.ecrire, picto: "mail" };
  return (
    <ChassisClient cadre={cadre} courant="accueil">
      <header className="pt id">
        <h1>
          Bonjour <em>{prenom}</em>
        </h1>
        <p className="ident">{`${cadre.entreprise} · ${LIBELLE_ROLE[cadre.role]}`}</p>
      </header>
      {vide ? (
        <section className="etat neu vide-e" aria-labelledby="ec-vide">
          <span className="ico">
            <Picto nom="home" />
          </span>
          <h2 className="et-t" id="ec-vide">
            Votre espace est prêt.
          </h2>
          <p className="et-l">Vos prestations apparaissent ici dès la signature de votre devis.</p>
          <div className="et-a">
            <LienAction lien={ecrire} />
            <LienAction
              lien={{ libelle: "Voir les prestations", href: offresHref }}
              allure="texte"
            />
          </div>
        </section>
      ) : (
        <div className="acc-g">
          {prochaineEtape ? (
            <div className="g-etape">
              <CarteEtape etape={prochaineEtape} />
            </div>
          ) : null}
          <div className="zone-rdv g-rdv">
            <LienAction lien={ecrire} allure={ouvertes.length > 0 ? "contour" : "plein"} />
          </div>
          <section className="g-prest" aria-labelledby="ec-prest">
            <h2 className="hh" id="ec-prest">
              Mes prestations
            </h2>
            {ouvertes.length > 0 ? <Liste prestations={ouvertes.slice(0, MAX_OUVERTES)} /> : null}
            {ouvertes.length > MAX_OUVERTES ? (
              <p className="plus">
                <a className="lnk" href={toutesHref}>
                  {`Voir toutes les prestations (${ouvertes.length})`}
                </a>
              </p>
            ) : null}
            {terminees.length > 0 ? (
              <details className="term" open={ouvertes.length === 0}>
                <summary>
                  {`Prestations terminées (${terminees.length})`}
                  <Picto nom="chev" />
                </summary>
                <Liste prestations={terminees} />
              </details>
            ) : null}
          </section>
        </div>
      )}
    </ChassisClient>
  );
}
