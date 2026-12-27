/** Forme simple seulement : ni liste d'adresses, ni nom affiché, ni balise. */
const ADRESSE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

export interface Mailto {
  adresse: string;
  objet: string;
  corps: string;
}

function decoder(valeur: string): string | null {
  try {
    return decodeURIComponent(valeur);
  } catch {
    return null;
  }
}

/** Lit un `href` en `mailto:`. `null` si l'adresse manque ou paraît douteuse. */
export function lireMailto(href: string): Mailto | null {
  const m = /^mailto:([^?#]*)(?:\?([^#]*))?/i.exec(href.trim());
  if (!m) return null;
  const adresse = decoder(m[1] ?? "");
  if (adresse === null || !ADRESSE.test(adresse)) return null;
  const lu: Mailto = { adresse, objet: "", corps: "" };
  // Pas `URLSearchParams` : dans un `mailto:`, « + » reste un « + ».
  for (const paire of (m[2] ?? "").split("&")) {
    const i = paire.indexOf("=");
    const nom = paire.slice(0, i).toLowerCase();
    if (nom === "subject") lu.objet = decoder(paire.slice(i + 1)) ?? "";
    if (nom === "body") lu.corps = decoder(paire.slice(i + 1)) ?? "";
  }
  return lu;
}

export function lienGmail({ adresse, objet, corps }: Mailto): string {
  const e = encodeURIComponent;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${e(adresse)}&su=${e(objet)}&body=${e(corps)}`;
}

export function lienOutlook({ adresse, objet, corps }: Mailto): string {
  const e = encodeURIComponent;
  return `https://outlook.live.com/mail/0/deeplink/compose?to=${e(adresse)}&subject=${e(objet)}&body=${e(corps)}`;
}
