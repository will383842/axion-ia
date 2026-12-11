import {
  AnneauPointille,
  Anneaux,
  Boite,
  Arche,
  CarteDep,
  CarteMetier,
  Cachet,
  Etiquette,
  FondHeros,
  Logo,
  LogoCentre,
  OMBRE,
  Picto,
  Prenom,
  Racine,
  RubanOffre,
  RubanSocle,
  SOCLE,
  Texte,
  familleDe,
  positionAbsolue,
  rotationExacte,
  rgbaCss,
  type FamilleKit,
  type Lueur,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";
import { COUVERTURES_A_LA_UNE, type CleALaUne } from "../zones";

/** TikTok : publication à épingler 1080 × 1920 (SPEC § 4.6). Tout dans `x 60–930, y 250–1520`. */
async function tiktok(ctx: ContexteGabarit) {
  const F = familleDe(ctx);
  const avecMetier = Boolean(ctx.p.metier);
  return Racine(ctx, [
    FondHeros(1080, 1920, F, { pas: 12 }),
    RubanSocle(ctx, -80, 1556, 1240, 72, 2.4, 32, 90),
    Arche(ctx, 176, 330, 560, 740, 1.5),
    CarteDep(ctx, 62, 820, 240, 272, 1.3, -5),
    avecMetier ? CarteMetier(ctx, 668, 880, 236, 206, 1.3, 4) : null,
    avecMetier ? await Cachet(ctx, 700, 380, 196, -12) : await Cachet(ctx, 790, 1000, 230, -12),
    Logo(ctx, 62, 252, 220),
    Prenom(ctx, 64, 1122, 186, 860),
    Etiquette(ctx, 60, 1346, 46, 860),
    RubanOffre(ctx, -80, 1470, 1240, 74, -2.8, 32, 40),
  ]);
}

// ── Instagram : les 5 couvertures « À la une » (SPEC § 4.5) ───────────────────────────────────
type FondUne = "hero" | "sol" | "vif" | "brique" | "grad";
const FOND_UNE: Record<CleALaUne, FondUne> = {
  moi: "hero",
  secteurs: "sol",
  journee: "vif",
  avis: "brique",
  contact: "grad",
};

/** Fonds = sections des pages : `.hero`, `.sol`, `.vif.v2`, brique (cartes `.t2`), `.grad.ctc`. */
function fondUne(F: FamilleKit, fond: FondUne) {
  const base = {
    hero: SOCLE.mocha,
    sol: F.solaire,
    vif: F.vif,
    brique: SOCLE.brique,
    grad: SOCLE.mocha,
  }[fond];
  const lueurs: Record<FondUne, readonly Lueur[] | undefined> = {
    hero: undefined,
    sol: [{ cx: 0.98, cy: 0, rx: 0.4, ry: 0.6, c: "rgba(255,255,255,.35)" }],
    vif: [
      { cx: 1, cy: 0.2, rx: 0.4, ry: 0.5, c: "rgba(178,63,22,.5)" },
      { cx: 0.4, cy: 0, rx: 0.34, ry: 0.4, c: rgbaCss(F.hB) },
    ],
    brique: [
      { cx: 0, cy: 1, rx: 0.8, ry: 0.5, c: rgbaCss(F.hA) },
      { cx: 0.3, cy: 0, rx: 0.5, ry: 0.3, c: rgbaCss(F.hB) },
    ],
    grad: [
      { cx: 1, cy: 0.2, rx: 0.5, ry: 0.72, c: rgbaCss(F.hC) },
      { cx: 0, cy: 1.04, rx: 0.44, ry: 0.58, c: rgbaCss(F.hA), stop: 0.7 },
      { cx: 0.7, cy: 1.12, rx: 0.34, ry: 0.4, c: rgbaCss(F.hB) },
    ],
  };
  return { base, lueurs: lueurs[fond] };
}

const PICTO_UNE = {
  secteurs: "secteurs",
  journee: "journee",
  avis: "avis",
  contact: "contact",
} as const;

function aLaUne(cle: CleALaUne, mot: string) {
  return function couvertureALaUne(ctx: ContexteGabarit) {
    const F = familleDe(ctx);
    const fond = FOND_UNE[cle];
    const clair = fond === "sol";
    const { base, lueurs } = fondUne(F, fond);
    const centre =
      cle === "moi"
        ? Anneaux(ctx, 540, 960, 330)
        : Boite(
            {
              ...positionAbsolue(240, 660, 600, 600),
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              background: SOCLE.ivoire,
              boxShadow: OMBRE(2.2),
            },
            Picto(PICTO_UNE[cle], F, 380),
          );
    const lieu = ctx.p.lieuCourt ? ` · ${ctx.p.lieuCourt}` : "";
    return Racine(ctx, [
      FondHeros(1080, 1920, F, {
        base,
        ...(lueurs ? { lueurs } : {}),
        pas: 12,
        trame: clair ? "rgba(36,19,29,.086)" : "rgba(255,255,255,.075)",
      }),
      AnneauPointille(clair ? SOCLE.texte : F.solaire, clair ? 0.25 : 0.55),
      centre,
      Boite(
        { position: "absolute", left: 0, top: 330, width: 1080, justifyContent: "center" },
        // Sur fond or / anis : pilule mocha, texte ivoire (`.sol .pil` des pages).
        Boite(
          {
            padding: "16px 40px 18px",
            borderRadius: 999,
            background: clair ? SOCLE.nuit : F.solaire,
            color: clair ? SOCLE.ivoire : SOCLE.texte,
            fontFamily: "Manrope",
            fontWeight: 700,
            fontSize: 48,
            lineHeight: 1.12,
            letterSpacing: "-0.02em",
            whiteSpace: "nowrap",
            transform: rotationExacte(-2, 540, 330 + 88 / 2),
            boxShadow: OMBRE(),
          },
          `${ctx.p.nom}${lieu}`,
        ),
      ),
      Texte(
        0,
        1420,
        1080,
        {
          justifyContent: "center",
          fontWeight: 800,
          fontSize: 104,
          lineHeight: 0.95,
          letterSpacing: "-0.045em",
          color: clair ? SOCLE.texte : SOCLE.ivoire,
        },
        mot,
      ),
      LogoCentre(ctx, 540, 1620, 280),
    ]);
  };
}

export const GABARITS_VERTICAL_916: RegistreGabarits = {
  "tiktok-publication": tiktok,
  ...Object.fromEntries(
    COUVERTURES_A_LA_UNE.map(([cle, mot]) => [`instagram-a-la-une-${cle}`, aLaUne(cle, mot)]),
  ),
};
