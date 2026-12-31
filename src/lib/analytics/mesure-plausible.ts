/**
 * Ce que le script Plausible faisait seul (clics sortants, téléchargements, classes
 * `plausible-event-*`), refait ici pour passer par la garde de `trackEvent`. Mêmes noms
 * d'événements ; les adresses partent sans paramètres ni ancre (un lien signé ne sort pas).
 */

import { trackEvent } from "@/lib/analytics/plausible-tracker";
import { pagePrivee, urlEstConsoleAdmin, urlPorteUnSecret } from "@/lib/analytics/routes-privees";

/** Les seuls paramètres d'adresse que Plausible exploite (provenance des campagnes). */
const PARAMETRES_MESURES = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "ref",
  "source",
];

/** L'adresse affichée, sans ancre ni paramètre autre que ceux de campagne. */
function adresseMesuree(): string {
  const url = new URL(window.location.href);
  const gardes = new URLSearchParams();
  for (const [cle, valeur] of url.searchParams) {
    if (PARAMETRES_MESURES.includes(cle)) gardes.append(cle, valeur);
  }
  const requete = gardes.toString();
  return `${url.origin}${url.pathname}${requete ? `?${requete}` : ""}`;
}

type Plausible = (nom: string, options?: { u?: string }) => void;

/**
 * Pose `window.plausible` en accesseur : tout appel passe par la garde (rien depuis la console ni
 * depuis une page à jeton, adresse donnée par nous), avant comme après le chargement du script,
 * qui écrit sa fonction par le même accesseur. La file `q` est celle que le script rejoue.
 * Une page préparée d'avance (Speculation Rules) n'envoie rien tant qu'elle n'est pas affichée.
 * Ici et non dans `trackEvent` : ce dernier est recopié dans les paquets de chaque page.
 */
let lecteur: (() => Plausible) | undefined;

export function installerGardePlausible(): void {
  if (lecteur && Object.getOwnPropertyDescriptor(window, "plausible")?.get === lecteur) return;
  let reel = (window as unknown as { plausible?: Plausible }).plausible;
  const file: unknown[] = [];
  const garde: Plausible & { q: unknown[] } = Object.assign(
    (nom: string, options?: { u?: string }) => {
      if ((document as { prerendering?: boolean }).prerendering) {
        document.addEventListener("prerenderingchange", () => garde(nom, options), { once: true });
        return;
      }
      if (pagePrivee(window.location.pathname)) return;
      const complet = { ...options, u: options?.u ?? adresseMesuree() };
      if (reel) reel(nom, complet);
      else file.push([nom, complet]);
    },
    { q: file },
  );
  const lire = () => garde;
  try {
    Object.defineProperty(window, "plausible", {
      configurable: true,
      get: lire,
      set: (f: Plausible) => {
        reel = f;
      },
    });
    lecteur = lire;
  } catch {
    // Verrouillé par une extension du navigateur : la mesure ne casse jamais la page.
  }
}

const FICHIERS =
  /\.(?:pdf|docx?|xlsx?|od[tsp]|txt|rtf|csv|exe|key|pps|ppt|pptx|7z|pkg|rar|gz|zip|avi|mov|mp4|mpeg|wmv|midi|mp3|wav|wma|dmg)$/i;

/** Services dont le chemin désigne une personne ou une réunion : seul l'hôte part. */
const HOTES_SANS_CHEMIN =
  /(?:^|\.)(?:wa\.me|zoom\.us|meet\.google\.com|teams\.(?:microsoft|live)\.com)$/i;

/** E-mail, téléphone, identifiant opaque (UUID, clé hexadécimale ou aléatoire). */
function segmentPersonnel(segment: string): boolean {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    // Encodage abîmé : on juge le segment tel quel.
  }
  if (/[^@]@[^@]+\.[a-z]{2,}/i.test(s)) return true;
  // Au moins huit chiffres et rien d'autre : un téléphone (une date ISO reste lisible).
  if (/^\+?[\d\s().-]+$/.test(s) && s.replace(/\D/g, "").length >= 8) {
    return !/^\d{4}-\d{2}-\d{2}$/.test(s);
  }
  if (/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i.test(s)) return true;
  // Un bloc d'au moins 16 caractères mêlant lettres et chiffres n'est pas un mot.
  if (s.split(/[-_.\s]/).some((b) => b.length >= 16 && /\d/.test(b) && /[a-z]/i.test(b)))
    return true;
  return (
    s.length >= 32 && /^[\w.-]+$/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)
  );
}

/** Le chemin sans ses segments personnels, remplacés par `_` (l'extension d'un fichier reste). */
const cheminMesure = (chemin: string) =>
  chemin
    .split("/")
    .map((segment) => {
      const extension = FICHIERS.exec(segment)?.[0] ?? "";
      const nom = segment.slice(0, segment.length - extension.length);
      return segmentPersonnel(nom) || segmentPersonnel(segment) ? `_${extension}` : segment;
    })
    .join("/");

const sansWww = (hote: string) => hote.replace(/^www\./, "");

/** Notre site, sous-domaines compris. */
function hoteANous(hote: string): boolean {
  const racine = sansWww(window.location.hostname);
  return sansWww(hote) === racine || hote.endsWith(`.${racine}`);
}

/**
 * L'adresse d'un lien cliqué : web seulement (jamais `mailto:`, `tel:`…), sans identifiants,
 * paramètres ni ancre ; rien si elle mène à une page privée de nos sites.
 */
function adresseDeLien(lien: HTMLAnchorElement): string | undefined {
  if (lien.protocol !== "https:" && lien.protocol !== "http:") return;
  const { hostname, pathname } = lien;
  if (hoteANous(hostname) && (urlPorteUnSecret(pathname) || urlEstConsoleAdmin(pathname))) return;
  const chemin = HOTES_SANS_CHEMIN.test(hostname) ? "/" : cheminMesure(pathname);
  return `${lien.origin}${chemin}`;
}

/** L'élément marqué `plausible-event-name=…`, sur la cible ou ses trois parents. */
function marque(cible: Element): Element | null {
  let e: Element | null = cible;
  for (let i = 0; e && i <= 3; i++, e = e.parentElement) {
    if (e.tagName !== "FORM" && e.getAttribute("class")?.includes("plausible-event-name")) return e;
  }
  return null;
}

function surClic(evenement: MouseEvent): void {
  if (evenement.type === "auxclick" && evenement.button !== 1) return;
  if (!(evenement.target instanceof Element)) return;
  const lien = evenement.target.closest<HTMLAnchorElement>("a[href]");
  const url = lien instanceof HTMLAnchorElement ? adresseDeLien(lien) : undefined;

  const element = marque(evenement.target);
  if (element) {
    let nom = "";
    const props: Record<string, string> = {};
    for (const classe of Array.from(element.classList)) {
      const m = /^plausible-event-(.+?)(?:=|--)(.+)$/.exec(classe);
      if (!m) continue;
      const valeur = m[2]!.replace(/\+/g, " ");
      if (m[1] === "name") nom = valeur;
      else props[m[1]!] = valeur;
    }
    if (url) props["url"] = url;
    if (nom) trackEvent(nom, { props });
    return;
  }

  if (!url || !(lien instanceof HTMLAnchorElement)) return;
  if (lien.host && lien.host !== window.location.host) {
    trackEvent("Outbound Link: Click", { props: { url } });
  } else if (lien.hasAttribute("download") || FICHIERS.test(url)) {
    trackEvent("File Download", { props: { url } });
  }
}

export function surveillerClics(): () => void {
  document.addEventListener("click", surClic);
  document.addEventListener("auxclick", surClic);
  return () => {
    document.removeEventListener("click", surClic);
    document.removeEventListener("auxclick", surClic);
  };
}
