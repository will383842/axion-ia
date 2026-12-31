/**
 * « Mes documents » v2027 (maquette-espace-ressources) : les MÊMES données que la page actuelle (documents du
 * périmètre de la personne connectée, déjà filtrés par `listDocumentsForRecipientEmail`), regroupées par prestation.
 * Les liens de téléchargement sont ceux de `buildRessourceDownloadHref` (route serveur qui contrôle l'accès).
 * SERVEUR seulement ; le bouton de déconnexion est le composant client existant.
 */
import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { SceneUsage } from "@/components/pages-2027/usage/ScenesUsage";
import { Icone } from "@/components/espace-ressources/v2027/Icone";
import { RessourcesLogoutButton } from "@/components/espace-ressources/RessourcesLogoutButton";
import { buildRessourceDownloadHref } from "@/server/ressources/routes";
import type { RecipientDocument } from "@/server/ressources/queries";

import { LIBELLE_FAMILLE, TEXTES_DOCUMENTS } from "./contenu-2027";

export function MesDocuments2027({
  documents,
  personne,
  avecMesRessources = false,
}: {
  documents: RecipientDocument[];
  personne: string;
  /** Vrai si la personne a aussi une session de la console, seule à ouvrir « Mes ressources ». */
  avecMesRessources?: boolean;
}) {
  const groupes = new Map<string, { label: string; famille: string; docs: RecipientDocument[] }>();
  for (const d of documents) {
    const g = groupes.get(d.interventionSlug) ?? {
      label: d.interventionLabel,
      famille: d.famille,
      docs: [],
    };
    g.docs.push(d);
    groupes.set(d.interventionSlug, g);
  }

  return (
    <Chassis
      barre
      cle="espace-ressources"
      libelle="Espace ressources"
      courant="documents"
      avecMesRessources={avecMesRessources}
      personne={personne}
      deconnexion={<RessourcesLogoutButton v2027 />}
      pied="long"
      feuillesEnPlus={["ressources-attestation"]}
    >
      <header className="pt us-tete">
        <div className="us-tete-tx">
          <h1>
            Mes <em>documents</em>
          </h1>
          {documents.length > 0 ? <p>{TEXTES_DOCUMENTS.phrase}</p> : null}
        </div>
        <SceneUsage nom="ressources" classe="us-scene us-scene--tete" />
      </header>
      {documents.length === 0 ? (
        <section className="etat neu">
          <span className="ico">
            <Icone nom="folder" />
          </span>
          <h2 className="et-t">{TEXTES_DOCUMENTS.videTitre}</h2>
          <p className="et-l">{TEXTES_DOCUMENTS.videLigne}</p>
        </section>
      ) : (
        Array.from(groupes.entries()).map(([slug, g]) => (
          <section className="card" key={slug} aria-label={g.label}>
            <h2>{g.label}</h2>
            <p className="m">{LIBELLE_FAMILLE[g.famille] ?? g.famille}</p>
            <ul className="lst-r" style={{ marginTop: 8 }}>
              {g.docs.map((d) => (
                <li key={d.documentId}>
                  <div className="grow">
                    <b>{d.titre}</b>
                    <span className="mono">
                      {d.hasPdf ? "PDF · " : ""}version {d.version}
                    </span>
                    {d.changeNote ? <span>{d.changeNote}</span> : null}
                  </div>
                  <div className="acts">
                    {d.hasPdf ? (
                      <a
                        className="lnk"
                        href={buildRessourceDownloadHref(d.versionId, "pdf")}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icone nom="dl" />
                        Télécharger
                      </a>
                    ) : null}
                    {d.hasSource ? (
                      <a
                        className="lnk"
                        href={buildRessourceDownloadHref(d.versionId, "source")}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icone nom="dl" />
                        Source{d.sourceFormat ? ` (${d.sourceFormat})` : ""}
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </Chassis>
  );
}
