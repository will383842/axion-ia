/**
 * Espace client : ce que partagent ses gestionnaires de route (ADR 0086, lot L4) : 404 tant que l'espace
 * est fermé, origine des formulaires, cookies, limites de débit.
 *
 * `poserSession` n'a qu'UN appelant, la route qui consomme un lien (garde : `gardes-de-source.spec.ts`).
 */
import { NextResponse } from "next/server";

import { ipDepuisEntetes } from "@/lib/client-ip";
import { checkRateLimit, type RateLimitResult } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site-url";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { lireInterrupteur } from "../interrupteur";
import {
  CHEMIN_ACCES,
  CHEMIN_ESPACE_CLIENT,
  COOKIE_PRE_ENTREE,
  COOKIE_SESSION,
  ENTETES_ESPACE_CLIENT,
} from "../routes";
import { DUREE_PRE_ENTREE_S, DUREE_SESSION_MS } from "./regles";

type Entetes = Pick<Headers, "get">;

function introuvable(): NextResponse {
  return new NextResponse("not found", {
    status: 404,
    headers: { ...ENTETES_ESPACE_CLIENT, "Content-Type": "text/plain; charset=utf-8" },
  });
}

/**
 * Avant tout le reste : un 404 neutre si l'espace est fermé, ou hors du français. Sinon `null`.
 * `surPanne` : la réponse si l'interrupteur est illisible. Sans elle, le même 404 : rien n'est révélé.
 */
export async function refuserSiFerme(
  locale: string,
  surPanne: NextResponse | null = null,
): Promise<NextResponse | null> {
  if (locale !== "fr") return introuvable();
  const etat = await lireInterrupteur();
  if (etat === "illisible") return surPanne ?? introuvable();
  return etat === "eteint" ? introuvable() : null;
}

/** 303 : après un POST, le navigateur repart en GET. L'adresse ne porte jamais de jeton. */
export function versPage(chemin: string): NextResponse {
  return NextResponse.redirect(`${SITE_URL}${chemin}`, {
    status: 303,
    headers: ENTETES_ESPACE_CLIENT,
  });
}

/**
 * Un formulaire de NOTRE site ? `Sec-Fetch-Site` présent doit valoir `same-origin`. Une `Origin` réelle
 * doit être la nôtre ; sous `no-referrer`, le navigateur l'envoie à « null », ce qui est normal ici. Un
 * vieux navigateur sans ces en-têtes reste couvert par `SameSite=Lax` : son cookie ne part pas d'ailleurs.
 */
export function vientDuSite(h: Entetes): boolean {
  const site = h.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  const origine = h.get("origin");
  return origine === null || origine === "null" || origine === new URL(SITE_URL).origin;
}

const CORPS_MAX_OCTETS = 4096;
/** Le formulaire reçu, ou `null` : trop long, de taille inconnue ou illisible. */
export async function lireFormulaire(
  requete: Pick<Request, "headers" | "formData">,
): Promise<FormData | null> {
  const taille = Number(requete.headers.get("content-length") ?? Number.NaN);
  if (!(taille <= CORPS_MAX_OCTETS)) return null;
  try {
    return await requete.formData();
  } catch {
    return null;
  }
}

const COMMUN = { httpOnly: true, secure: true, sameSite: "lax" } as const;
const PRE_ENTREE = { ...COMMUN, path: CHEMIN_ACCES };
const SESSION = { ...COMMUN, path: CHEMIN_ESPACE_CLIENT };

export function poserPreEntree(r: NextResponse, jetonDuLien: string): void {
  r.cookies.set(COOKIE_PRE_ENTREE, jetonDuLien, { ...PRE_ENTREE, maxAge: DUREE_PRE_ENTREE_S });
}
export function oterPreEntree(r: NextResponse): void {
  r.cookies.set(COOKIE_PRE_ENTREE, "", { ...PRE_ENTREE, maxAge: 0 });
}
export function poserSession(r: NextResponse, jetonDeSession: string): void {
  r.cookies.set(COOKIE_SESSION, jetonDeSession, { ...SESSION, maxAge: DUREE_SESSION_MS / 1000 });
}
export function oterSession(r: NextResponse): void {
  r.cookies.set(COOKIE_SESSION, "", { ...SESSION, maxAge: 0 });
}

/**
 * Compteurs en panne = REFUS (ADR 0086). Sans adresse IP lisible, tout le monde partage un compteur :
 * c'est plus strict, jamais plus ouvert.
 */
export function limiterParIp(
  /** `gestion` : ce que le Responsable ouvre ou confirme sur les accès de son entreprise (L10). */
  geste: "lien" | "entree" | "demande" | "gestion",
  h: Entetes,
): Promise<RateLimitResult> {
  const config = geste === "demande" ? { limit: 5, windowSec: 900 } : { limit: 10, windowSec: 60 };
  return checkRateLimit(`espace-client:${geste}:${ipDepuisEntetes(h)}`, {
    ...config,
    surPanne: "refuser",
  });
}

/** La clé porte l'EMPREINTE de l'adresse, jamais l'adresse. */
export function limiterParAdresse(empreinte: string): Promise<RateLimitResult> {
  return checkRateLimit(`espace-client:adresse:${empreinte}`, {
    limit: 5,
    windowSec: 3600,
    surPanne: "refuser",
  });
}

/**
 * Retirer un accès FERME une porte : un compteur en panne ne doit pas l'empêcher, ni une adresse IP
 * partagée par toute l'entreprise. Le compte se fait par session, sur l'empreinte de son jeton.
 */
export function limiterRetrait(jeton: string | undefined): Promise<RateLimitResult> {
  return checkRateLimit(`espace-client:retrait:${hacherToken(jeton ?? "")}`, {
    limit: 20,
    windowSec: 60,
    surPanne: "laisser-passer",
  });
}
