/**
 * Pictogrammes au trait et affiche dessinée de « Ils parlent de nous » (tracés de la maquette 32).
 * Décor : `aria-hidden`, aucun fichier d'image, aucune couleur ici (jetons dans la feuille de la page).
 */
const TRACES = {
  tout: [
    "M5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4A1.5 1.5 0 0 1 5.5 4Z",
    "M14.5 4h4A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13 9.5v-4A1.5 1.5 0 0 1 14.5 4Z",
    "M5.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4A1.5 1.5 0 0 1 5.5 13Z",
    "M14.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5Z",
  ],
  presse: ["M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h3"],
  videos: [
    "M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z",
    "m10 9.5 5 2.5-5 2.5z",
  ],
  podcasts: [
    "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z",
    "M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6",
  ],
  sites: [
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    "M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
  ],
  sortie: ["M7 17 17 7M9 7h8v8"],
  lecture: ["M7 4.5v15L20 12z"],
  bouclier: ["M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z", "m9 12 2.2 2.2L15.5 10"],
  citation: [
    "M5 17c0-5 1-8 4-10M13 17c0-5 1-8 4-10",
    "M7.5 17a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM15.5 17a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z",
  ],
  lien: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom }: { nom: NomIcone }) {
  const plein = nom === "lecture";
  return (
    <svg
      viewBox="0 0 24 24"
      fill={plein ? "currentColor" : "none"}
      stroke={plein ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * Affiche d'une vidéo ou d'un podcast : fond dessiné, disque de lecture, durée. Une vignette n'est montrée que si elle
 * est servie par notre site (cf. `vignetteLocale`) : aucun chargement de tiers avant le clic.
 */
export function Affiche({
  podcast,
  duree,
  vignette,
}: {
  podcast: boolean;
  duree: string | null;
  vignette: string | null;
}) {
  return (
    <>
      {vignette ? (
        // eslint-disable-next-line @next/next/no-img-element -- vignette servie par notre site
        <img src={vignette} alt="" width={480} height={270} loading="lazy" decoding="async" />
      ) : (
        <svg
          className="ip-fond"
          viewBox="0 0 320 180"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <circle className="ip-c1" cx="270" cy="30" r="90" />
          <circle className="ip-c2" cx="270" cy="30" r="60" />
          <path className="ip-vague" d="M0 150c60-30 120 10 180-12s100-10 140-30V180H0z" />
        </svg>
      )}
      <span className={podcast ? "ip-play ip-play--micro" : "ip-play"}>
        <Icone nom={podcast ? "podcasts" : "lecture"} />
      </span>
      {duree ? <span className="ip-dur">{duree}</span> : null}
    </>
  );
}
