/**
 * « Mes documents » : ce qui attend une signature, les filtres, la liste. On ne signe PAS ici : le lien de signature
 * part par e-mail au signataire désigné (ADR 0086) ; l'espace le dit, et peut en redemander l'envoi.
 */
import type { ReactNode } from "react";

import { ChassisClient } from "./ChassisClient";
import { Bandeau, Etiquette, LienAction } from "./Elements";
import { LigneDocument, TitreDocument } from "./LigneDocument";
import { Picto } from "./Pictos";
import {
  LIBELLE_ROLE,
  MAX_AFFICHES,
  type CadreEspace,
  type DocumentClient,
  type FamilleDocument,
  type Lien,
} from "./types";

/** `attestations` : en V1, la famille ne contient que des certificats de réalisation. */
const FILTRES: Readonly<Record<FamilleDocument, { libelle: string; aucun: string }>> = {
  devis: { libelle: "Devis", aucun: "Aucun devis" },
  conventions: { libelle: "Conventions", aucun: "Aucune convention" },
  factures: { libelle: "Factures", aucun: "Aucune facture" },
  attestations: { libelle: "Certificats de réalisation", aucun: "Aucun certificat de réalisation" },
  livrables: { libelle: "Livrables", aucun: "Aucun livrable" },
};

/** Liste tronquée : « aucun » ne vaut que pour ce qui a été lu. */
export const phraseVide = (aucun: string, tronque: boolean): string =>
  tronque
    ? `${aucun} parmi les ${MAX_AFFICHES} documents les plus récents.`
    : `${aucun} pour l’instant.`;

export const PHRASE_LIEN_ENVOYE =
  "Le lien de signature a été envoyé par e-mail à la personne désignée pour signer.";

/** Les pièces de session que ce rôle ouvre. Le Lecteur n'en voit aucune : la phrase ne lui est pas montrée. */
const PIECES_DU_ROLE: Readonly<Record<CadreEspace["role"], string>> = {
  responsable: "la convention, la facture ou les certificats",
  facturation: "la convention ou la facture",
  formation_rh: "la convention ou les certificats",
  lecteur: "la convention",
};

/** Vraie que la prestation soit à venir ou passée. Aucune date : rien n'en fixe une. */
export const phraseRemisAutrement = (role: CadreEspace["role"]): string =>
  `Certains documents de session, comme ${PIECES_DU_ROLE[role]}, vous sont remis par votre interlocuteur habituel.`;

export interface DocumentASigner {
  readonly cle: string;
  readonly titre: string;
  readonly prestation?: string;
  /** Un lien de signature encore valable existe. Sinon, l'écran ne dit pas qu'il a été envoyé. */
  readonly lienEnvoye: boolean;
  /** Emplacement : « Renvoyer le lien de signature » (lot ultérieur). Montré au Responsable seulement. */
  readonly actionRenvoi?: ReactNode;
}

export interface DocumentsProps {
  cadre: CadreEspace;
  aSigner?: readonly DocumentASigner[];
  /** Documents de la famille choisie, ou tous. */
  documents: readonly DocumentClient[];
  /** Familles visibles par le rôle, avec l'adresse de chaque filtre. */
  familles: ReadonlyArray<{ readonly famille: FamilleDocument; readonly href: string }>;
  /** `null` : toutes les familles. */
  filtre: FamilleDocument | null;
  /** Plus de documents que `MAX_AFFICHES` : le dire, et n'écrire aucun total. */
  tronque?: boolean;
  /** Des documents de session ne sont pas dans l'espace : le dire. */
  remisAutrement?: boolean;
  /** L'espace n'a encore aucun document, quel que soit le filtre. */
  aucunDocument?: boolean;
  /** Personne qui n'a plus accès. Montrée au Responsable seulement : lui seul voit qui a accès. */
  contactParti?: string;
  echecTelechargement?: { readonly reessayerHref: string };
  ressources?: Lien;
}

function ASigner({
  documents,
  responsable,
  ecrire,
  tronque,
}: {
  documents: readonly DocumentASigner[];
  responsable: boolean;
  ecrire: string;
  tronque: boolean;
}) {
  return (
    <section className="card asign" aria-labelledby="ec-a-signer">
      <h2 id="ec-a-signer">{tronque ? "À signer" : `À signer (${documents.length})`}</h2>
      {documents.map((d) => (
        <div key={d.cle} className="asign-d">
          <div className="row">
            <span className="pic">
              <Picto nom="pen" />
            </span>
            <div className="grow">
              <Etiquette ton="att" picto="pen">
                À signer
              </Etiquette>
              <h3>
                <TitreDocument titre={d.titre} />
              </h3>
              {d.prestation ? <p className="m">{d.prestation}</p> : null}
            </div>
          </div>
          <p className="who">
            {d.lienEnvoye ? (
              PHRASE_LIEN_ENVOYE
            ) : (
              <>
                Pour recevoir le lien de signature,{" "}
                <span className="nw">
                  <a className="lnk" href={ecrire}>
                    écrivez-nous
                  </a>
                  .
                </span>
              </>
            )}
          </p>
          {responsable && d.actionRenvoi ? <div className="fin">{d.actionRenvoi}</div> : null}
        </div>
      ))}
    </section>
  );
}

export function Documents({
  cadre,
  aSigner = [],
  documents,
  familles,
  filtre,
  tronque = false,
  remisAutrement = false,
  aucunDocument = false,
  contactParti,
  echecTelechargement,
  ressources,
}: DocumentsProps) {
  const responsable = cadre.role === "responsable";
  const phrase = phraseRemisAutrement(cadre.role);
  // Filtre « Conventions » vide parce que la pièce est retenue : « aucune » serait faux.
  const aLaPlaceDAucune = remisAutrement && filtre === "conventions" && documents.length === 0;
  const tous = cadre.liens.documents;
  const filtres = [
    { cle: "tous", libelle: "Tous", href: tous, actif: filtre === null },
    ...familles.map((f) => ({
      cle: f.famille,
      libelle: FILTRES[f.famille].libelle,
      href: f.href,
      actif: filtre === f.famille,
    })),
  ];
  return (
    <ChassisClient cadre={cadre} courant="documents">
      <header className="pt">
        <h1>
          Mes <em className="acc">documents</em>
        </h1>
        <p>Consultez et téléchargez vos documents.</p>
      </header>
      {echecTelechargement ? (
        <Bandeau ton="err" titre="Le téléchargement n’a pas abouti.">
          <p>
            <a className="lnk" href={echecTelechargement.reessayerHref}>
              Réessayer
            </a>
          </p>
        </Bandeau>
      ) : null}
      {contactParti && responsable ? (
        <Bandeau ton="neu" titre={`${contactParti} n’a plus accès.`}>
          <p>Ses signatures passées restent valables.</p>
        </Bandeau>
      ) : null}
      {familles.length === 0 ? (
        <div className="etat">
          <div className="ico">
            <Picto nom="shield" />
          </div>
          <h2 className="et-t">Votre rôle ne donne pas accès aux documents.</h2>
          <p className="et-l">{`Votre rôle\u00a0: ${LIBELLE_ROLE[cadre.role]}. Il donne accès aux prestations.`}</p>
          <div className="et-a">
            <LienAction lien={{ libelle: "Voir mes prestations", href: cadre.liens.accueil }} />
            <LienAction
              lien={{ libelle: "Nous écrire", href: cadre.liens.ecrire }}
              allure="texte"
            />
          </div>
        </div>
      ) : aucunDocument ? (
        <div className="etat">
          <div className="ico">
            <Picto nom="folder" />
          </div>
          <h2 className="et-t">Vos documents arrivent ici.</h2>
          <p className="et-l">
            Aucun document à afficher pour l’instant. Il en manque un&nbsp;? Écrivez-nous.
          </p>
          {remisAutrement ? <p className="et-l">{phrase}</p> : null}
          <div className="et-a">
            <LienAction
              lien={{ libelle: "Nous écrire", href: cadre.liens.ecrire, picto: "mail" }}
            />
          </div>
        </div>
      ) : (
        <div className="gcol">
          {aSigner.length > 0 ? (
            <div className="col-d">
              <ASigner
                documents={aSigner}
                responsable={responsable}
                ecrire={cadre.liens.ecrire}
                tronque={tronque}
              />
            </div>
          ) : null}
          <div className="cartes-liste">
            <nav aria-label="Afficher">
              <ul className="fil">
                {filtres.map((f) => (
                  <li key={f.cle}>
                    <a href={f.href} {...(f.actif ? { "aria-current": "true" as const } : {})}>
                      {f.actif ? <Picto nom="check" /> : null}
                      {f.libelle}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <h2 className="sr">Liste des documents</h2>
            {documents.length > 0 ? (
              <>
                <p className="nb">
                  {tronque
                    ? filtre
                      ? `Parmi les ${MAX_AFFICHES} documents les plus récents.`
                      : `Les ${MAX_AFFICHES} plus récents sont affichés.`
                    : `${documents.length} ${documents.length > 1 ? "documents" : "document"}`}
                </p>
                <ul className="docs">
                  {documents.map((d) => (
                    <LigneDocument key={d.cle} document={d} />
                  ))}
                </ul>
              </>
            ) : (
              <div className="vide">
                <p>
                  {aLaPlaceDAucune
                    ? phrase
                    : phraseVide(filtre ? FILTRES[filtre].aucun : "Aucun document", tronque)}
                </p>
                {filtre ? (
                  <a className="lnk" href={tous}>
                    Voir tous les documents
                  </a>
                ) : null}
              </div>
            )}
            {remisAutrement && !aLaPlaceDAucune ? <p className="ressources m">{phrase}</p> : null}
            <p className="ressources m">
              Un document manque&nbsp;?{" "}
              <a className="lnk" href={cadre.liens.ecrire}>
                Nous écrire
              </a>
            </p>
            {ressources ? (
              <p className="ressources">
                <LienAction lien={{ picto: "link", ...ressources }} allure="texte" />
              </p>
            ) : null}
          </div>
        </div>
      )}
    </ChassisClient>
  );
}

/** Retour du circuit de signature existant (lien reçu par e-mail). */
export function DocumentSigne({ cadre, texte }: { cadre: CadreEspace; texte: string }) {
  return (
    <ChassisClient cadre={cadre} courant="documents">
      <div className="etat ok">
        <div className="ico">
          <Picto nom="ok" />
        </div>
        <h1 className="et-t">C’est signé</h1>
        <p className="et-l">{texte}</p>
        <div className="et-a">
          <LienAction lien={{ libelle: "Revenir à mon espace", href: cadre.liens.accueil }} />
        </div>
      </div>
    </ChassisClient>
  );
}
