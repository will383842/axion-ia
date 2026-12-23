/**
 * Visuel du questionnaire client v2027 : « la fiche de préparation », posée sur la table de réunion à côté des chiffres
 * de l'entreprise. Une seule fiche, cinq états (ouverte, reçue, déjà arrivée, lien invalide, envoi à refaire).
 * SVG en ligne, sans requête réseau ni JavaScript. Aucune couleur écrite ici : chaque forme porte une classe `qc-s-*`
 * dont la couleur est un jeton (`public/refonte/pages/questionnaire-client.css`). Décor : le titre de l'écran dit tout,
 * le dessin est masqué aux lecteurs d'écran.
 */

export type EtatFiche = "ouvert" | "merci" | "deja" | "invalide" | "erreur";

const LIGNES = [206, 246, 286] as const;

/** Coche dans la pastille d'une ligne de la fiche. */
function Coche({ y }: { y: number }) {
  return <path d={`M127 ${y}l5 5 9-10`} className="qc-s-trait-clair" />;
}

export function FicheVisuel({ etat, n }: { etat: EtatFiche; n?: number }) {
  const recu = etat === "merci" || etat === "deja";
  const cochees = recu ? 3 : etat === "erreur" ? 2 : 0;
  return (
    <svg
      className="qc-ill"
      viewBox="0 0 480 400"
      width="480"
      height="400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="480" height="400" className="qc-s-peche" />
      <circle cx="418" cy="66" r="44" className="qc-s-safran" />
      <path d="M0 318q120-34 240-10t240-18v110H0z" className="qc-s-sable" />

      {/* Le tableau de bord de l'entreprise : ce que l'échange prépare. */}
      <g transform="rotate(6 372 190)">
        <rect x="302" y="128" width="142" height="118" rx="16" className="qc-s-mocha" />
        <rect x="320" y="200" width="20" height="28" rx="5" className="qc-s-safran" />
        <rect x="350" y="182" width="20" height="46" rx="5" className="qc-s-mandarine" />
        <rect x="380" y="160" width="20" height="68" rx="5" className="qc-s-blanc" />
        <path d="M318 178l34-18 30-12 34-14" className="qc-s-trait-clair" />
        <path d="M404 132l14 0-2 13" className="qc-s-trait-clair" />
      </g>

      {/* Les deux bulles de l'échange à venir. */}
      <rect x="318" y="268" width="92" height="46" rx="18" className="qc-s-blanc" />
      <path d="M338 312l-10 20 30-20z" className="qc-s-blanc" />
      <rect x="334" y="284" width="44" height="8" rx="4" className="qc-s-sable-fonce" />
      <rect x="372" y="300" width="84" height="42" rx="17" className="qc-s-brique" />
      <path d="M436 340l12 18-32-18z" className="qc-s-brique" />
      <rect x="388" y="316" width="52" height="8" rx="4" className="qc-s-peche" />

      {/* La fiche. */}
      <g transform="rotate(-6 200 200)">
        <rect x="98" y="78" width="216" height="260" rx="18" className="qc-s-ombre" />
        <rect
          x="92"
          y="70"
          width="216"
          height="260"
          rx="18"
          className={etat === "invalide" ? "qc-s-fantome" : "qc-s-blanc"}
        />
        {[120, 150, 180, 210, 240, 270].map((x) => (
          <rect key={x} x={x} y="60" width="10" height="24" rx="5" className="qc-s-mocha" />
        ))}
        {etat === "invalide" ? (
          <g className="qc-s-trait-brique">
            <path d="M176 178l-22 22a22 22 0 0 0 31 31l10-10" />
            <path d="M224 166l22-22a22 22 0 0 0-31-31l-10 10" transform="translate(0 44)" />
            <path d="M150 150l-16-10M168 134l-6-18M250 262l16 10M232 278l6 18" />
          </g>
        ) : (
          <>
            {typeof n === "number" && n > 0 && n < 100 ? (
              <text x="118" y="172" className="qc-s-chiffre">
                {n}
              </text>
            ) : (
              <rect x="118" y="112" width="104" height="18" rx="9" className="qc-s-brique" />
            )}
            {typeof n !== "number" ? (
              <rect x="118" y="142" width="150" height="12" rx="6" className="qc-s-sable-fonce" />
            ) : null}
            {LIGNES.map((y, i) => (
              <g key={y}>
                <circle
                  cx="134"
                  cy={y}
                  r="13"
                  className={i < cochees ? "qc-s-vert" : "qc-s-sable-fonce"}
                />
                {i < cochees ? <Coche y={y} /> : null}
                <rect
                  x="158"
                  y={y - 6}
                  width={i === 1 ? 96 : 124}
                  height="12"
                  rx="6"
                  className={i < cochees ? "qc-s-sable-fonce" : "qc-s-sable"}
                />
              </g>
            ))}
          </>
        )}
      </g>

      {/* Le stylo, posé en travers. */}
      {etat === "ouvert" || etat === "erreur" ? (
        <g transform="rotate(-38 286 300)">
          <rect x="226" y="292" width="112" height="16" rx="8" className="qc-s-mocha" />
          <path d="M226 292l-22 8 22 8z" className="qc-s-safran" />
          <rect x="310" y="292" width="10" height="16" className="qc-s-brique" />
        </g>
      ) : null}

      {/* Le tampon : reçu, ou gardé sur l'appareil. */}
      {recu ? (
        <g transform="rotate(-14 256 262)">
          <circle cx="256" cy="262" r="50" className="qc-s-vert" />
          <circle cx="256" cy="262" r="41" className="qc-s-anneau" />
          <path d="M234 262l15 15 28-31" className="qc-s-trait-epais" />
        </g>
      ) : null}
      {etat === "erreur" ? (
        <g transform="rotate(10 258 150)">
          <circle cx="262" cy="130" r="34" className="qc-s-brique" />
          <path
            d="M262 112a18 18 0 1 0 17 12M262 112l-9-8M262 112l-8 9"
            className="qc-s-trait-clair"
          />
        </g>
      ) : null}
    </svg>
  );
}
