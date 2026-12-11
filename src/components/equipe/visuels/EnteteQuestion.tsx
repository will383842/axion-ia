import { avecMarque } from "../marque";

/**
 * En-tête de section : sur-titre, H2 formulé en question, réponse directe.
 * La réponse porte `data-reponse-section` (et PAS `data-answer` : seul le héros est `speakable`).
 * Le `id` fournit l'ancre ; le H2 a l'id `${id}-titre` (cible de `aria-labelledby`).
 * Habillage v4 : gros titre sur fond coloré (`h2` de `.fv4`), réponse en chapeau (`.chap`).
 */
export function EnteteQuestion({
  id,
  surTitre,
  question,
  reponse,
}: {
  id: string;
  surTitre: string;
  question: string;
  reponse?: string;
  ton?: "clair" | "fonce";
}) {
  return (
    <div className="ent">
      {surTitre ? <p className="sur sr">{surTitre}</p> : null}
      <h2 id={`${id}-titre`}>{avecMarque(question)}</h2>
      {reponse ? (
        <p data-reponse-section="" className="chap">
          {avecMarque(reponse)}
        </p>
      ) : null}
    </div>
  );
}
