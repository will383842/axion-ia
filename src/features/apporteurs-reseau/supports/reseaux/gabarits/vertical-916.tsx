/**
 * Formats verticaux 1080 × 1920 (plan § 4.4, § 4.5, § 6.4), aux deux couleurs de la famille :
 * - `instagram-a-la-une` : couverture de story rognée en cercle central (rayon 380), pictogramme (main tendue),
 *   prénom et « Axion-IA.com » dans le disque ; double anneau de la famille ;
 * - `tiktok-publication` : publication épinglée, centre 3:4, interface (haut 150, bas 400, droite 150) évitée.
 *   Fond mocha, halos de la famille, photo ronde dans le double anneau, étiquette or / anis, secteurs, logo.
 */
import {
  Accroche,
  Disque,
  DoubleAnneau,
  Etiquette,
  LienCourt,
  Marque,
  PhotoRonde,
  Prenom,
  Racine,
  Secteurs,
  Soleil,
  ajusterTaille,
  famille,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/** Main tendue, dessinée en SVG inline (trait 6 px, pas d'icône externe). */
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
  const f = famille(ctx);
  const encre = ctx.controle ? "#000000" : ctx.jetons.texte;
  const trait = ctx.controle ? "#000000" : f.base;
  const D = 760;
  const decor = (
    <>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: 0,
          width: ctx.spec.largeur,
          height: ctx.spec.hauteur,
          background: f.base,
        }}
      />
      {Soleil(ctx, 40, 460, 1000)}
      {DoubleAnneau(ctx, 540 - D / 2, 960 - D / 2, D, 22, 16, null)}
      {Disque(150, 280, 70, f.second)}
      {Disque(860, 1520, 90, f.second)}
      {Disque(900, 340, 40, f.claire)}
      {Disque(170, 1500, 36, f.claire)}
    </>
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
      {MainTendue(trait, 210)}
      <div
        style={{
          display: "flex",
          marginTop: 14,
          fontSize: ajusterTaille(ctx.p.nom, 560, 112, 64, "manrope-800"),
          fontWeight: 800,
          color: encre,
        }}
      >
        {ctx.p.nom}
      </div>
      <div style={{ display: "flex", marginTop: 12, fontSize: 40, fontWeight: 700, color: encre }}>
        Axion-IA.com
      </div>
    </div>
  );
  return Racine(ctx, "famille", decor, utile);
}

function publicationTikTok(ctx: ContexteGabarit) {
  const f = famille(ctx);
  const z = ctx.spec.zoneUtile;
  const DIAM = 560;
  const HAUT_LOGO = 72;
  const yPhoto = z.y + 30;
  const xPhoto = z.x + (z.l - DIAM) / 2;
  const centreX = xPhoto + DIAM / 2;
  const centreY = yPhoto + DIAM / 2;
  const decor = (
    <>
      {Soleil(ctx, centreX - 380, centreY - 380, 760)}
      {Disque(80, yPhoto + 60, 60, f.second)}
      {Disque(850, yPhoto + 520, 44, f.claire)}
      {Disque(110, yPhoto + 470, 30, f.claire)}
      {Disque(830, yPhoto + 10, 38, f.second)}
      {PhotoRonde(ctx, xPhoto, yPhoto, DIAM, 24, 16)}
    </>
  );
  const tailleLien = ajusterTaille(ctx.p.urlCourte, z.l - 60, 40, 28, "manrope-700");
  const centre = { display: "flex", justifyContent: "center", width: "100%" } as const;
  const utile = (
    <>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "absolute",
          left: 0,
          top: 30 + DIAM + 70,
          width: z.l,
        }}
      >
        <div style={centre}>{Prenom(ctx, "fort", z.l, 128)}</div>
        <div style={{ ...centre, marginTop: 18 }}>{Etiquette(ctx, 36, z.l)}</div>
        <div style={{ ...centre, marginTop: 24 }}>{Accroche(ctx, "fort", 54)}</div>
        <div style={{ ...centre, marginTop: 22 }}>{Secteurs(ctx, 32, z.l - 40)}</div>
        <div style={{ ...centre, marginTop: 26 }}>{LienCourt(ctx, tailleLien)}</div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          position: "absolute",
          left: 0,
          top: z.h - HAUT_LOGO - 20,
          width: z.l,
        }}
      >
        {Marque(ctx, "fort", "logo", HAUT_LOGO)}
      </div>
    </>
  );
  return Racine(ctx, "fort", decor, utile);
}

export const GABARITS_VERTICAL_916: RegistreGabarits = {
  "instagram-a-la-une": aLaUne,
  "tiktok-publication": publicationTikTok,
};
