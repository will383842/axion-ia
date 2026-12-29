// Les cartes de couleur d'un résumé : chaque carte porte UNE ligne du résumé du code, mot pour mot. Les lignes
// moins favorables sont réunies dans l'encadré pêche (maquettes jugées). Serveur.
import { Icone, type NomIcone } from "../icones";
import { enLigne } from "./en-ligne";

const FONDS = ["safran", "jaune", "peche", "vertdoux"] as const;
const ICONES: readonly NomIcone[] = ["compte", "coche", "fiche", "entreprises"];

export function CartesResume({ lignes }: { lignes: readonly string[] }) {
  return (
    <ul className="sb-cartes">
      {lignes.map((l, i) => (
        <li key={l} className="sb-bloc" data-fond={FONDS[i % FONDS.length]}>
          <span aria-hidden="true" className="sb-carte-rond">
            <Icone nom={ICONES[i % ICONES.length] ?? "fiche"} taille={22} />
          </span>
          <span>{enLigne(l)}</span>
        </li>
      ))}
    </ul>
  );
}

export function EncadreMoinsFavorable({
  titre,
  lignes,
}: {
  titre?: string;
  lignes: readonly string[];
}) {
  if (lignes.length === 0) return null;
  return (
    <section className="sb-bloc sb-moins" data-fond="pechevif">
      {titre ? <h2>{titre}</h2> : null}
      <ul>
        {lignes.map((l) => (
          <li key={l}>{enLigne(l)}</li>
        ))}
      </ul>
    </section>
  );
}
