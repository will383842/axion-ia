/** Quatre repères en très grand, sous le héros de chaque page. */
import type { ChiffresPages } from "../chiffres";
import { mentionReperes, reperes } from "../formules";

export function Reperes({ c }: { c: ChiffresPages }) {
  return (
    <div className="aa-reperes">
      <div className="p27-in">
        <ul className="aa-reperes-g">
          {reperes(c).map((r) => (
            <li key={r.texte}>
              <b>{r.fort}</b> <span>{r.texte}</span>
            </li>
          ))}
        </ul>
        <p className="aa-reperes-m">{mentionReperes(c)}</p>
      </div>
    </div>
  );
}
