/** « L'ambiance » : trois façons de travailler ensemble. Les titres sont communs, chaque texte est propre à la page. */
import { NOMBRE_DE_PERSONNAGES, Personnage } from "../apercus/Personnage";
import { TITRES_AMBIANCE } from "../apercus/mots";
import type { PageApporteur } from "../types";
import { Titre } from "./Titre";

/** Un point de départ stable par page. Pages « retraite » : les deux personnages aux cheveux gris d'abord. */
export function depart(slug: string): number {
  if (slug.includes("retrait")) return 2;
  return [...slug].reduce((n, x) => n + x.charCodeAt(0), 0) % NOMBRE_DE_PERSONNAGES;
}

export function Ambiance({ page }: { page: PageApporteur }) {
  const a = page.ambiance;
  if (!a) return null;
  const debut = depart(page.slug);
  return (
    <section className="aa-sec aa-amb" aria-labelledby="ambiance-titre">
      <div className="p27-in">
        <Titre niveau={2} id="ambiance-titre" texte={a.intertitre} accent={a.accent} />
        <ul className="aa-amb-g">
          {(["parler", "avancer", "simples"] as const).map((champ, i) => (
            <li key={champ}>
              <Personnage rang={debut + i} />
              <h3>{TITRES_AMBIANCE[champ]}</h3>
              <p>{a[champ]}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
