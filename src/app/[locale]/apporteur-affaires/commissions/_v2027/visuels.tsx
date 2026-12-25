/**
 * Visuels de la page « grille réservée » : un registre dont les lignes sont masquées, fermé par un cachet à cadenas,
 * et le chemin de la clé. AUCUN chiffre, aucun pourcentage, aucun montant : seulement des barres. Décor, `aria-hidden`.
 */

/** Le registre masqué : en-tête, six lignes de barres, cachet à cadenas à cheval sur le bord. */
export function RegistreSousCle() {
  const lignes = [0, 1, 2, 3, 4, 5];
  return (
    <div className="acm-registre" aria-hidden="true">
      <span className="acm-plaque" />
      <div className="acm-feuille">
        <div className="acm-onglets">
          <i />
          <i />
          <i />
        </div>
        <div className="acm-entete">
          <b />
          <b />
          <b />
        </div>
        {lignes.map((n) => (
          <div key={n} className="acm-ligne">
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
      <span className="acm-cachet">
        <svg viewBox="0 0 64 64" focusable="false">
          <path className="acm-anse" d="M21 29v-8a11 11 0 0 1 22 0v8" />
          <rect className="acm-corps" x="14" y="28" width="36" height="26" rx="7" />
          <circle className="acm-trou" cx="32" cy="39" r="3.6" />
          <path className="acm-trou-t" d="M32 41v6" />
        </svg>
      </span>
    </div>
  );
}

function Picto({ nom }: { nom: "courrier" | "lien" | "grille" }) {
  return (
    <svg className="acm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {nom === "courrier" ? (
        <>
          <rect x="6" y="11" width="36" height="26" rx="6" />
          <path d="M8 15l16 12 16-12" />
        </>
      ) : null}
      {nom === "lien" ? (
        <>
          <circle cx="17" cy="24" r="8" />
          <path d="M25 24h17M35 24v7M41 24v5" />
        </>
      ) : null}
      {nom === "grille" ? (
        <>
          <rect x="8" y="8" width="32" height="32" rx="6" />
          <path d="M8 19h32M8 29h32M20 19v21" />
        </>
      ) : null}
    </svg>
  );
}

/** Le chemin de la clé : trois haltes reliées par une trajectoire en pointillés (libellés de mise en scène, sans chiffre). */
export const HALTES = [
  { nom: "courrier", libelle: "Notre e-mail" },
  { nom: "lien", libelle: "Votre lien personnel" },
  { nom: "grille", libelle: "La grille s'ouvre" },
] as const;

export function CheminDeLaCle() {
  return (
    <ol className="acm-chemin">
      {HALTES.map((h) => (
        <li key={h.nom}>
          <span className="acm-halte">
            <Picto nom={h.nom} />
          </span>
          <b>{h.libelle}</b>
        </li>
      ))}
    </ol>
  );
}
