// Gabarit de l'image de partage du fondateur (voir route.tsx). Fichier à part : une route Next
// n'a le droit d'exporter que ses méthodes et sa configuration.
import { FOUNDER } from "@/lib/brand";

/** Phrase sous la pastille : un seul endroit à modifier. */
export const OG_FONDATEUR_PHRASE = "Transformer profondément votre entreprise par l'IA";
export const OG_FONDATEUR_PASTILLE = "Fondateur d'Axion-IA.com";
export const OG_FONDATEUR_CACHET = "Une équipe partout en France";
export const OG_FONDATEUR_ALT = `Portrait de ${FOUNDER.fullName}, fondateur d'Axion-IA.com`;

// hex-ok: l'image est rendue hors Tailwind ; valeurs de la charte (docs/charte).
export const IVOIRE = "#faf8f3"; // hex-ok: OG image
const ENCRE = "#14100e"; // hex-ok: OG image
const BRAISE = "#ff5a1f"; // hex-ok: OG image
const BRIQUE = "#b23f16"; // hex-ok: OG image
const SAFRAN = "#ffb000"; // hex-ok: OG image
const PECHE = "#ffcfb0"; // hex-ok: OG image
const AMBRE = "#ff8a1f"; // hex-ok: OG image
const CREME = "#fff2c8"; // hex-ok: OG image
const MIEL = "#ffd27a"; // hex-ok: OG image
const FRAMBOISE = "#b0174a"; // hex-ok: OG image
const LIME = "#d4efb4"; // hex-ok: OG image

export type Ressources = { portraitSrc: string; logoSrc: string };

const abs = (x: number, y: number, w: number, h: number) =>
  ({ position: "absolute", display: "flex", left: x, top: y, width: w, height: h }) as const;

/** Contenu rendu, exposé pour les tests (texte et noms, sans rasteriser). */
export function imageFondateur({ portraitSrc, logoSrc }: Ressources) {
  const [prenom, ...reste] = FOUNDER.fullName.split(" ");
  const famille = reste.join(" ");
  return (
    <div
      style={{
        width: 1200,
        height: 630,
        display: "flex",
        position: "relative",
        background: IVOIRE,
        fontFamily: "Manrope",
        color: ENCRE,
        overflow: "hidden",
      }}
    >
      {/* GAUCHE : lueur pêche et trame de points */}
      <div
        style={{
          ...abs(0, 0, 700, 630),
          background: `radial-gradient(circle at 0% 100%, ${PECHE} 0%, rgba(255,207,176,0) 45%)`,
        }}
      />
      <div
        style={{
          ...abs(0, 0, 700, 630),
          backgroundImage: "radial-gradient(rgba(20,16,14,0.07) 1.5px, transparent 1.6px)",
          backgroundSize: "14px 14px",
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas de next/image */}
      <img
        alt="Axion-IA.com"
        src={logoSrc}
        height={112}
        style={{ position: "absolute", left: 48, top: 40, height: 112 }}
      />
      <div
        style={{
          position: "absolute",
          left: 48,
          top: 186,
          display: "flex",
          flexDirection: "column",
          fontSize: 104,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -2,
        }}
      >
        <div style={{ display: "flex" }}>{prenom}</div>
        <div style={{ display: "flex" }}>
          {famille}
          <span style={{ color: BRAISE }}>,</span>
        </div>
      </div>
      {/* souligné à la main */}
      <svg
        width="420"
        height="24"
        viewBox="0 0 420 24"
        style={{ position: "absolute", left: 52, top: 404 }}
      >
        <path
          d="M6 16 C 80 4, 200 4, 300 12 S 390 14, 414 8"
          stroke={BRAISE}
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <div
        style={{
          position: "absolute",
          left: 48,
          top: 450,
          display: "flex",
          background: BRIQUE,
          color: IVOIRE,
          fontSize: 28,
          fontWeight: 800,
          padding: "10px 22px",
          borderRadius: 10,
          transform: "rotate(-2.5deg)",
        }}
      >
        {OG_FONDATEUR_PASTILLE}
      </div>
      <div
        style={{
          position: "absolute",
          left: 48,
          top: 528,
          width: 640,
          display: "flex",
          fontSize: 25,
          fontWeight: 700,
          lineHeight: 1.3,
        }}
      >
        {OG_FONDATEUR_PHRASE}
      </div>

      {/* DROITE */}
      <div
        style={{
          ...abs(690, 0, 510, 630),
          background: `linear-gradient(135deg, ${BRAISE} 0%, ${AMBRE} 55%, ${SAFRAN} 100%)`,
        }}
      />
      <div
        style={{
          ...abs(732, 40, 380, 380),
          borderRadius: 190,
          background: `radial-gradient(circle, ${CREME} 0%, ${MIEL} 72%)`,
        }}
      />
      <div
        style={{ ...abs(1100, 330, 100, 300), background: ENCRE, borderRadius: "50px 50px 0 0" }}
      />
      <div
        style={{ ...abs(712, 470, 90, 160), background: FRAMBOISE, borderRadius: "45px 45px 0 0" }}
      />
      <div
        style={{ ...abs(1010, 500, 80, 130), background: LIME, borderRadius: "40px 40px 0 0" }}
      />
      <div
        style={{
          ...abs(752, 90, 340, 540),
          borderRadius: "170px 170px 0 0",
          border: `8px solid ${ENCRE}`,
          overflow: "hidden",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori */}
        <img
          alt={OG_FONDATEUR_ALT}
          src={portraitSrc}
          width={324}
          height={524}
          style={{ width: 324, height: 524, objectFit: "cover", objectPosition: "50% 12%" }}
        />
      </div>
      <div
        style={{
          ...abs(1010, 36, 156, 156),
          borderRadius: 78,
          background: ENCRE,
          color: SAFRAN,
          fontSize: 20,
          fontWeight: 800,
          lineHeight: 1.15,
          textAlign: "center",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          transform: "rotate(-8deg)",
        }}
      >
        {OG_FONDATEUR_CACHET}
      </div>
    </div>
  );
}
