import { Etiquette } from "./Elements";
import { Picto, type NomPicto } from "./Pictos";
import type { DocumentClient, EtatDocument, FamilleDocument } from "./types";

const ETATS: Readonly<
  Record<EtatDocument, { ton: "ok" | "att" | "neu"; picto: NomPicto; libelle: string }>
> = {
  a_signer: { ton: "att", picto: "pen", libelle: "À signer" },
  signe: { ton: "ok", picto: "ok", libelle: "Signé" },
  signee: { ton: "ok", picto: "ok", libelle: "Signée" },
  a_regler: { ton: "att", picto: "clock", libelle: "À régler" },
  reglee: { ton: "ok", picto: "ok", libelle: "Réglée" },
  nouveau: { ton: "neu", picto: "info", libelle: "Nouveau" },
  facture_opco: { ton: "neu", picto: "info", libelle: "Facturé à l’OPCO" },
};

const PICTO_FAMILLE: Readonly<Record<FamilleDocument, NomPicto>> = {
  devis: "doc",
  conventions: "pen",
  factures: "doc",
  attestations: "ok",
  livrables: "folder",
};

export function EtiquetteDocument({ document: d }: { document: DocumentClient }) {
  if (d.remplaceePar) {
    return (
      <Etiquette ton="neu" picto="info">
        Pièce annulée
      </Etiquette>
    );
  }
  if (!d.etat) return null;
  const e = ETATS[d.etat];
  return (
    <Etiquette ton={e.ton} picto={e.picto}>
      {e.libelle}
    </Etiquette>
  );
}

/** Accordé avec « pièce » : juste pour un devis comme pour une facture. */
export function MentionRemplacement({ document: d }: { document: DocumentClient }) {
  if (!d.remplaceePar) return null;
  return <span className="sub">{`Remplacée par N°\u00a0${d.remplaceePar}`}</span>;
}

export function LigneDocument({ document: d }: { document: DocumentClient }) {
  const contexte = [d.prestation, d.date].filter(Boolean).join(" · ");
  const titre = d.remplaceePar ? <s>{d.titre}</s> : d.titre;
  return (
    <li className="doc">
      <span className="pic sd">
        <Picto nom={d.picto ?? PICTO_FAMILLE[d.famille]} />
      </span>
      <div className="grow">
        {d.hrefLecture ? (
          <a className="tl" href={d.hrefLecture}>
            {titre}
          </a>
        ) : (
          <span className="tl">{titre}</span>
        )}
        {contexte ? <span className="sub">{contexte}</span> : null}
        <EtiquetteDocument document={d} />
        <MentionRemplacement document={d} />
        {d.signature ? <span className="sub">{d.signature}</span> : null}
      </div>
      {d.hrefTelechargement ? (
        <a
          className="dlb"
          href={d.hrefTelechargement}
          aria-label={`Télécharger ${d.titreAvecArticle}, PDF`}
        >
          <Picto nom="dl" />
        </a>
      ) : null}
    </li>
  );
}
