/**
 * Annuaire des entreprises — LE SEUL fichier qui connaît le format du canal signé avec le CRM
 * (`docs/contrats/espace-apporteur-v1.json`) : réglages, chemins, en-têtes, signature, corps de la
 * demande, lecture de la réponse. Module PUR : aucun appel réseau, aucune base.
 *
 * La réponse est reconstruite champ par champ : un champ que le contrat ne nomme pas ne sort jamais
 * d'ici.
 */

import { createHmac, randomUUID } from "node:crypto";

import { siretValide } from "../etablissement-presentation";

const BASE = "/api/internal/espace-apporteur/v1";
export const CHEMIN_RECHERCHE = `${BASE}/entreprises/recherche`;
export const CHEMIN_FICHE = `${BASE}/entreprises/fiche`;

export const PAR_PAGE = 20;
export const PAGE_MAX = 25;

export interface ConfigAnnuaire {
  /** Origine https du CRM, sans chemin. */
  origine: string;
  kid: string;
  secret: string;
}

/** `null` si un réglage manque ou ne convient pas : aucun appel n'est alors émis. */
export function configAnnuaire(): ConfigAnnuaire | null {
  const url = process.env.CRM_ESPACE_URL?.trim();
  const kid = process.env.CRM_ESPACE_KID?.trim();
  const secret = process.env.CRM_ESPACE_SECRET?.trim();
  if (!url || !kid || !secret) return null;
  if (!/^[a-z0-9-]{1,32}$/.test(kid)) return null;
  if (Buffer.byteLength(secret, "utf8") < 32) return null;
  // Chaque canal a son secret.
  const autres = [process.env.CRM_SYNC_HMAC_SECRET, process.env.CRM_RESEAU_SECRET];
  if (autres.some((a) => a?.trim() === secret)) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (url.replace(/\/$/, "").toLowerCase() !== u.origin) return null;
  return { origine: u.origin, kid, secret };
}

/** En-têtes signés : « <horodatage>.<MÉTHODE> <chemin>.<nonce>.<corps brut> ». */
export function entetesSignes(
  config: ConfigAnnuaire,
  chemin: string,
  corps: string,
  maintenant: Date = new Date(),
  nonce: string = randomUUID(),
): Record<string, string> {
  const ts = String(Math.floor(maintenant.getTime() / 1000));
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Espace-Timestamp": ts,
    "X-Espace-Kid": config.kid,
    "X-Espace-Nonce": nonce,
    "X-Espace-Signature": createHmac("sha256", config.secret)
      .update(`${ts}.POST ${chemin}.${nonce}.${corps}`)
      .digest("hex"),
  };
}

export interface DemandeAnnuaire {
  /** Département de référence : sert au tri, ne filtre jamais. */
  departementReference?: string | null;
  departements?: string[];
  communesInsee?: string[];
  secteurs?: string[];
  naf?: string[];
  /** Codes INSEE ; posés par `filtres/appliquer.ts`. Ne comptent pas comme critère. */
  tranchesEffectif?: string[];
  texte?: string | null;
  tri?: "proximite" | "nom";
  page?: number;
}

const DEPARTEMENT = /^(0[1-9]|1[0-9]|2[1-9AB]|[3-8][0-9]|9[0-5]|97[1-46])$/;

/** La liste si chaque valeur convient et que la borne tient, sinon `null`. Vide = absente. */
function liste(v: unknown, forme: RegExp, max: number): string[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) return null;
  return v.every((x) => typeof x === "string" && forme.test(x)) ? (v as string[]) : null;
}

export type CorpsRecherche =
  | { ok: true; corps: string; page: number }
  | { ok: false; motif: "critere_requis" | "demande_invalide" };

export function corpsRecherche(d: DemandeAnnuaire): CorpsRecherche {
  const invalide = { ok: false as const, motif: "demande_invalide" as const };
  const departements = liste(d.departements, DEPARTEMENT, 20);
  const communes = liste(d.communesInsee, /^([0-9]{2}|2[AB])[0-9]{3}$/, 50);
  const secteurs = liste(d.secteurs, /^[a-z][a-z0-9_]{1,49}$/, 10);
  const naf = liste(d.naf, /^[0-9]{2}\.?[0-9]{2}[A-Z]$/, 20);
  const tranches = liste(d.tranchesEffectif, /^(NN|0[0-3]|1[12]|2[12]|3[12]|4[12]|5[123])$/, 16);
  const texte = (d.texte ?? "").trim();
  const page = d.page ?? 1;
  const reference = d.departementReference || null;
  if (!departements || !communes || !secteurs || !naf || !tranches || texte.length > 80)
    return invalide;
  if (!Number.isInteger(page) || page < 1 || page > PAGE_MAX) return invalide;
  if (d.tri !== undefined && d.tri !== "proximite" && d.tri !== "nom") return invalide;

  const filtres = {
    ...(departements.length && { departements }),
    ...(communes.length && { communes_insee: communes }),
    ...(secteurs.length && { secteurs }),
    ...(naf.length && { naf }),
    // Moins de 3 caractères : le critère est tenu pour absent.
    ...(texte.length >= 3 && { texte }),
  };
  if (Object.keys(filtres).length === 0) return { ok: false, motif: "critere_requis" };
  const corps = JSON.stringify({
    // Un département de référence mal formé ne fait que perdre le tri : il n'est pas envoyé.
    ...(reference && DEPARTEMENT.test(reference) && { departement_reference: reference }),
    filtres: { ...filtres, ...(tranches.length && { tranches_effectif: tranches }) },
    tri: d.tri ?? "proximite",
    page,
  });
  return { ok: true, corps, page };
}

export function corpsFiche(siretSaisi: string): { siret: string; corps: string } | null {
  const siret = siretSaisi.replace(/\s+/g, "");
  return siretValide(siret) ? { siret, corps: JSON.stringify({ siret }) } : null;
}

export interface EntrepriseAnnuaire {
  siren: string;
  siret: string | null;
  denomination: string;
  enseigne: string | null;
  secteurLibelle: string | null;
  naf: string | null;
  nafLibelle: string | null;
  commune: string | null;
  departement: string | null;
  trancheEffectif: string | null;
  siteWeb: string | null;
}

export interface FicheAnnuaire extends EntrepriseAnnuaire {
  dateCreation: string | null;
}

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const texteOuNul = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.slice(0, 300) : null;

/** Seule une adresse http(s), ou sans protocole, sans paramètre, peut devenir un lien. */
function siteSur(v: unknown): string | null {
  const s = texteOuNul(v);
  if (!s || /[\s?#<>"'\\@]/.test(s)) return null;
  const protocole = /^([a-z][a-z0-9+.-]*):/i.exec(s)?.[1]?.toLowerCase();
  if (protocole) return protocole === "http" || protocole === "https" ? s : null;
  return s.startsWith("/") ? null : s;
}

function entreprise(v: unknown): EntrepriseAnnuaire | null {
  const e = objet(v);
  if (!e || typeof e.siren !== "string" || !/^[0-9]{9}$/.test(e.siren)) return null;
  const siret = e.siret;
  if (siret !== null) {
    if (typeof siret !== "string" || !/^[0-9]{14}$/.test(siret) || !siret.startsWith(e.siren))
      return null;
  }
  const denomination = texteOuNul(e.denomination);
  if (!denomination) return null;
  return {
    siren: e.siren,
    siret,
    denomination,
    enseigne: texteOuNul(e.enseigne),
    secteurLibelle: texteOuNul(e.secteur_libelle),
    naf: texteOuNul(e.naf),
    nafLibelle: texteOuNul(e.naf_libelle),
    commune: texteOuNul(e.commune),
    departement: texteOuNul(e.departement),
    trancheEffectif: texteOuNul(e.tranche_effectif),
    siteWeb: siteSur(e.site_web),
  };
}

export interface PageAnnuaire {
  entreprises: EntrepriseAnnuaire[];
  /** Jamais le nombre de résultats : seulement s'il y a une suite. */
  suite: boolean;
  tropLarge: boolean;
}

/** `null` : réponse illisible ou hors contrat. */
export function lireReponseRecherche(brut: string, page: number): PageAnnuaire | null {
  const r = objet(json(brut));
  if (!r || r.version !== "v1" || !Array.isArray(r.entreprises)) return null;
  if (r.entreprises.length > PAR_PAGE || typeof r.total_borne !== "number") return null;
  const entreprises = r.entreprises.map(entreprise);
  if (entreprises.some((e) => e === null)) return null;
  return {
    entreprises: entreprises as EntrepriseAnnuaire[],
    suite: page < PAGE_MAX && page * PAR_PAGE < r.total_borne,
    tropLarge: r.avertissement === "trop_large",
  };
}

/** La fiche reçue doit être celle de l'entreprise demandée. */
export function lireReponseFiche(brut: string, siretDemande: string): FicheAnnuaire | null {
  const r = objet(json(brut));
  const e = entreprise(r);
  if (!r || !e || e.siren !== siretDemande.slice(0, 9)) return null;
  const date = texteOuNul(r.date_creation);
  return { ...e, dateCreation: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null };
}

function json(brut: string): unknown {
  try {
    return JSON.parse(brut);
  } catch {
    return null;
  }
}
