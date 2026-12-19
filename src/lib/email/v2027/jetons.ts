/**
 * Jetons visuels du châssis e-mail 2027 (lot E0 ; maquette `31-emails/maquettes/00-chassis.html`,
 * charte § 13.2).
 *
 * Les couleurs de MARQUE sont lues dans `COULEURS_MARQUE` (miroir de `globals.css`, gardé par un test de
 * parité) : jamais recopiées ici. Seules les valeurs du MODE SOMBRE, absentes de la charte du site, sont
 * écrites ici (maquette 00). ⛔ Aucun bleu : `--color-primary` n'est jamais une couleur de marque.
 *
 * Module PUR : aucune dépendance serveur.
 */
import { COULEURS_MARQUE as M } from "@/lib/brand/couleurs-marque";

export const COULEURS = {
  /** Fond de page : ivoire. */
  page: M.bg,
  /** Carte : blanc. */
  carte: M.paper,
  /** Fond d'un bloc d'information : ivoire sur la carte blanche. */
  bloc: M.bg,
  /** Bandeau d'appoint : pêche. */
  peche: M["terracotta-soft"],
  trait: M.border,
  /** Orange brique : bouton, liens, puces, barre du haut. */
  brique: M.terracotta,
  briqueProfond: M["terracotta-deep"],
  /** Texte courant (charte : #1a1815) et texte secondaire (#524b41). */
  texte: M.fg,
  texteDoux: M["fg-soft"],
  surBrique: "#ffffff",
} as const;

/** Mode sombre (maquette 00, bloc `prefers-color-scheme: dark`). */
export const SOMBRE = {
  page: "#14100e",
  carte: M.mocha,
  bloc: M["mocha-soft"],
  trait: "#4a4239",
  texte: M["mocha-fg"],
  texteDoux: "#b5aa9c",
  lien: "#eb8560",
} as const;

export const POLICE_TEXTE =
  "Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
export const POLICE_ACCENT =
  "Fraunces,'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";

/** Tailles en px : texte utile ≥ 14, mentions légales 12 (plan § 4.10). */
export const TAILLES = {
  titre: 24,
  titreMobile: 22,
  corps: 16,
  recapCle: 14,
  recapValeur: 15,
  note: 13,
  pied: 12,
  piedLien: 14,
  pastille: 13,
  bouton: 16,
} as const;

/** Largeur du message : 600 px, une colonne. */
export const LARGEUR = 600;

/** Logo officiel (31 Ko, 1 257 × 533) affiché à 180 px : la hauteur garde le ratio. */
export const LOGO = {
  largeur: 180,
  hauteur: Math.round((180 * 533) / 1257),
  chemin: "/email/axion-ia-logo-pill.png",
} as const;

/** Hauteur de la cible du bouton (plan § 4.10 : 48 px au moins). */
export const HAUTEUR_BOUTON = 52;
