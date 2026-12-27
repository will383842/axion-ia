/** Titre avec, au plus, un mot entier en italique de couleur (charte § 7). */
export function Titre({
  niveau,
  texte,
  accent,
  id,
}: {
  niveau: 1 | 2;
  texte: string;
  accent?: string | undefined;
  id?: string | undefined;
}) {
  const Balise = niveau === 1 ? "h1" : "h2";
  const i = accent ? texte.indexOf(accent) : -1;
  return (
    <Balise id={id} className={`aa-h${niveau}`}>
      {i < 0 || !accent ? (
        texte
      ) : (
        <>
          {texte.slice(0, i)}
          <em className="aa-acc">{accent}</em>
          {texte.slice(i + accent.length)}
        </>
      )}
    </Balise>
  );
}
