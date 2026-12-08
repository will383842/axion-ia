import { iconeDe } from "./icones";

const CARTES = ["n1", "n2", "n3"] as const;

/**
 * Chiffres clés : grandes cartes colorées (maquette v4, `.nums`) ; ce n'est pas une section.
 * Moins de deux chiffres : rien (jamais un chiffre isolé ni inventé). Le chiffre est dans le HTML
 * avant son libellé et passe au-dessus par l'ordre CSS (colonne inversée).
 */
export function ChiffresCles({
  chiffres,
}: {
  chiffres: ReadonlyArray<{ valeur: string; libelle: string; icone?: string }>;
}) {
  if (chiffres.length < 2) return null;
  return (
    <ul
      role="list"
      aria-label="Chiffres clés"
      className={`nums${chiffres.length >= 4 ? "nums4" : ""}`}
    >
      {chiffres.map((c, i) => {
        const Icone = iconeDe(c.icone);
        return (
          <li key={c.valeur + c.libelle} className={`${CARTES[i % CARTES.length]} rv`}>
            <span className="nl">{c.libelle}</span>
            <span className="nv">
              <Icone aria-hidden="true" focusable="false" className="nums-ico" />
              {c.valeur}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
