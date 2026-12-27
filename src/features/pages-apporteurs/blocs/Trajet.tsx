/** Les dessins du Guide : itinéraire du héros, étapes en escalier, deux voies. HTML et CSS seuls. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

interface Etape {
  titre: string;
  texte: string;
}

/** Décor du héros : les titres des étapes, repris de la frise de la page, sur un chemin en zigzag. */
export function Itineraire({
  etapes,
  mots,
}: {
  etapes: ReadonlyArray<Etape>;
  mots: ReadonlyArray<string>;
}) {
  const stations = mots.length > 0 ? mots : etapes.map((e) => e.titre);
  return (
    <div className="aa-b1-iti" aria-hidden="true">
      <span className="aa-b1-tache" />
      <ol>
        {stations.slice(0, 5).map((s, i) => (
          <li key={s}>
            <b>{i + 1}</b>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <span className="aa-b1-arrivee">
        <PictoTrait nom="drapeau" classe="aa-b1-grande-ic" />
      </span>
    </div>
  );
}

export function Escalier({ etapes }: { etapes: ReadonlyArray<Etape> }) {
  return (
    <ol className="aa-b1-escalier">
      {etapes.map((e, i) => (
        <li key={e.titre}>
          <span className="aa-b1-num" aria-hidden="true">
            {i + 1}
          </span>
          <h3 className="aa-h3">{e.titre}</h3>
          <p>{e.texte}</p>
        </li>
      ))}
    </ol>
  );
}

/** Deux voies parallèles ; la première est la vôtre, la seconde celle de l'équipe. */
export function Voies({
  colonnes,
}: {
  colonnes: ReadonlyArray<{ titre: string; points: ReadonlyArray<string> }>;
}) {
  return (
    <div className="aa-b1-voies">
      {colonnes.map((c, i) => (
        <div key={c.titre} className="aa-b1-voie">
          <span className="aa-b1-sceau" aria-hidden="true">
            <PictoTrait nom={i === 0 ? "porteVoix" : "equipe"} classe="aa-b1-grande-ic" />
          </span>
          <h3 className="aa-h3">{c.titre}</h3>
          <ul>
            {c.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
