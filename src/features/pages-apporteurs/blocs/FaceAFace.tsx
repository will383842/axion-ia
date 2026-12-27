/** Les dessins du Comparatif : le duel du héros, et le tableau dont chaque ligne met les deux côtés face à face. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

export function Duel({ gauche, droite }: { gauche: string; droite: string }) {
  return (
    <div className="aa-b1-duel" aria-hidden="true">
      <div className="aa-b1-cote aa-b1-cote--a">
        <PictoTrait nom="boussole" classe="aa-b1-geante" />
        <p>{gauche}</p>
      </div>
      <span className="aa-b1-pivot">
        <PictoTrait nom="boucle" classe="aa-b1-grande-ic" />
      </span>
      <div className="aa-b1-cote aa-b1-cote--b">
        <PictoTrait nom="cible" classe="aa-b1-geante" />
        <p>{droite}</p>
      </div>
    </div>
  );
}

/**
 * Trois colonnes (critère, côté A, côté B) restent un tableau pour les moteurs et les lecteurs d'écran (rôles
 * explicites, la grille CSS les ferait perdre). Au téléphone, chaque ligne s'empile et porte le nom de son côté.
 */
export function FaceAFace({
  entetes,
  lignes,
}: {
  entetes: ReadonlyArray<string>;
  lignes: ReadonlyArray<ReadonlyArray<string>>;
}) {
  return (
    <table className="aa-b1-face" role="table">
      <thead role="rowgroup">
        <tr role="row">
          {entetes.map((e) => (
            <th key={e} scope="col" role="columnheader">
              {e}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {lignes.map((l) => (
          <tr key={l.join("|")} role="row">
            <th scope="row" role="rowheader">
              {l[0]}
            </th>
            {[1, 2].map((i) => (
              <td key={i} role="cell">
                <span className="aa-b1-qui" aria-hidden="true">
                  {entetes[i]}
                </span>
                {l[i]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
