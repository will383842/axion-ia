/**
 * « Mes documents » : ce qui attend une signature, les filtres, la liste. On ne signe PAS ici : le lien de signature
 * part par e-mail au signataire désigné (ADR 0086) ; l'espace le dit, et peut en redemander l'envoi.
 */
import type { ReactNode } from "react";

import { ChassisClient } from "./ChassisClient";
import { Bandeau, Etiquette, LienAction } from "./Elements";
import { LigneDocument } from "./LigneDocument";
import { Picto } from "./Pictos";
import type { CadreEspace, DocumentClient, FamilleDocument, Lien } from "./types";

const FILTRES: Readonly<Record<FamilleDocument, { libelle: string; vide: string }>> = {
  devis: { libelle: "Devis", vide: "Aucun devis pour l’instant." },
  conventions: { libelle: "Conventions", vide: "Aucune convention pour l’instant." },
  factures: { libelle: "Factures", vide: "Aucune facture pour l’instant." },
  attestations: { libelle: "Attestations", vide: "Aucune attestation pour l’instant." },
  livrables: { libelle: "Livrables", vide: "Aucun livrable pour l’instant." },
};

export interface DocumentASigner {
  readonly cle: string;
  readonly titre: string;
  readonly prestation: string;
  readonly signataire: string;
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
}: {
  documents: readonly DocumentASigner[];
  responsable: boolean;
}) {
  return (
    <section className="card asign" aria-labelledby="ec-a-signer">
      <h2 id="ec-a-signer">{`À signer (${documents.length})`}</h2>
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
              <h3>{d.titre}</h3>
              <p className="m">{d.prestation}</p>
            </div>
          </div>
          <p className="who">
            {responsable ? (
              <>
                <b>Signataire</b>
                {`\u00a0: ${d.signataire}`}
                <br />
                Le lien de signature lui est envoyé par e-mail.
              </>
            ) : (
              "Le lien de signature est envoyé par e-mail au signataire désigné."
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
  aucunDocument = false,
  contactParti,
  echecTelechargement,
  ressources,
}: DocumentsProps) {
  const responsable = cadre.role === "responsable";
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
          Mes <em>documents</em>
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
      {aucunDocument ? (
        <div className="etat">
          <div className="ico">
            <Picto nom="folder" />
          </div>
          <h2 className="et-t">Vos documents arrivent ici.</h2>
          <p className="et-l">Le devis d’abord, puis les documents de chaque prestation.</p>
        </div>
      ) : (
        <div className="gcol">
          {aSigner.length > 0 ? (
            <div className="col-d">
              <ASigner documents={aSigner} responsable={responsable} />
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
                  {`${documents.length} ${documents.length > 1 ? "documents" : "document"}`}
                </p>
                <ul className="docs">
                  {documents.map((d) => (
                    <LigneDocument key={d.cle} document={d} />
                  ))}
                </ul>
              </>
            ) : (
              <div className="vide">
                <p>{filtre ? FILTRES[filtre].vide : "Aucun document pour l’instant."}</p>
                {filtre ? (
                  <a className="lnk" href={tous}>
                    Voir tous les documents
                  </a>
                ) : null}
              </div>
            )}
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
