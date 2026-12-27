/** Accueil de l'espace client : la prochaine étape, puis les prestations. */
import { CartePrestation } from "./CartePrestation";
import { ChassisClient } from "./ChassisClient";
import { Etiquette, LienAction } from "./Elements";
import { TitreDocument } from "./LigneDocument";
import { Picto } from "./Pictos";
import {
  LIBELLE_ROLE,
  MAX_AFFICHES,
  type CadreEspace,
  type Lien,
  type PrestationResumee,
} from "./types";

/** Au-delà, les autres sont derrière « Voir toutes les prestations ». */
const MAX_OUVERTES = 4;

export interface ProchaineEtape {
  /** `a_venir` : une date connue, sans rien affirmer de ce qui reste à faire. */
  readonly etat: "a_faire" | "a_jour" | "a_venir";
  readonly titre: string;
  readonly texte?: string;
  readonly action?: Lien;
  /** Plusieurs tâches : « 1 sur N », avec le lien vers la liste. */
  readonly autres?: { readonly total: number; readonly href: string };
}

export interface AccueilProps {
  cadre: CadreEspace;
  prenom: string;
  /** `null` : rien de sûr à annoncer (espace vide, ou aucune donnée qui le prouve). */
  prochaineEtape: ProchaineEtape | null;
  ouvertes: readonly PrestationResumee[];
  terminees: readonly PrestationResumee[];
  toutesHref: string;
  /** Toutes les prestations ouvertes, sans la limite de l'accueil (`?toutes=1`). */
  toutes?: boolean;
  /** Plus de prestations que `MAX_AFFICHES` : le dire, et n'écrire aucun total. */
  tronque?: boolean;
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
      ) : etape.etat === "a_venir" ? (
        <Etiquette ton="neu" picto="cal">
          À venir
        </Etiquette>
      ) : (
        <Etiquette ton="ok" picto="ok">
          À jour
        </Etiquette>
      )}
      <p className="tache">
        <TitreDocument titre={etape.titre} />
      </p>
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
  toutes = false,
  tronque = false,
  offresHref,
}: AccueilProps) {
  const vide = ouvertes.length === 0 && terminees.length === 0;
  const total = (n: number) => (tronque ? "" : ` (${n})`);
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
          <p className="et-l">
            Aucune prestation à afficher pour l’instant. Il en manque une&nbsp;? Écrivez-nous.
          </p>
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
            {tronque ? (
              <p className="nb">{`Les ${MAX_AFFICHES} prestations les plus récentes sont affichées.`}</p>
            ) : null}
            {ouvertes.length > 0 ? (
              <Liste prestations={toutes ? ouvertes : ouvertes.slice(0, MAX_OUVERTES)} />
            ) : null}
            {!toutes && ouvertes.length > MAX_OUVERTES ? (
              <p className="plus">
                <a className="lnk" href={toutesHref}>
                  {`Voir toutes les prestations${total(ouvertes.length)}`}
                </a>
              </p>
            ) : null}
            {terminees.length > 0 ? (
              <details className="term" open={ouvertes.length === 0}>
                <summary>
                  {`Prestations terminées${total(terminees.length)}`}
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
