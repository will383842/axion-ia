/** Les illustrations du gabarit « Question » : le dessin choisi par la page, ou la fiche de dictionnaire. */
import { HeroQuestion } from "../illustrations/HeroQuestion";

function Etiquettes({ mots }: { mots: ReadonlyArray<string> }) {
  if (mots.length === 0) return null;
  return (
    <ul className="aa-b1-etiquettes">
      {mots.slice(0, 4).map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
}

export function Enigme({ nom, mots }: { nom: string; mots: ReadonlyArray<string> }) {
  return (
    <div className="aa-b1-enigme" aria-hidden="true">
      <HeroQuestion nom={nom} />
      <Etiquettes mots={mots} />
    </div>
  );
}

export function Fiche({ terme, mots }: { terme: string; mots: ReadonlyArray<string> }) {
  return (
    <div className="aa-b1-fiche" aria-hidden="true">
      <p className="aa-b1-terme">{terme}</p>
      <span className="aa-b1-lignes" />
      <Etiquettes mots={mots} />
    </div>
  );
}
