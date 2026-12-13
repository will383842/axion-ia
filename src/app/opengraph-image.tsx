// Default OpenGraph image — `app/opengraph-image.tsx` Next 16 file convention.
// 1200×630 PNG généré dynamiquement pour la homepage et fallback sur les
// pages sans `metadata.openGraph.images` explicite. Doctrine v3 Editorial
// Premium Light (ADR 0002) : terracotta surface, ivoire badge, Fraunces
// serif italique sur "IA".
//
// Pour des OG images par-page paramétrées (avec titre custom), utiliser
// `/api/og?title=...&accent=...` (cf. `src/app/api/og/route.tsx`).

// Audit GSC 2026-06-05 A-02 (P0-2) — VRAIE cause du 502 trouvée via le build :
// Satori (moteur de `ImageResponse`) REJETTE `display: "inline-flex"` (n'accepte que
// flex|block|contents|none|-webkit-box). En edge on-demand ça throw au rendu → 502 ;
// en nodejs ça throw au pré-rendu build → build KO. Fix réel = `inline-flex` → `flex`
// (cf. plus bas), runtime "edge" on-demand comme `/api/og` (qui marche, n'a que `flex`).
// Ni l'import ni le runtime n'étaient en cause ; on garde `@vercel/og` (= api/og).
import { ImageResponse } from "@vercel/og";

// Module TIER-0 sans aucun import : seul import tolérable dans ce fichier edge
// (cf. la cause racine du 502 documentée juste en dessous).
import { OG_IMAGE_LARGEUR, OG_IMAGE_HAUTEUR } from "@/lib/og-format";

// Audit GSC 5xx 2026-05-18 — fix `/opengraph-image` retournant 502 Bad Gateway.
//
// Cause racine : import `@/lib/brand` → import `@/env` (Zod schema validation
// au module load). En edge runtime + standalone Coolify, l'init Zod throw
// (server-only env vars non disponibles ou validation stricte). Le module
// crashe à l'import → Next renvoie 5xx → CF passe 502.
//
// Fix : inline le brand name au lieu d'importer BRAND. Le seul usage était
// l'alt text. SSOT préservée côté UI (Header, JSON-LD) qui restent en nodejs
// runtime. Précédent : `/api/og/route.tsx` édge runtime aussi mais sans BRAND
// import → fonctionne en prod (curl 200, image/png).
export const runtime = "edge"; // on-demand comme /api/og ; le 502 venait du CSS inline-flex, pas du runtime

export const alt = "Axion-IA, start-up française de l'IA en entreprise : carte d'aperçu du site";

// P2-29 audit indexation 2026-05-18 — Google Discover hard floor = 1200×675 px
// (OG image < 1200×675 = pas éligible Discover surface Android/iOS Chrome).
// 1200×630 = standard OG Facebook/Twitter, mais 45px court Discover floor.
// 1200×675 = compatible Discover ET OG/Twitter (les viewports ignorent ratio).
//
// Recensement OG 2026-08-17 : cette taille était juste ICI et fausse dans la
// déclaration `og:image:height` de `seo.ts`, qui annonçait 630 aux réseaux
// sociaux. Les deux lisent maintenant la même constante.
export const size = {
  width: OG_IMAGE_LARGEUR,
  height: OG_IMAGE_HAUTEUR,
};

export const contentType = "image/png";

// hex-ok: ImageResponse runs in Edge runtime where Tailwind tokens are not
// available. Hex values mirror globals.css palette deliberately
// (doctrine v3 Editorial Premium Light, ADR 0002).
const TERRACOTTA = "#c24a1b"; // hex-ok: --color-terracotta v3
const TERRACOTTA_DEEP = "#8c3010"; // hex-ok: --color-terracotta-deep v3
const IVOIRE = "#faf8f3"; // hex-ok: --color-bg v3
const PAPER = "#ffffff"; // hex-ok: --color-paper v3
const FG = "#1a1815"; // hex-ok: --color-fg v3

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: `linear-gradient(135deg, ${TERRACOTTA} 0%, ${TERRACOTTA_DEEP} 100%)`,
        padding: 80,
      }}
    >
      {/* Logo badge ivoire — signature visuelle Axion-IA */}
      <div
        style={{
          display: "flex", // A-02 : Satori refuse inline-flex (cause du 502)
          alignItems: "center",
          background: PAPER,
          color: FG,
          padding: "12px 24px",
          borderRadius: 16,
          fontSize: 36,
          fontWeight: 500,
          fontStyle: "normal",
          fontFamily: "serif",
          letterSpacing: "-0.02em",
          alignSelf: "flex-start",
        }}
      >
        <span>Axion</span>
        <span style={{ margin: "0 4px", opacity: 0.6 }}>-</span>
        <span style={{ color: TERRACOTTA, fontStyle: "italic" }}>IA</span>
      </div>

      {/* Titre éditorial */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 80,
          color: IVOIRE,
          fontFamily: "serif",
        }}
      >
        <div
          style={{
            fontSize: 88,
            fontWeight: 500,
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
          }}
        >
          Start-up française
        </div>
        <div
          style={{
            fontSize: 88,
            fontWeight: 500,
            fontStyle: "italic",
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
            marginTop: 8,
          }}
        >
          partout en France
        </div>
      </div>

      {/* Sous-titre + URL en bas */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          marginTop: "auto",
          color: IVOIRE,
          fontSize: 24,
          fontFamily: "sans-serif",
          opacity: 0.85,
        }}
      >
        <span>Interventions · Audits · Implémentation IA</span>
        <span style={{ fontWeight: 600 }}>axion-ia.com</span>
      </div>
    </div>,
    {
      ...size,
      // 🔴 Recensement OG 2026-08-17 — cette route renvoyait DEUX `Cache-Control`.
      //
      //   Cache-Control: public, max-age=86400, s-maxage=604800   ← next.config.ts
      //   Cache-Control: public, max-age=0, must-revalidate       ← défaut Next
      //
      // Mesuré en production. `headers()` de `next.config.ts` AJOUTE un en-tête,
      // il ne remplace pas celui que la route émet — et quand deux directives
      // s'opposent, les caches retiennent la plus restrictive. Le réglage
      // soigneusement choisi dans la configuration ne servait donc à rien :
      // l'image était re-téléchargée à chaque aperçu.
      //
      // 🔑 Poser un en-tête dans la configuration ne prouve pas qu'il est SERVI.
      // Le seul témoin est la réponse réelle.
      //
      // On le pose donc là où `/api/og` le pose déjà — dans la réponse
      // elle-même, qui gagne — et l'entrée correspondante a été retirée de
      // `next.config.ts`. Le rendu est une fonction pure : rien à revalider.
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    },
  );
}
