/** « devient-il », « a-t-il », « qu'est-ce », « au-delà », « Axion-IA.com », « Journée IA » : jamais coupés en fin de ligne. */
const INVERSION =
  /(\S*-(?:IA\.com|je|tu|il|elle|on|nous|vous|ils|elles|ce|delà)(?![\p{L}-])[^\s]*|(?:La )?Journée IA)/iu;

export function insecable(texte: string) {
  return texte.split(INVERSION).map((bout, i) =>
    i % 2 === 1 ? (
      <span key={i} className="aa-insecable">
        {bout}
      </span>
    ) : (
      bout
    ),
  );
}

/** Trait de feutre D1 de la charte : sous un seul mot, le dernier du passage en couleur du H1. */
function souligne(accent: string) {
  const debut = accent.lastIndexOf(" ") + 1;
  return (
    <>
      {accent.slice(0, debut)}
      <span className="aa-trait">{insecable(accent.slice(debut))}</span>
    </>
  );
}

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
        insecable(texte)
      ) : (
        <>
          {insecable(texte.slice(0, i))}
          <em className="aa-acc">{niveau === 1 ? souligne(accent) : insecable(accent)}</em>
          {insecable(texte.slice(i + accent.length))}
        </>
      )}
    </Balise>
  );
}
