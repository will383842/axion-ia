// DESTINATAIRES D'UN E-MAIL ENVOYÉ DEPUIS ZOHO — analyse pure (2026-12).
//
// La liste Zoho rend `toAddress` / `ccAddress` comme des chaînes du type
// `&quot;Nom&quot; &lt;a@b.fr&gt;, c@d.fr` (entités HTML possibles). Ce module en tire des
// adresses normalisées, sans rien lire ni écrire. Les adresses INTERNES d'Axion sont retirées :
// un e-mail de Will à lui-même ne va sur aucune fiche.

import { ADRESSE_INTERNE_PAR_DEFAUT } from "@/lib/destinataires-internes";

export interface DestinataireZoho {
  readonly adresse: string;
  readonly champ: "to" | "cc";
}

const DOMAINE_INTERNE = "axion-ia.com";

function decoder(brut: string): string {
  return brut
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function estInterne(adresse: string): boolean {
  if (adresse === ADRESSE_INTERNE_PAR_DEFAUT.toLowerCase()) return true;
  const domaine = adresse.slice(adresse.lastIndexOf("@") + 1);
  return domaine === DOMAINE_INTERNE;
}

function adresses(brut: string | null | undefined): string[] {
  if (!brut) return [];
  const sortie: string[] = [];
  for (const morceau of decoder(brut).split(/[,;]/)) {
    const chevrons = /<([^<>\s]+@[^<>\s]+)>/.exec(morceau);
    const candidate = (chevrons ? chevrons[1]! : morceau).trim().toLowerCase();
    if (/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(candidate)) sortie.push(candidate);
  }
  return sortie;
}

export function extraireDestinataires(
  toAddress: string | null | undefined,
  ccAddress: string | null | undefined,
): DestinataireZoho[] {
  const vus = new Set<string>();
  const sortie: DestinataireZoho[] = [];
  for (const [champ, brut] of [
    ["to", toAddress],
    ["cc", ccAddress],
  ] as const) {
    for (const adresse of adresses(brut)) {
      if (vus.has(adresse) || estInterne(adresse)) continue;
      vus.add(adresse);
      sortie.push({ adresse, champ });
    }
  }
  return sortie;
}
