import { Etiquette } from "./Elements";
import { Picto, type NomPicto } from "./Pictos";
import type { PrestationResumee, StatutPrestation, TypePrestation } from "./types";

const PICTO_TYPE: Readonly<Record<TypePrestation, NomPicto>> = {
  journee_ia: "cal",
  formation: "formation",
  audit: "audit",
  coaching: "parole",
  integration_automatisation: "rouage",
  site_internet: "web",
  conference: "parole",
  autre: "folder",
};

/** Une couleur par famille d'offre (bandeau des cartes, puce de la barre). Décor : le libellé dit tout. */
export const TEINTE_TYPE: Readonly<Record<TypePrestation, string>> = {
  journee_ia: "t-or",
  audit: "t-or",
  formation: "t-prune",
  conference: "t-prune",
  integration_automatisation: "t-vert",
  site_internet: "t-vert",
  coaching: "t-peche",
  autre: "t-sable",
};

export const pictoDuType = (type: TypePrestation): NomPicto => PICTO_TYPE[type];

export function EtiquetteStatut({ statut }: { statut: StatutPrestation }) {
  if (statut === "a_faire") {
    return (
      <Etiquette ton="att" picto="clock">
        À faire
      </Etiquette>
    );
  }
  if (statut === "a_venir") {
    return (
      <Etiquette ton="neu" picto="cal">
        À venir
      </Etiquette>
    );
  }
  if (statut === "terminee") {
    return (
      <Etiquette ton="ok" picto="ok">
        Terminée
      </Etiquette>
    );
  }
  return (
    <Etiquette ton="enc" picto="refresh">
      En cours
    </Etiquette>
  );
}

/** Une barre par étape : pleine si faite, hachurée pour l'étape en cours. Le texte à côté dit la même chose. */
function Barre({ rang, total, finie }: { rang: number; total: number; finie: boolean }) {
  return (
    <span className="seg-e" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={finie || i + 1 < rang ? "f" : i + 1 === rang ? "c" : ""} />
      ))}
    </span>
  );
}

export function CartePrestation({ prestation: p }: { prestation: PrestationResumee }) {
  const etape = p.type === "coaching" ? undefined : p.etape;
  return (
    <article className="card pc">
      <div className="pc-h" aria-hidden="true">
        <Picto nom={PICTO_TYPE[p.type]} />
      </div>
      <div className="pc-c">
        <h3>
          <a href={p.href}>{p.libelle}</a>
        </h3>
        {p.numero ? <p className="num ref">{`N°\u00a0${p.numero}`}</p> : null}
        {etape ? (
          <p className="mf">
            <Barre rang={etape.rang} total={etape.total} finie={p.statut === "terminee"} />
            <span>{`Étape ${etape.rang} sur ${etape.total} · ${etape.nom}`}</span>
          </p>
        ) : null}
        <EtiquetteStatut statut={p.statut} />
      </div>
    </article>
  );
}
