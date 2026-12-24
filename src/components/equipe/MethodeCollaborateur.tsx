import { SectionFiche } from "./visuels/SectionFiche";
import type { EtapeFrise } from "./visuels/FriseEtapes";
import type { EnteteProp } from "./BlocsTransformation";
import { Ill } from "./SectionPersonne";

const ILLS = ["ill-env", "ill-agenda", "ill-poignee", "ill-mesure", "ill-integrer"] as const;

/**
 * Méthode (maquette v4, « Comment se passe… ») : cartes colorées numérotées 01 02 03 sur fond
 * sombre, une liste ordonnée avec un `h3` par étape.
 */
export function MethodeCollaborateur({
  donnees,
  entete,
  id = "methode",
}: {
  donnees: { titre: string; etapes: ReadonlyArray<EtapeFrise>; conclusion?: string | undefined };
  entete?: EnteteProp;
  id?: string;
}) {
  return (
    <SectionFiche
      id={id}
      ton="fonce"
      entete={entete ?? { surTitre: "Méthode", question: donnees.titre }}
    >
      <div className="fil">
        <ol className={donnees.etapes.length > 3 ? "etapes etapes-n" : "etapes"}>
          {donnees.etapes.map((e, i) => (
            <li key={e.numero + e.titre} className={`et e${(i % 3) + 1} rv`}>
              <span className="gnum" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="ico">
                <Ill id={ILLS[i % ILLS.length] ?? "ill-env"} taille={96} classe="" />
              </span>
              {e.moment ? <span className="qui">{e.moment}</span> : null}
              <h3>{e.titre}</h3>
              <p>{e.texte}</p>
              {e.puces && e.puces.length > 0 ? (
                <ul className="puces">
                  {e.puces.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              ) : null}
              {e.obtenu ? <p className="obtenu">{e.obtenu}</p> : null}
            </li>
          ))}
        </ol>
      </div>
      {donnees.conclusion ? <p className="chap concl">{donnees.conclusion}</p> : null}
    </SectionFiche>
  );
}
