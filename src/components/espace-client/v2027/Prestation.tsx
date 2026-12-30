/** Page d'une prestation : la frise, ce que le client a à faire, la suite, le contact, les documents. */
import type { ReactNode } from "react";

import { EtiquetteStatut, pictoDuType, TEINTE_TYPE } from "./CartePrestation";
import { ChassisClient } from "./ChassisClient";
import { EtiquetteDocument, MentionRemplacement, TitreDocument } from "./LigneDocument";
import { Etiquette, LienAction } from "./Elements";
import { phraseRemisAutrement, phraseVide } from "./Documents";
import { Picto } from "./Pictos";
import { Restitution, type RestitutionSession } from "./Restitution";
import type { CadreEspace, DocumentClient, Lien, StatutPrestation, TypePrestation } from "./types";

export interface EtapeFrise {
  readonly nom: string;
  readonly etat: "faite" | "en_cours" | "a_venir";
  readonly texte?: string;
  /** Étape en cours qui attend le client. */
  readonly aFaire?: boolean;
}

export interface PrestationProps {
  cadre: CadreEspace;
  type: TypePrestation;
  libelle: string;
  /** Vide : rien n'est écrit. */
  numero: string;
  statut: StatutPrestation;
  /** Seulement ce qu'une donnée prouve. Ignorées pour un coaching : aucun avancement en V1 (Q13). */
  etapes: readonly EtapeFrise[];
  tache?: { readonly titre: string; readonly texte?: string; readonly action?: Lien };
  ensuite?: readonly string[];
  documentsFinaux?: readonly DocumentClient[];
  /** Une par session réalisée, dans l’ordre des dates. */
  restitutions?: readonly RestitutionSession[];
  /** Aucune source vérifiée en V1 : absent, la page propose seulement « Nous écrire ». */
  contact?: { readonly nom: string; readonly initiales: string };
  documents: readonly DocumentClient[];
  /** Les plus anciens documents de cette prestation peuvent manquer. */
  tronque?: boolean;
  /** Des documents de ses sessions ne sont pas dans l'espace : le dire. */
  remisAutrement?: boolean;
}

/** Au-delà, la frise reste à la verticale : elle ne tient plus sur une ligne. */
const MAX_EN_LIGNE = 4;

/** Le dernier mot du libellé porte l'italique d'accent ; un libellé d'un seul mot reste droit. */
function TitreAccent({ texte }: { texte: string }) {
  const coupe = texte.lastIndexOf(" ");
  if (coupe < 0) return texte;
  return (
    <>
      {texte.slice(0, coupe + 1)}
      <em className="acc">{texte.slice(coupe + 1)}</em>
    </>
  );
}

function Frise({ etapes }: { etapes: readonly EtapeFrise[] }) {
  return (
    <div className="cadre">
      <ol className={etapes.length <= MAX_EN_LIGNE ? "fr h" : "fr"} aria-label="Les étapes">
        {etapes.map((e, i) => (
          <li
            key={i}
            className={e.etat === "faite" ? "f" : e.etat === "en_cours" ? "c" : "a"}
            {...(e.etat === "en_cours" ? { "aria-current": "step" as const } : {})}
          >
            <span className="dq" aria-hidden="true">
              {e.etat === "faite" ? <Picto nom="check" /> : i + 1}
            </span>
            <div>
              <p className="t">
                <span>
                  <span className="sr">{`Étape ${i + 1}, `}</span>
                  {e.nom}
                  {e.etat === "faite" ? <span className="sr">, terminée</span> : null}
                </span>
                {e.aFaire ? (
                  <Etiquette ton="att" picto="clock">
                    À faire
                  </Etiquette>
                ) : null}
              </p>
              {e.texte ? <p className="x">{e.texte}</p> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Bloc({ id, titre, children }: { id: string; titre: string; children: ReactNode }) {
  return (
    <section className="bloc" aria-labelledby={id}>
      <h2 id={id}>{titre}</h2>
      {children}
    </section>
  );
}

function ListeCourte({ documents }: { documents: readonly DocumentClient[] }) {
  return (
    <ul className="docs-c">
      {documents.map((d) => (
        <li key={d.cle}>
          <span className="pic sd" aria-hidden="true">
            <Picto nom={d.picto ?? "doc"} />
          </span>
          <div className="grow">
            <b>
              {d.remplaceePar ? (
                <s>
                  <TitreDocument titre={d.titre} />
                </s>
              ) : (
                <TitreDocument titre={d.titre} />
              )}
            </b>
            <EtiquetteDocument document={d} />
            <MentionRemplacement document={d} />
          </div>
          {d.hrefTelechargement ? (
            <a
              className="dlc"
              href={d.hrefTelechargement}
              aria-label={`Télécharger ${d.titreAvecArticle}, ${d.format}`}
            >
              <Picto nom="dl" />
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function Prestation({
  cadre,
  type,
  libelle,
  numero,
  statut,
  etapes,
  tache,
  ensuite = [],
  documentsFinaux = [],
  restitutions = [],
  contact,
  documents,
  tronque = false,
  remisAutrement = false,
}: PrestationProps) {
  const terminee = statut === "terminee";
  const ecrire = cadre.liens.ecrire;
  const lienEcrire = (
    <LienAction lien={{ libelle: "Nous écrire", href: ecrire, picto: "mail" }} allure="contour" />
  );
  // La facturation ne voit ni présence ni satisfaction (matrice des rôles).
  const avecRestitution = type === "formation" && terminee && cadre.role !== "facturation";
  return (
    <ChassisClient cadre={cadre} courant="accueil" sousPage>
      <header className={`pt pp ${TEINTE_TYPE[type]}`}>
        <a className="retour" href={cadre.liens.accueil}>
          <Picto nom="chev" /> Accueil
        </a>
        <div className="pari">
          <div className="pari-tx">
            {numero ? <span className="type ref">{`N°\u00a0${numero}`}</span> : null}
            <h1>
              <TitreAccent texte={libelle} />
            </h1>
            <EtiquetteStatut statut={statut} />
          </div>
          <span className="pari-p" aria-hidden="true">
            <Picto nom={pictoDuType(type)} />
          </span>
        </div>
      </header>
      <div className="pp-g">
        <div className="g-l">
          {type !== "coaching" && etapes.length > 0 ? <Frise etapes={etapes} /> : null}
          {tache && !terminee ? (
            <Bloc id="ec-a-faire" titre="À faire de votre côté">
              <div className="card tache-c ouvert">
                <p className="t2">
                  <TitreDocument titre={tache.titre} />
                </p>
                {tache.texte ? <p className="m">{tache.texte}</p> : null}
                {tache.action ? <LienAction lien={tache.action} /> : null}
              </div>
            </Bloc>
          ) : null}
          {!terminee && ensuite.length > 0 ? (
            <Bloc id="ec-ensuite" titre="Ensuite">
              <ul className="suite">
                {ensuite.map((texte) => (
                  <li key={texte}>
                    <Picto nom="chev" />
                    <span>{texte}</span>
                  </li>
                ))}
              </ul>
            </Bloc>
          ) : null}
          {avecRestitution && restitutions.length > 0 ? (
            <Restitution sessions={restitutions} />
          ) : null}
          {terminee ? (
            <>
              {documentsFinaux.length > 0 ? (
                <Bloc id="ec-finaux" titre="Vos documents finaux">
                  <div className="card">
                    <ListeCourte documents={documentsFinaux} />
                  </div>
                </Bloc>
              ) : null}
              <div className="nouveau">
                <p className="micro">Un nouveau projet&nbsp;?</p>
                <LienAction lien={{ libelle: "Nous écrire", href: ecrire, picto: "mail" }} large />
              </div>
            </>
          ) : null}
        </div>
        <div className="g-r">
          {contact ? (
            <Bloc id="ec-contact" titre="Votre contact pour cette prestation">
              <div className="card ctc">
                <div className="row">
                  <span className="pic sd" aria-hidden="true">
                    {contact.initiales}
                  </span>
                  <div className="grow">
                    <p className="nom">{contact.nom}</p>
                    <p className="fct">
                      Spécialiste de l’équipe <span className="nw">Axion-IA.com</span>
                    </p>
                  </div>
                </div>
                {terminee ? null : lienEcrire}
              </div>
            </Bloc>
          ) : terminee ? null : (
            <Bloc id="ec-contact" titre={"Une question sur cette prestation\u00a0?"}>
              <div className="card ctc seul">{lienEcrire}</div>
            </Bloc>
          )}
          {/* Le Lecteur n’a droit à aucun document : un bloc « Aucun document » ferait croire qu’ils viendront. */}
          {cadre.role === "lecteur" ? null : (
            <Bloc id="ec-documents" titre="Documents de cette prestation">
              <div className="card">
                {documents.length > 0 ? (
                  <ListeCourte documents={documents} />
                ) : documentsFinaux.length > 0 ? null : (
                  <p className="m">{phraseVide("Aucun document", tronque)}</p>
                )}
                {tronque && (documents.length > 0 || documentsFinaux.length > 0) ? (
                  <p className="m">Des documents plus anciens peuvent manquer.</p>
                ) : null}
                {remisAutrement ? <p className="m">{phraseRemisAutrement(cadre.role)}</p> : null}
                <p className="tous">
                  <a className="lnk" href={cadre.liens.documents}>
                    Voir tous les documents
                  </a>
                </p>
              </div>
            </Bloc>
          )}
        </div>
      </div>
    </ChassisClient>
  );
}
