/** « L'ambiance » : trois façons de travailler ensemble. Les titres sont communs, chaque texte est propre à la page. */
import { TITRES_AMBIANCE } from "../apercus/mots";
import { PetitDuo } from "../illustrations/SceneHumaine";
import type { PageApporteur } from "../types";
import { Titre } from "./Titre";

const SCENES = [
  ["parler", "table"],
  ["avancer", "flyer"],
  ["simples", "main"],
] as const;

export function Ambiance({ page }: { page: PageApporteur }) {
  const a = page.ambiance;
  if (!a) return null;
  return (
    <section className="aa-sec aa-amb" aria-labelledby="ambiance-titre">
      <div className="p27-in">
        <Titre niveau={2} id="ambiance-titre" texte={a.intertitre} accent={a.accent} />
        <ul className="aa-amb-g">
          {SCENES.map(([champ, pose]) => (
            <li key={champ}>
              <PetitDuo slug={page.slug} pose={pose} />
              <h3>{TITRES_AMBIANCE[champ]}</h3>
              <p>{a[champ]}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
