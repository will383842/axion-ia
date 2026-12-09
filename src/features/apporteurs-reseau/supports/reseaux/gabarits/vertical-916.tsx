/* eslint-disable @next/next/no-img-element -- images satori (SVG), pas du HTML */
/**
 * Formats verticaux 1080 × 1920 (plan § 4.4, § 4.5, § 6.4) :
 * - `instagram-a-la-une` : couverture de story rognée en cercle central (rayon 300), pictogramme + « Moi » ;
 * - `tiktok-publication` : publication épinglée, centre 3:4, interface (haut 150, bas 400, droite 150) évitée.
 */
import {
  Accroche,
  Halo,
  LienCourt,
  Marque,
  Mention,
  Prenom,
  Racine,
  ajusterTaille,
  couleurTexte,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/** Main tendue, dessinée en SVG inline (trait 12 px, pas d'icône externe). */
function MainTendue(couleur: string, taille: number) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 120 120" fill="none">
      <path
        d="M30 62 V28 a7 7 0 0 1 14 0 V56 M44 56 V16 a7 7 0 0 1 14 0 V56 M58 56 V20 a7 7 0 0 1 14 0 V60 M72 60 V32 a7 7 0 0 1 14 0 V72 c0 24 -14 38 -34 38 c-16 0 -26 -8 -34 -22 l-14 -26 a7 7 0 0 1 12 -7 l10 14"
        stroke={couleur}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function aLaUne(ctx: ContexteGabarit) {
  const couleur = ctx.controle ? "#000000" : ctx.jetons["fond-clair"];
  const decor = (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: 0,
        top: 0,
        width: ctx.spec.largeur,
        height: ctx.spec.hauteur,
        background: ctx.jetons.accent,
      }}
    />
  );
  const utile = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
      }}
    >
      {MainTendue(couleur, 240)}
      <div
        style={{ display: "flex", marginTop: 24, fontSize: 72, fontWeight: 800, color: couleur }}
      >
        Moi
      </div>
    </div>
  );
  return Racine(ctx, "clair", decor, utile);
}

function publicationTikTok(ctx: ContexteGabarit) {
  const z = ctx.spec.zoneUtile;
  const DIAM = 520;
  const HAUT_LOGO = 72;
  const decor = (
    <>
      {Halo(ctx, z.x - 120, z.y + 40, 760)}
      {ctx.photo ? (
        <img
          alt=""
          src={ctx.photo}
          width={DIAM}
          height={DIAM}
          style={{
            position: "absolute",
            left: z.x + (z.l - DIAM) / 2,
            top: z.y + HAUT_LOGO + 30,
            objectFit: "cover",
            borderRadius: 9999,
            border: `12px solid ${ctx.jetons["anneau-sur-fort"]}`,
          }}
        />
      ) : null}
    </>
  );
  const tailleLien = ajusterTaille(ctx.p.urlCourte, z.l - 60, 44, 28, "manrope-700");
  const centre = { display: "flex", justifyContent: "center", width: "100%" } as const;
  const utile = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
      <div style={{ display: "flex", height: HAUT_LOGO }}>
        {Marque(ctx, "fort", "logo", HAUT_LOGO)}
      </div>
      <div style={{ display: "flex", height: DIAM, marginTop: 30 }} />
      <div style={{ ...centre, marginTop: 30 }}>{Prenom(ctx, "fort", z.l, 112)}</div>
      <div style={{ ...centre, marginTop: 12 }}>{Mention(ctx, "fort", 52)}</div>
      <div style={{ ...centre, marginTop: 16 }}>{Accroche(ctx, "fort", 60)}</div>
      <div style={{ ...centre, marginTop: 24 }}>{LienCourt(ctx, tailleLien)}</div>
      <div
        style={{
          ...centre,
          marginTop: 20,
          fontSize: 44,
          fontWeight: 700,
          color: couleurTexte(ctx, "fort"),
        }}
      >
        Axion-IA.com
      </div>
    </div>
  );
  return Racine(ctx, "fort", decor, utile);
}

export const GABARITS_VERTICAL_916: RegistreGabarits = {
  "instagram-a-la-une": aLaUne,
  "tiktok-publication": publicationTikTok,
};
