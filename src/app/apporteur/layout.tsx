// Coquille du dossier d'apporteur EN LIGNE (2026-10-05) — hors de `[locale]/`, comme
// `/questionnaire` et `/maintenance`. Le lien personnel de l'apporteur est secret et la
// page porte son identité et ses pièces : aucun script tiers, aucune navigation qui ferait
// fuir l'adresse. Le proxy l'exclut de son `matcher` (`apporteur/dossier/`) ; les
// en-têtes (`no-store`, `Referrer-Policy`, `noindex`, CSP) sont posés par `next.config.ts`.
// Polices : les mêmes fichiers que le site (`src/fonts/`), Manrope et Fraunces.

import { AideMailto } from "@/components/aide-mailto/AideMailto";
import type { Metadata } from "next";
import localFont from "next/font/local";
import "../globals.css";
import "./texte-agrandi.css";
import "./espace-apporteur.css";
import "./information-crm.css";

import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { TEXTES_ACCES } from "./dossier/[id]/[jeton]/_communs/textes-acces";
import { ADRESSE_CONTACT, TEXTES } from "./dossier/[id]/[jeton]/textes";
import { MessageSansScript } from "./MessageSansScript";

const manrope = localFont({
  src: [
    { path: "../../fonts/manrope-latin-var.woff2", weight: "400", style: "normal" },
    { path: "../../fonts/manrope-latin-var.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-manrope",
  display: "swap",
});

const fraunces = localFont({
  src: [{ path: "../../fonts/fraunces-latin-var.woff2", weight: "500", style: "normal" }],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

// Le mot d'accent du nouvel espace (italique). Déclaré ici, et non dans la feuille de style, pour que
// l'adresse du fichier soit celle que Next fabrique. Non préchargé : seul le navigateur qui l'écrit le lit.
const frauncesAccent = localFont({
  src: [
    {
      path: "../../fonts/fraunces-latin-var-italic.woff2",
      weight: "400 600",
      style: "italic",
    },
  ],
  variable: "--font-fraunces-accent",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export function generateMetadata(): Metadata {
  return {
    // Valeur fixe pour taire l'avertissement de Next sur l'image OG racine héritée.
    metadataBase: new URL("https://axion-ia.com"),
    // Le titre ne change que interrupteur V10 allumé ; éteint = celui de main.
    title: espaceV10Actif()
      ? "Dossier d'apporteur — Axion-IA.com"
      : "Dossier d'apporteur — Axion-IA.com",
    robots: { index: false, follow: false, nocache: true },
    referrer: "same-origin",
    openGraph: null,
    twitter: null,
  };
}

/** Le message d'un lien qui ne marche pas, pour qui n'a pas JavaScript : les textes de l'écran. */
function messageLienIntrouvable(): { titre: string; texte: string } {
  const retrouver = "axion-ia.com/apporteur/dossier/retrouver";
  if (espaceV10Actif()) {
    const t = TEXTES_ACCES.malForme;
    return { titre: t.titre, texte: `${t.phrase}\n${retrouver}\n${ADRESSE_CONTACT}` };
  }
  return {
    titre: TEXTES.invalideTitre,
    texte: `${TEXTES.invalideLigne}\n${ADRESSE_CONTACT}\n${retrouver}`,
  };
}

export default function ApporteurLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${manrope.variable} ${fraunces.variable} ${frauncesAccent.variable}`}
    >
      <body
        className="bg-bg text-fg min-h-screen font-sans antialiased"
        {...(espaceV10Actif() ? { "data-espace-v10": "" } : {})}
      >
        {/* AVANT les pages : il doit être rendu même quand la page échoue. */}
        <MessageSansScript {...messageLienIntrouvable()} />
        <MessageSansScript
          repere="axion-page-inconnue"
          titre={TEXTES_ACCES.inconnue.titre}
          texte={TEXTES_ACCES.inconnue.phrase}
        />
        {children}
        <AideMailto />
      </body>
    </html>
  );
}
