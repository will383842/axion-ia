/**
 * « Vous connaissez un dirigeant ? » : une carte par nombre de Journées IA payées, le montant calculé en très grand.
 * La condition (payée par le client) est dans la carte, jamais en note. Les deux commissions ne s'additionnent pas.
 */
import { euros, type ChiffresPages } from "../chiffres";
import { debutPalierTaux, mentionPaliers, textePalier } from "../formules";

const VISAGES = 10;

function Carnet({ nombre }: { nombre: number }) {
  return (
    <svg className="aa-pal-d" viewBox="0 0 260 104" aria-hidden="true" focusable="false">
      {Array.from({ length: VISAGES }, (_, i) => (
        <g
          key={i}
          className={i < nombre ? "aa-pal-oui" : "aa-pal-non"}
          transform={`translate(${26 + (i % 5) * 52} ${i < 5 ? 4 : 56})`}
        >
          <circle cx="0" cy="12" r="9" />
          <path d="M-17 42c0-11 7-18 17-18s17 7 17 18z" />
        </g>
      ))}
    </svg>
  );
}

export function Paliers({
  paliers,
  c,
}: {
  paliers: ReadonlyArray<{ question: string; nombre: number }>;
  c: ChiffresPages;
}) {
  if (!c.affiches) return null;
  return (
    <div className="aa-pal">
      <ul className="aa-pal-g">
        {paliers.map((p) => (
          <li key={p.nombre}>
            <h3>{p.question}</h3>
            <Carnet nombre={p.nombre} />
            <p>
              <b>{euros(p.nombre * c.commissionEur)}&nbsp;HT</b>{" "}
              <span>{textePalier(p.nombre)}</span>
            </p>
          </li>
        ))}
      </ul>
      <p className="aa-pal-plus">
        <b>{debutPalierTaux(c)}</b> <span>{mentionPaliers()}</span>
      </p>
    </div>
  );
}
