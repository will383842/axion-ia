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

function Points({ rang, total, finie }: { rang: number; total: number; finie: boolean }) {
  return (
    <span className="pts" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => {
        const faite = finie || i + 1 < rang;
        return (
          <span key={i} className={`d ${faite ? "f" : i + 1 === rang ? "c" : ""}`}>
            {faite ? <Picto nom="check" /> : null}
          </span>
        );
      })}
    </span>
  );
}

export function CartePrestation({ prestation: p }: { prestation: PrestationResumee }) {
  const etape = p.type === "coaching" ? undefined : p.etape;
  return (
    <article className="card pc">
      <div className="row">
        <span className="pic">
          <Picto nom={PICTO_TYPE[p.type]} />
        </span>
        <div className="grow">
          <h3>
            <a href={p.href}>{p.libelle}</a>
          </h3>
          {p.numero ? <p className="num ref">{`N°\u00a0${p.numero}`}</p> : null}
          <EtiquetteStatut statut={p.statut} />
          {etape ? (
            <p className="mf">
              <Points rang={etape.rang} total={etape.total} finie={p.statut === "terminee"} />
              <span>{`Étape ${etape.rang} sur ${etape.total} · ${etape.nom}`}</span>
            </p>
          ) : null}
        </div>
        <span className="chev">
          <Picto nom="chev" />
        </span>
      </div>
    </article>
  );
}
