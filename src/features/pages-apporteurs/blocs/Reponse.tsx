/** Les illustrations du gabarit « Question » : le grand point d'interrogation, ou la fiche de dictionnaire. */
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

export function Enigme({ mots }: { mots: ReadonlyArray<string> }) {
  return (
    <div className="aa-b1-enigme" aria-hidden="true">
      <svg viewBox="0 0 320 320" className="aa-b1-dessin">
        <circle cx="160" cy="160" r="150" className="aa-b1-d-fond" />
        <circle cx="250" cy="70" r="34" className="aa-b1-d-safran" />
        <path
          d="M112 124c0-30 22-52 52-52s50 20 50 46c0 40-52 40-52 78v8"
          className="aa-b1-d-trait"
        />
        <circle cx="162" cy="246" r="16" className="aa-b1-d-point" />
      </svg>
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
