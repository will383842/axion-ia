/**
 * Gabarits LinkedIn (plan § 4.3, § 6.4, § 8.3) : 1584 × 396, au langage de la page collaborateur v4 — fond teinté
 * de la famille (crème abricot pour « elle », crème de lin pour « lui »), arche et soleil aux deux couleurs de la
 * famille, étiquette or / anis, prénom en grand, secteurs en pastilles, accroche, logo officiel (pilule blanche,
 * posé sur le fond crème). La photo de profil recouvre x 0 → 440, y 170 → 396 : tout le texte tient dans la zone
 * utile de la spécification, à droite de cette photo.
 */
import {
  Accroche,
  Arche,
  Disque,
  Etiquette,
  Feutre,
  Marque,
  Prenom,
  Racine,
  Secteurs,
  Soleil,
  famille,
} from "../rendu/briques";
import type { Gabarit, RegistreGabarits } from "../rendu/contexte";

const linkedinOrdinateur: Gabarit = (ctx) => {
  const f = famille(ctx);
  const z = ctx.spec.zoneUtile;
  const decor = (
    <>
      {Soleil(ctx, 1300, -120, 440)}
      {Arche(1360, 120, 210, 330, f.base)}
      {Arche(1390, 156, 150, 300, f.paleSecond)}
      {Disque(1262, 300, 50, f.second)}
      {Disque(1250, 70, 26, f.base)}
      {Disque(1286, 214, 20, f.claire)}
      {Feutre(ctx, 470, 224, 300)}
    </>
  );
  const colonne = 740;
  return Racine(
    ctx,
    "famille",
    decor,
    <div style={{ display: "flex", flexDirection: "column", width: colonne, height: z.h }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: colonne,
        }}
      >
        {Etiquette(ctx, 28)}
        {Marque(ctx, "famille", "logo", 58)}
      </div>
      <div style={{ display: "flex", marginTop: 12 }}>
        {Prenom(ctx, "famille", colonne, 90, 70)}
      </div>
      <div style={{ display: "flex", marginTop: 22 }}>{Accroche(ctx, "famille", 38)}</div>
      <div style={{ display: "flex", marginTop: 12 }}>{Secteurs(ctx, 28, colonne)}</div>
    </div>,
  );
};

const linkedinTelephone: Gabarit = (ctx) => {
  const f = famille(ctx);
  const decor = (
    <>
      {Soleil(ctx, 1110, -110, 400)}
      {Arche(1170, 130, 170, 290, f.base)}
      {Arche(1194, 164, 122, 260, f.paleSecond)}
      {Disque(1100, 310, 40, f.second)}
      {Disque(1090, 66, 24, f.base)}
      {Feutre(ctx, 460, 216, 260)}
    </>
  );
  return Racine(
    ctx,
    "famille",
    decor,
    <div style={{ display: "flex", flexDirection: "column", width: 880, height: 300 }}>
      {Etiquette(ctx, 30)}
      <div style={{ display: "flex", marginTop: 12 }}>{Prenom(ctx, "famille", 880, 92, 70)}</div>
      <div style={{ display: "flex", marginTop: 26 }}>{Accroche(ctx, "famille", 40)}</div>
      <div style={{ display: "flex", marginTop: 14 }}>{Secteurs(ctx, 28, 880)}</div>
    </div>,
  );
};

export const GABARITS_RESEAU_PRO: RegistreGabarits = {
  "linkedin-ordinateur": linkedinOrdinateur,
  "linkedin-telephone": linkedinTelephone,
};
