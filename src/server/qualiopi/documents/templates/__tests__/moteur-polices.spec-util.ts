/**
 * Aide de TEST : rendre des PDF avec le chargement de polices D'ORIGINE du moteur, c'est-à-dire sans
 * `faireSuivreLesCaracteres` (`fonts.ts`), qui corrige les lettres perdues entre deux PDF.
 *
 * Pourquoi : certaines empreintes « ne jamais mettre à jour » ont été relevées quand le moteur perdait
 * encore des lettres. Elles prouvent que le GABARIT n'a pas bougé. On les compare donc à un rendu fait
 * par le moteur d'alors, au lieu de les changer.
 *
 * ⚠️ RÉSERVÉ AUX TESTS : aucun interrupteur n'existe dans le code de production.
 */
import { Font } from "@react-pdf/renderer";
import type React from "react";
import { extractText, getDocumentProxy } from "unpdf";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import { registerQualiopiPdfFonts } from "@/server/qualiopi/documents/fonts";

interface SourcePolice {
  _load: () => Promise<void>;
  data: unknown;
  loadResultPromise: unknown;
}

/** Les familles de marque seulement : la police de secours du moteur ne se recharge pas. */
function sourcesDeMarque(): SourcePolice[] {
  registerQualiopiPdfFonts();
  const familles = Font.getRegisteredFonts();
  return Object.values(QUALIOPI_BRAND_FONTS).flatMap(
    (nom) => (familles[nom]?.sources ?? []) as unknown as SourcePolice[],
  );
}

/** Polices rechargées à neuf, comme dans un processus qui démarre. `Font.reset()` seul ne recharge rien. */
export function policesNeuves(): void {
  for (const source of sourcesDeMarque()) {
    source.data = null;
    source.loadResultPromise = null;
  }
}

/**
 * Exécute `rendre` avec le chargement d'origine, polices à neuf, puis remet la correction en place
 * (polices de nouveau à neuf). Lève si la correction n'était pas posée : l'aide ne prouverait plus rien.
 */
export async function avecMoteurDOrigine<T>(rendre: () => Promise<T>): Promise<T> {
  const sources = sourcesDeMarque();
  const corrigees = sources.map((source) => {
    if (!Object.hasOwn(source, "_load")) {
      throw new Error("Police sans `faireSuivreLesCaracteres` : rien à retirer.");
    }
    return source._load;
  });
  // Sans propriété propre, `_load` redevient la méthode du moteur.
  for (const source of sources) Reflect.deleteProperty(source, "_load");
  policesNeuves();
  try {
    return await rendre();
  } finally {
    sources.forEach((source, i) => {
      source._load = corrigees[i]!;
    });
    policesNeuves();
  }
}

/** Couche texte d'un PDF, espaces réduits. */
export async function texteDuPdf(pdf: Uint8Array): Promise<string> {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
    mergePages: true,
  });
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Mots du gabarit absents du PDF, lus DANS L'ORDRE (une lettre perdue dans un petit mot se voit aussi :
 * la lecture saute alors plus loin et les mots suivants manquent). Casse, espaces et tirets ignorés :
 * le PDF met des titres en capitales espacées et coupe des mots en fin de ligne.
 */
export function motsPerdus(gabarit: React.ReactNode, textePdf: string): string[] {
  const nu = (t: string): string => t.toLowerCase().replace(/[\s\u00ad-]/g, "");
  const pdf = nu(textePdf);
  const perdus: string[] = [];
  let position = 0;
  for (const mot of collectPdfTextNormalized(gabarit).split(" ").map(nu)) {
    const trouve = pdf.indexOf(mot, position);
    if (trouve === -1) perdus.push(mot);
    else position = trouve + mot.length;
  }
  return perdus;
}
