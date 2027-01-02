// Le CADRE V10 de l'espace apporteur (écran E-01) : panneau mocha flottant sur ordinateur, en-tête et
// barre du bas sur téléphone. SERVEUR, zéro JavaScript client. MÊMES props que EspaceCadre, MÊME menu
// (ongletsVisibles : les entrées actuelles, plus « Ma page web » après « Accueil », lot DS-27).
// Affiché seulement quand `espaceV10Pour(id)` est vrai (aiguillage d'une ligne dans EspaceCadre).
// Annuaire ouvert à la personne : « Trouver des entreprises » en deuxième place, menu et barre du bas.

import { Fragment } from "react";

import { annuaireActif } from "@/features/apporteurs-reseau/interrupteur-annuaire";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { ongletJourneeIaActif } from "@/features/apporteurs-reseau/interrupteur-onglet-journee-ia";
import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";

import { seDeconnecterAction } from "../actions-deconnexion";
import { entreeDuMenu, menuSimplifie, ongletsVisibles, type EspaceCadre } from "../EspaceCadre";
import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import {
  MENU_COURT,
  MENU_LONG,
  ONGLETS,
  SOUS_ONGLETS,
  type Onglet,
  type OngletMenu,
} from "../textes-espace";
import { LiensLegaux } from "../_communs/LiensLegaux";
import { BlocTete, type FondTete } from "./blocs/BlocTete";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Contrat } from "./blocs/dessins";
import { OngletsSoulignes, type OngletSouligne } from "./blocs/OngletsSoulignes";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { Insecable } from "./annuaire/Insecable";
import { PhotoCadre } from "./photo/PhotoCadre";
import { Icone, type NomIcone } from "./icones";
import { SUFFIXE_JOURNEE_IA } from "./journee-ia/lien";
import { TEXTES_JOURNEE_IA } from "./journee-ia/textes";
import { PlusFeuille } from "./PlusFeuille";
import { TEXTES_CADRE as T } from "./textes-v10/cadre";

type PropsCadre = Parameters<typeof EspaceCadre>[0] & {
  /** La vue pose elle-même ses sous-onglets (« Mes commissions », DS-7) : le cadre ne pose pas les siens. */
  sousOngletsParLaVue?: boolean;
  /** La vue pose elle-même le titre (h1) dans son propre bloc de tête : le cadre ne l'écrit pas. */
  titreDansLaVue?: boolean;
  /** La page est « Trouver des entreprises » : son entrée seule est alors marquée active. */
  surTrouver?: boolean;
  /** La page est l'onglet « La Journée IA » : lui seul est alors marqué actif. */
  surJourneeIa?: boolean;
  /** La page pose elle-même son titre (bandeau des dernières pages) : le cadre ne l'écrit pas. */
  sansTitre?: boolean;
};

/** Le bandeau de tête foncé des maquettes : titre, une ligne, un geste, un dessin. */
export type Bandeau = {
  fond?: FondTete;
  decor?: React.ReactNode;
  contenu?: React.ReactNode;
};

const ICONE: Record<Onglet, NomIcone> = {
  accueil: "accueil",
  entreprises: "entreprises",
  mapage: "globe",
  commissions: "compte",
  stats: "activite",
  challenge: "coche",
  documents: "moi",
  supports: "imprimer",
  factures: "fiche",
  aide: "bouee",
};

const SUFFIXES: Record<Onglet, string> = {
  accueil: "",
  entreprises: "/entreprises",
  mapage: "/ma-page",
  commissions: "/mes-commissions",
  stats: "/stats",
  challenge: "/challenge",
  documents: "/documents",
  supports: "/supports",
  factures: "/factures",
  aide: "/aide",
};

const TRAVAIL: readonly Onglet[] = ["accueil", "mapage", "entreprises", "commissions"];
const OMBRE_PANNEAU =
  "shadow-[0_1px_2px_color-mix(in_srgb,var(--color-mocha)_25%,transparent),0_10px_20px_-8px_color-mix(in_srgb,var(--color-mocha)_30%,transparent),0_26px_48px_-18px_color-mix(in_srgb,var(--color-mocha)_55%,transparent)]";
const DEGRADE_PANNEAU =
  "bg-[linear-gradient(165deg,var(--color-mocha-soft),var(--color-mocha)_52%,var(--color-ink))]";
/** Feuille « Plus » : le fond de chaque tuile, et la couleur de texte lisible dessus. */
const FOND_PLUS: Partial<Record<Onglet, string>> = {
  mapage: "bg-terracotta text-white",
  supports: "bg-[var(--color-pep-jaune-clair)] text-ink",
  factures: "bg-[var(--color-pep-peche)] text-ink",
  challenge: "bg-mocha text-mocha-fg",
  documents: "bg-terracotta-soft text-fg",
  stats: "bg-[var(--color-pep-vert-soft)] text-fg",
};
const FOND_PLUS_DEFAUT = "bg-sand text-fg";
const DEGRADE_BRIQUE =
  "bg-[linear-gradient(135deg,var(--color-terracotta-deep),var(--color-terracotta)_60%)]";
/** Le fond de la tuile et la couleur de l'icône, par rubrique (barre latérale). */
const TUILE: Partial<Record<Onglet | "journee", string>> = {
  accueil:
    "bg-[color-mix(in_srgb,var(--color-terracotta-on-mocha)_22%,transparent)] text-terracotta-on-mocha",
  entreprises:
    "bg-[color-mix(in_srgb,var(--color-pep-safran)_20%,transparent)] text-[var(--color-pep-safran)]",
  commissions:
    "bg-[color-mix(in_srgb,var(--color-pep-jaune-clair)_18%,transparent)] text-[var(--color-pep-jaune-clair)]",
  journee:
    "bg-[color-mix(in_srgb,var(--color-pep-safran)_20%,transparent)] text-[var(--color-pep-safran)]",
  mapage:
    "bg-[color-mix(in_srgb,var(--color-terracotta-on-mocha)_22%,transparent)] text-terracotta-on-mocha",
  supports: "bg-white/10 text-mocha-fg",
  documents: "bg-white/10 text-mocha-fg",
  aide: "bg-[color-mix(in_srgb,var(--color-terracotta-on-mocha)_22%,transparent)] text-terracotta-on-mocha",
};
/**
 * Écran bas (menu de gauche, à partir de 900 px de large) : sous 800 px de haut, profil sur une ligne et espacements
 * réduits, cibles de 44 px et tailles de texte gardées, pour que le bas fixe ne recouvre aucune ligne ; sous 700 px,
 * les titres de groupe ne restent que pour les lecteurs d'écran. Au-dessus de 800 px, rien ne change.
 */

/**
 * Menu de gauche (ordinateur) : tout à 18 px, colonne de 312 px pour que « Trouver des entreprises » tienne sur une
 * ligne. La largeur est répétée dans `information-crm.css` (`--menu`).
 */

/** La marque : le fichier officiel, jamais redessiné, seul : sa pilule blanche le protège sur mocha (charte § 3). */
const LOGO = "/images/axion-ia-logo-vectoriel-couleur.svg";

function Logo({ className }: { className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG officiel, taille fixe : aucun gain à l'optimiseur.
    <img src={LOGO} alt={T.marque} width={1229} height={521} className={className} />
  );
}

/** Coupe un titre autour de son dernier mot : [avant, mot, ponctuation]. */
function dernierMot(titre: string): [string, string, string] | null {
  const m = /^([\s\S]*?)([\p{L}\p{N}][\p{L}\p{N}'’.-]*)([^\p{L}\p{N}]*)$/u.exec(titre);
  return m ? [m[1]!, m[2]!, m[3]!] : null;
}

/** Le titre de page : le dernier mot en Fraunces italique brique (un seul par titre). */
function TitreAccentue({ titre }: { titre: React.ReactNode }) {
  if (typeof titre !== "string") return <>{titre}</>;
  const coupe = dernierMot(titre);
  if (!coupe) return <>{titre}</>;
  const [avant, mot, apres] = coupe;
  return (
    <>
      {avant}
      <em data-accent="" className="text-terracotta font-serif font-normal italic">
        {mot}
      </em>
      {apres}
    </>
  );
}
/**
 * Barre du bas : 18 px minimum (décision de Will : espace apporteur ≥ 18 px), Manrope 600, `nowrap`, lettres jamais
 * resserrées. Mesuré : « Commissions » pèse ~118 px à 18 px, cinq colonnes de 72 px à 360 px ne le portent pas :
 * quatre cases (Accueil, Entreprises, Commissions, Plus) ; « Journée » (Mes supports) passe dans la feuille « Plus ».
 */
const TEXTE_BARRE = "font-sans text-[1.125rem] font-semibold tracking-normal whitespace-nowrap";
/**
 * Sous 240 px (zoom de 200 % sur un téléphone de 390 px), « Commissions » à 18 px (~118 px) ne tient plus
 * dans une case, même à deux colonnes : la barre passe en une colonne, icône à gauche du libellé.
 */
const CASE_BARRE = `flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 max-[239px]:min-h-[48px] max-[239px]:flex-row max-[239px]:justify-start max-[239px]:gap-2 max-[239px]:px-1 ${TEXTE_BARRE}`;

function libelle(o: Onglet, court: boolean): string {
  if (o === "documents") return T.mesDocuments;
  if (!menuSimplifie()) return ONGLETS[o];
  return (court ? MENU_COURT : MENU_LONG)[o as OngletMenu] ?? ONGLETS[o];
}

const BARRE_A_QUATRE =
  "max-[379px]:grid max-[379px]:min-h-[calc(112px+env(safe-area-inset-bottom))] max-[379px]:grid-cols-2";
/**
 * Cinq cases (avec « Trouver ») : une seule rangée dès 360 px, chaque case à la largeur de son mot. Sous 360 px,
 * trois puis deux ; sous 240 px, une colonne. Les règles visent les cases, jamais le <dialog> de « Plus ».
 */
const BARRE_A_CINQ =
  "[&>a]:flex-auto [&>a]:px-0 min-[240px]:[&>a>span:first-child]:w-12 min-[240px]:[&>button>span:first-child]:w-12 min-[240px]:[&>details>summary>span:first-child]:w-12 [&>button]:flex-auto [&>button]:px-0 [&>details]:flex-auto [&>details>summary]:px-0 max-[359px]:grid max-[359px]:min-h-[calc(112px+env(safe-area-inset-bottom))] max-[359px]:grid-cols-6 max-[359px]:[&>a]:col-span-2 max-[359px]:[&>button]:col-span-2 max-[359px]:[&>details]:col-span-2 max-[359px]:[&>*:nth-child(n+4)]:col-span-3 max-[239px]:[&>a]:col-span-1! max-[239px]:[&>button]:col-span-1! max-[239px]:[&>details]:col-span-1!";

/** « mars 2026 » : le mois et l'année de la contresignature, ou rien si la date manque. */
function moisAnnee(d: Date | string | null | undefined): string | null {
  if (d === null || d === undefined) return null;
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(date);
}

/**
 * La déconnexion : un <details> qui demande confirmation, puis le formulaire actuel (id + jeton).
 * Menu de gauche (`surMocha`) : la question s'ouvre À CÔTÉ du panneau, sans recouvrir le menu, et le bouton qui l'a
 * ouverte s'y range sous le nom « Annuler » (il la referme, sans JavaScript).
 */
function Deconnexion({ id, jeton, surMocha }: { id: string; jeton: string; surMocha: boolean }) {
  return (
    <details
      className={surMocha ? "group min-h-[48px] [@media(max-height:800px)]:min-h-[44px]" : "group"}
    >
      <summary
        className={`flex cursor-pointer list-none items-center gap-3 rounded-xl text-[18px] font-semibold [&::-webkit-details-marker]:hidden ${
          surMocha
            ? "text-mocha-fg-muted group-open:bg-paper group-open:text-fg min-h-[48px] px-2 group-open:fixed group-open:bottom-7 group-open:left-[332px] group-open:z-10 group-open:w-[288px] group-open:justify-center group-open:rounded-full hover:bg-white/10 [@media(max-height:800px)]:min-h-[44px]"
            : "text-terracotta-deep hover:bg-sand min-h-[48px] px-1 underline underline-offset-4"
        }`}
      >
        {surMocha ? (
          <>
            <span className="contents group-open:hidden">
              <span className="text-mocha-fg-muted grid size-8 shrink-0 place-items-center rounded-lg bg-white/10">
                <Icone nom="deconnexion" taille={20} />
              </span>
              {T.deconnexion}
            </span>
            <span className="hidden group-open:inline">{T.deconnexionAnnuler}</span>
          </>
        ) : (
          <>
            <Icone nom="deconnexion" taille={22} />
            {T.deconnexion}
          </>
        )}
      </summary>
      <div
        className={
          surMocha
            ? "bg-mocha text-mocha-fg fixed bottom-4 left-[316px] w-[320px] rounded-2xl p-4 pb-[76px] shadow-[0_18px_40px_-12px_var(--color-ink)]"
            : "bg-mocha text-mocha-fg mt-2 rounded-xl p-4 max-[239px]:p-2"
        }
      >
        <p className="text-[18px] font-bold">{T.deconnexionQuestion}</p>
        <p className={`mt-1 text-[18px] ${surMocha ? "text-mocha-fg-muted" : ""}`}>
          {T.deconnexionExplication}
        </p>
        <form action={seDeconnecterAction} className="mt-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <button
            type="submit"
            className={`focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-full px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid max-[239px]:px-3 ${surMocha ? "text-ink w-full justify-center bg-[var(--color-pep-safran)]" : "text-ink bg-[var(--color-pep-safran)]"}`}
          >
            {T.deconnexionConfirmer}
          </button>
        </form>
      </div>
    </details>
  );
}

function LienPanneau({
  o,
  actif,
  href,
  texte,
  icone,
}: {
  o: Onglet;
  actif: boolean;
  href: string | null;
  /** Une entrée qui n'est pas un onglet de l'espace actuel : son libellé et son icône. */
  texte?: string;
  icone?: NomIcone;
}) {
  const tuile =
    TUILE[icone === "journee" ? "journee" : icone === "recherche" ? "entreprises" : o] ??
    "bg-white/10";
  const contenu = (
    <>
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-lg ${actif ? "bg-white/20 text-white" : tuile}`}
      >
        <Icone nom={icone ?? ICONE[o]} taille={20} />
      </span>
      <span className="whitespace-nowrap">{texte ?? libelle(o, false)}</span>
    </>
  );
  const base =
    "relative flex min-h-[48px] items-center gap-2.5 rounded-xl px-2 text-[18px] font-semibold [@media(max-height:800px)]:min-h-[44px]";
  if (href === null)
    return <span className={`${base} text-mocha-fg-muted opacity-60`}>{contenu}</span>;
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`${base} ${
        actif
          ? `bg-terracotta text-white ${DEGRADE_BRIQUE} shadow-[0_8px_18px_-8px_var(--color-terracotta),inset_0_1px_0_color-mix(in_srgb,var(--color-paper)_22%,transparent)] before:absolute before:top-3 before:bottom-3 before:-left-2 before:w-1 before:rounded-r before:bg-[var(--color-pep-safran)] before:content-['']`
          : "text-mocha-fg hover:bg-white/10"
      }`}
    >
      {contenu}
    </a>
  );
}

type CaseBarre = {
  cle: string;
  libelle: string;
  icone: NomIcone;
  href: string | null;
  actif: boolean;
  /** Le nom lu à voix haute, quand le mot affiché est trop court pour le dire. */
  nom?: string;
};

function LienBarre({ c }: { c: CaseBarre }) {
  const contenu = (
    <>
      <span
        className={`flex h-8 w-14 items-center justify-center rounded-full max-[239px]:w-10 ${c.actif ? "bg-terracotta-soft text-terracotta-deep" : ""}`}
      >
        <Icone nom={c.icone} taille={24} />
      </span>
      <span className="text-center leading-tight">{c.libelle}</span>
    </>
  );
  if (c.href === null)
    return <span className={`${CASE_BARRE} text-fg-muted opacity-60`}>{contenu}</span>;
  return (
    <a
      href={c.href}
      aria-label={c.nom}
      aria-current={c.actif ? "page" : undefined}
      className={`${CASE_BARRE} ${c.actif ? "text-terracotta-deep font-extrabold" : "text-fg"}`}
    >
      {contenu}
    </a>
  );
}

/** La photo du panneau : un lien vers « Ma photo » quand il y en a un. */
function PhotoLien({ href, ...photo }: { href: string | null } & Parameters<typeof PhotoCadre>[0]) {
  if (href === null) return <PhotoCadre {...photo} />;
  return (
    <a
      href={href}
      aria-label={T.maPhoto}
      className="focus-visible:outline-terracotta shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-solid"
    >
      <PhotoCadre {...photo} />
    </a>
  );
}

function TeteBandeau({
  titre,
  sousTitre,
  fond = "encre",
  decor,
  contenu,
}: Bandeau & { titre: React.ReactNode; sousTitre?: string | undefined }) {
  const coupe = typeof titre === "string" ? dernierMot(titre) : null;
  return (
    <BlocTete
      fond={fond}
      titre={coupe ? coupe[0].trimEnd() : String(titre)}
      {...(coupe ? { accent: coupe[1] + coupe[2] } : {})}
      {...(decor ? { decor } : {})}
    >
      {sousTitre ? <p className="w-full text-[18px]">{sousTitre}</p> : null}
      {contenu}
    </BlocTete>
  );
}

/** Les sous-onglets de « Mes commissions » et « Mes documents » (menu simplifié). */
/** Comme `entreeDuMenu`, mais le challenge se range sous « Mes commissions » quand elle est ouverte. */
function rubriqueDe(actif: Onglet) {
  return actif === "challenge" && ongletsVisibles().includes("commissions")
    ? "commissions"
    : entreeDuMenu(actif);
}

function ongletsDeRubrique(actif: Onglet, lien: (o: Onglet) => string | null): OngletSouligne[] {
  const entree = rubriqueDe(actif);
  if (!menuSimplifie() || (entree !== "commissions" && entree !== "documents")) return [];
  const table: Partial<Record<Onglet, string>> = { ...SOUS_ONGLETS[entree] };
  if (ongletsVisibles().includes("commissions")) {
    if (entree === "commissions") table.challenge = SOUS_ONGLETS.documents.challenge;
    else delete table.challenge;
  }
  return (Object.keys(table) as Onglet[])
    .filter((cle) => cle !== "challenge" || challengesEspaceActifs())
    .map((cle) => ({
      href: lien(cle),
      libelle: cle === "challenge" ? T.challenge : (table[cle] ?? ONGLETS[cle]),
      actif: cle === actif,
    }));
}

/** Les mêmes sous-onglets, posés par une vue sous son bloc de tête (`sousOngletsParLaVue`). */
export function SousOngletsRubrique({
  actif,
  contexte,
}: {
  actif: Onglet;
  contexte: ContexteEspace;
}) {
  // Le challenge porte les mêmes onglets que le reste de « Mes commissions ».
  if (actif === "challenge" && rubriqueDe(actif) === "commissions")
    return <SousOngletsCommissions contexte={contexte} actif="challenge" />;
  const onglets = ongletsDeRubrique(actif, (o) => lienOnglet(contexte, SUFFIXES[o]));
  return onglets.length > 1 ? (
    <OngletsSoulignes etiquette={SOUS_ONGLETS.titre} onglets={onglets} />
  ) : null;
}

/**
 * Le cadre commun des pages de l'espace, nouveau dessin. Annuaire éteint ou vue administrateur : rendu
 * directement. Sinon on lit d'abord si « Trouver » est ouvert à cette personne.
 */
export function CadreV10(p: PropsCadre): React.JSX.Element {
  const enConsole = p.contexte !== undefined && estConsole(p.contexte);
  if (!annuaireActif() || enConsole || !p.jeton) return cadre(p, null);
  return <CadreSelonAnnuaire {...p} />;
}

async function CadreSelonAnnuaire(p: PropsCadre): Promise<React.JSX.Element> {
  // Chargé à la demande : rien de l'annuaire (« server-only ») tant qu'il est éteint.
  const { entreeTrouverOuverte } = await import("./annuaire/acces");
  const ouverte = await entreeTrouverOuverte(p.id, p.jeton ?? "");
  const contexte: ContexteEspace = p.contexte ?? {
    mode: "apporteur",
    id: p.id,
    jeton: p.jeton ?? "",
    base: p.base,
  };
  return cadre(p, ouverte ? lienOnglet(contexte, "/entreprises/trouver") : null);
}

/** `trouver` : l'adresse de « Trouver des entreprises », `null` quand il n'est pas ouvert. */
function cadre(p: PropsCadre, trouver: string | null): React.JSX.Element {
  const { actif, id, prenom, titre, sousTitre, signeLe, ongletsSansLien = [], children } = p;
  const contexte: ContexteEspace = p.contexte ?? {
    mode: "apporteur",
    id,
    jeton: p.jeton ?? "",
    base: p.base,
  };
  const enConsole = estConsole(contexte);
  const jeton = enConsole ? "" : (p.jeton ?? "");
  const dossierPhoto = enConsole ? null : { id, jeton };
  const lien = (o: Onglet): string | null =>
    enConsole && ongletsSansLien.includes(o) ? null : lienOnglet(contexte, SUFFIXES[o]);
  /** AC-B05 : la photo du cadre mène à « Ma photo » (jamais en console, ni sans contrat signé). */
  const versPhoto = (aPhoto: boolean) =>
    !enConsole && aPhoto ? lienOnglet(contexte, "/photo") : null;

  const visibles = ongletsVisibles();
  const simplifie = menuSimplifie();
  const surJourneeIa = p.surJourneeIa === true;
  const surOutils = p.surOutils === true;
  const surTrouver = p.surTrouver === true && trouver !== null;
  const actifMenu =
    surJourneeIa || surOutils || surTrouver ? null : simplifie ? rubriqueDe(actif) : actif;
  // « Mes réseaux et outils » (le moteur commun allumé) : après « Mes supports » ; jamais en console.
  const outils = !enConsole && outilsUnifiesActifs() ? lienOnglet(contexte, "/outils") : null;
  // « La Journée IA » (éteint par défaut) : juste après « Accueil » ; jamais en console.
  const journeeIa =
    !enConsole && ongletJourneeIaActif() ? lienOnglet(contexte, SUFFIXE_JOURNEE_IA) : null;
  // Barre du bas (P0-3) : Accueil · Entreprises · Commissions · Plus (4 cases : 5 ne tiennent pas à 18 px, cf. TEXTE_BARRE).
  // « Mes supports » (Journée IA) et tout le reste sont dans « Plus ».
  const casesBarre: CaseBarre[] = [];
  const enBarre: Onglet[] = [];
  const poser = (o: Onglet, cle: string, texte: string, icone: NomIcone, actifCase: boolean) => {
    enBarre.push(o);
    casesBarre.push({ cle, libelle: texte, icone, href: lien(o), actif: actifCase });
  };
  if (visibles.includes("accueil"))
    poser("accueil", "accueil", T.barre.accueil, "accueil", actifMenu === "accueil");
  if (trouver !== null)
    casesBarre.push({
      cle: "trouver",
      libelle: T.barre.trouver,
      icone: "recherche",
      href: trouver,
      actif: surTrouver,
    });
  if (visibles.includes("entreprises"))
    poser(
      "entreprises",
      "entreprises",
      T.barre.entreprises,
      "entreprises",
      actifMenu === "entreprises",
    );
  if (visibles.includes("commissions")) {
    poser(
      "commissions",
      "commissions",
      trouver === null ? T.barre.commissions : T.barre.gains,
      ICONE.commissions,
      actifMenu === "commissions",
    );
    if (trouver !== null) casesBarre.at(-1)!.nom = T.barre.gainsNom;
  }
  const horsBarre = visibles.filter((o) => !enBarre.includes(o));
  // « Aide » reste atteignable même quand le menu simplifié ne la liste pas.
  const sansAide = !visibles.includes("aide") && lien("aide") !== null;
  /** Une seule rubrique allumée : sur « Aide », c'est « Aide », pas « Mes documents ». */
  const allume = (o: Onglet) => (sansAide && actif === "aide" ? o === "aide" : o === actifMenu);
  const dansPlus: Onglet[] = sansAide ? [...horsBarre, "aide"] : horsBarre;
  const plusActif =
    surJourneeIa || surOutils || (actifMenu !== null && dansPlus.includes(actifMenu));
  const travail = visibles.filter((o) => TRAVAIL.includes(o));
  const ressources: Onglet[] = visibles.filter(
    (o) => !TRAVAIL.includes(o) && o !== "documents" && o !== "aide",
  );
  /** L'entrée après laquelle se pose « Mes réseaux et outils ». */
  const dernierRessource = ressources.includes("supports") ? "supports" : ressources.at(-1);
  const aAide = sansAide || visibles.includes("aide");
  const aMonCompte = visibles.includes("documents");

  const sousOnglets = p.sousOngletsParLaVue ? [] : ongletsDeRubrique(actif, lien);
  const depuis = moisAnnee(signeLe);
  const colonne = enConsole ? "min-h-[640px]" : "sticky top-3 z-30 h-[calc(100dvh-1.5rem)]";
  const groupe = (titreGroupe: string, liste: Onglet[]) =>
    liste.length === 0 ? null : (
      <div className="mt-2 [@media(max-height:800px)]:mt-0.5">
        <p className="text-mocha-fg-muted px-2 text-[18px] font-bold [@media(max-height:700px)]:sr-only">
          {titreGroupe}
        </p>
        <ul className="flex flex-col">
          {liste.map((o) => (
            <Fragment key={o}>
              <li>
                <LienPanneau o={o} actif={allume(o)} href={lien(o)} />
              </li>
              {o === "accueil" && trouver !== null ? (
                <li>
                  <LienPanneau
                    o={o}
                    actif={surTrouver}
                    href={trouver}
                    texte={T.trouver}
                    icone="recherche"
                  />
                </li>
              ) : null}
              {o === "accueil" && journeeIa !== null ? (
                <li>
                  <LienPanneau
                    o={o}
                    actif={surJourneeIa}
                    href={journeeIa}
                    texte={TEXTES_JOURNEE_IA.menu}
                    icone="journee"
                  />
                </li>
              ) : null}
              {o === dernierRessource && outils !== null ? (
                <li>
                  <LienPanneau
                    o={o}
                    actif={surOutils}
                    href={outils}
                    texte={T.outils}
                    icone="reseaux"
                  />
                </li>
              ) : null}
            </Fragment>
          ))}
        </ul>
      </div>
    );

  /** Les tuiles de « Plus » (maquette B 3) : un fond franc par rubrique, texte lisible dessus. */
  const tuilesPlus: {
    cle: string;
    href: string;
    texte: string;
    icone: NomIcone;
    fond: string;
    actif: boolean;
  }[] = [];
  if (journeeIa !== null)
    tuilesPlus.push({
      cle: "journee",
      href: journeeIa,
      texte: TEXTES_JOURNEE_IA.menu,
      icone: "journee",
      fond: "bg-[var(--color-pep-safran)] text-ink",
      actif: surJourneeIa,
    });
  for (const o of dansPlus) {
    const href = lien(o);
    if (href !== null)
      tuilesPlus.push({
        cle: o,
        href,
        texte: libelle(o, false),
        icone: ICONE[o],
        fond: FOND_PLUS[o] ?? FOND_PLUS_DEFAUT,
        actif: allume(o),
      });
  }
  if (outils !== null)
    tuilesPlus.push({
      cle: "outils",
      href: outils,
      texte: T.outils,
      icone: "reseaux",
      fond: "bg-sand text-fg",
      actif: surOutils,
    });
  // « Ma photo » (maquette B 3), jamais en console.
  if (aMonCompte && !enConsole) {
    const href = lienOnglet(contexte, "/photo");
    if (href !== null)
      tuilesPlus.push({
        cle: "photo",
        href,
        texte: T.photo,
        icone: "photo",
        fond: "bg-[var(--color-pep-vert-soft)] text-fg",
        actif: false,
      });
  }
  const listePlus = (
    <nav aria-label={T.plusAutres}>
      <ul className="grid grid-cols-2 gap-2 max-[239px]:grid-cols-1">
        {tuilesPlus.map((t) => (
          <li key={t.cle}>
            <a
              href={t.href}
              aria-current={t.actif ? "page" : undefined}
              className={`focus-visible:outline-mocha flex h-full min-h-[88px] min-w-0 flex-col justify-between gap-2 rounded-2xl p-3 text-[18px] leading-tight font-bold [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${t.fond} ${t.actif ? "ring-terracotta-deep ring-4 ring-inset" : ""}`}
            >
              <Icone nom={t.icone} taille={28} />
              {t.texte}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <div
      data-cadre-v10=""
      className={`bg-bg text-fg bg-[linear-gradient(180deg,var(--color-bg),color-mix(in_srgb,var(--color-sand)_60%,var(--color-bg)))] ${enConsole ? "min-h-[640px]" : "min-h-dvh"} min-[900px]:grid min-[900px]:grid-cols-[312px_minmax(0,1fr)]`}
    >
      <a href="#contenu" className="sr-only focus:not-sr-only">
        {T.aller}
      </a>

      {/* Ordinateur : le panneau mocha flottant. */}
      <aside className="hidden p-3 min-[900px]:block">
        <div
          className={`bg-mocha text-mocha-fg ${DEGRADE_PANNEAU} flex scroll-pb-[160px] [scrollbar-width:thin] flex-col overflow-y-auto rounded-3xl px-3.5 pt-3.5 [@media(max-height:800px)]:pt-1.5 ${OMBRE_PANNEAU} ${colonne}`}
        >
          <Logo className="mx-auto h-auto w-[108px] shrink-0 [@media(max-height:800px)]:w-[72px]" />
          <div className="mt-2 flex shrink-0 flex-col items-center rounded-3xl bg-white/[0.07] px-3 py-2 text-center [@media(max-height:800px)]:mt-1 [@media(max-height:800px)]:flex-row [@media(max-height:800px)]:justify-center [@media(max-height:800px)]:gap-3 [@media(max-height:800px)]:rounded-2xl [@media(max-height:800px)]:py-1">
            <span className="rounded-full shadow-[0_0_0_3px_var(--color-pep-safran),0_10px_18px_-6px_var(--color-ink)]">
              <PhotoLien
                href={versPhoto(visibles.includes("documents"))}
                nom={prenom}
                dossier={dossierPhoto}
                className="size-16 text-[26px] [@media(max-height:800px)]:size-11 [@media(max-height:800px)]:text-[18px]"
              />
            </span>
            <p className="mt-1.5 max-w-full truncate text-[18px] font-extrabold [@media(max-height:800px)]:mt-0 [@media(max-height:800px)]:min-w-0">
              {prenom}
            </p>
            {depuis ? (
              <p className="text-mocha-fg-muted text-[18px] leading-tight [@media(max-height:800px)]:hidden">
                <Insecable texte={T.depuis(depuis)} />
              </p>
            ) : null}
          </div>
          {!enConsole && visibles.includes("entreprises") && lien("entreprises") !== null ? (
            <BoutonPrincipal
              variante="safran"
              href={`${lien("entreprises")}#declarer`}
              className="mt-3 w-full gap-1! px-1! text-[18px]! whitespace-nowrap [@media(max-height:800px)]:mt-1 [@media(max-height:800px)]:min-h-[44px]! [@media(max-height:800px)]:py-0!"
            >
              <Icone nom="declarer" taille={20} className="shrink-0" />
              {T.declarer}
            </BoutonPrincipal>
          ) : null}
          <nav aria-label={T.menu}>
            {groupe(T.groupeTravail, travail)}
            {groupe(T.groupeRessources, ressources)}
          </nav>
          {/* Toujours visible, même sur un écran bas : le reste du menu défile derrière. */}
          <div className="bg-ink sticky bottom-0 z-10 -mx-3.5 mt-auto flex shrink-0 flex-col rounded-t-2xl px-3.5 py-2 [@media(max-height:800px)]:py-0.5">
            {aMonCompte ? (
              <LienPanneau o="documents" actif={allume("documents")} href={lien("documents")} />
            ) : null}
            {aAide ? <LienPanneau o="aide" actif={allume("aide")} href={lien("aide")} /> : null}
            {enConsole ? null : <Deconnexion id={id} jeton={jeton} surMocha />}
          </div>
        </div>
      </aside>

      {/* Téléphone : l'en-tête, de hauteur fixe. */}
      <header
        className={`bg-bg text-fg border-border border-b shadow-[0_8px_20px_-14px_color-mix(in_srgb,var(--color-mocha)_35%,transparent)] ${enConsole ? "relative" : "sticky top-0 max-[239px]:relative"} z-20 flex min-h-[56px] flex-wrap items-center justify-between px-[16px] max-[399px]:px-[12px] min-[900px]:hidden`}
      >
        {/* Unités en pixels, pas en rem : avec un texte agrandi (200 %), les cases de 3rem doublaient
            et la marque passait sur deux lignes à 320 et 360 px. Le titre garde ses 18 px. */}
        <Logo className="h-[42px] w-auto" />
        <div className="flex items-center gap-[4px] max-[399px]:gap-0">
          {simplifie && visibles.includes("mapage") && lien("mapage") !== null ? (
            <a
              href={lien("mapage") ?? undefined}
              aria-label={libelle("mapage", false)}
              aria-current={actifMenu === "mapage" ? "page" : undefined}
              className={`flex size-[48px] items-center justify-center rounded-xl ${actifMenu === "mapage" ? "bg-terracotta-soft text-terracotta-deep" : ""}`}
            >
              <Icone nom={ICONE.mapage} taille={24} />
            </a>
          ) : null}
          {lien("aide") !== null ? (
            <a
              href={lien("aide") ?? undefined}
              aria-current={actif === "aide" ? "page" : undefined}
              className="text-terracotta-deep flex min-h-[48px] items-center gap-[6px] px-[12px] text-[18px] font-bold max-[399px]:px-[8px] max-[239px]:px-[4px]"
            >
              <Icone nom="bouee" taille={22} className="max-[239px]:hidden" />
              {T.aide}
            </a>
          ) : null}
          {aMonCompte && versPhoto(true) !== null ? (
            <a
              href={versPhoto(true) ?? undefined}
              aria-label={T.maPhoto}
              className="focus-visible:outline-terracotta flex size-[48px] items-center justify-center focus-visible:outline-2 focus-visible:outline-solid"
            >
              <span className="rounded-full shadow-[0_0_0_2px_var(--color-pep-safran)]">
                <PhotoCadre
                  nom={prenom}
                  dossier={dossierPhoto}
                  className="size-[40px] text-[18px]"
                />
              </span>
            </a>
          ) : null}
        </div>
      </header>

      <main
        id="contenu"
        className="mx-auto w-full max-w-5xl px-4 pt-6 pb-[calc(8rem+env(safe-area-inset-bottom))] text-[clamp(1.125rem,1.05rem+0.3vw,1.25rem)] max-[239px]:pb-6 min-[900px]:px-10 min-[900px]:pb-12 [&_#email-titre]:font-sans [&_#email-titre]:text-[22px] [&_#email-titre]:leading-tight [&_#email-titre]:font-extrabold"
      >
        {p.sansTitre || p.titreDansLaVue ? null : p.bandeau ? (
          <TeteBandeau
            titre={titre}
            sousTitre={sousTitre}
            // Les règlements des challenges : leurs pages servent aussi l'espace actuel, le dessin est posé ici.
            {...(actif === "challenge"
              ? { decor: <Contrat className="sb-decor sb-decor-bandeau" /> }
              : {})}
            {...p.bandeau}
          />
        ) : (
          <>
            <h1 className="sb-titre-page font-extrabold">
              <TitreAccentue titre={titre} />
            </h1>
            {sousTitre ? <p className="mt-1 text-[1.125rem] opacity-80">{sousTitre}</p> : null}
          </>
        )}
        {actif === "challenge" && !p.sousOngletsParLaVue ? (
          <SousOngletsRubrique actif={actif} contexte={contexte} />
        ) : sousOnglets.length > 1 ? (
          <div className="mt-4">
            <OngletsSoulignes etiquette={SOUS_ONGLETS.titre} onglets={sousOnglets} />
          </div>
        ) : null}
        {children}

        {/* Toutes largeurs : les pages légales, sans fuite du lien personnel. */}
        {enConsole ? null : (
          <LiensLegaux className="border-border mt-10 border-t pt-4 min-[900px]:mt-12" />
        )}
      </main>

      {/* Téléphone : la barre du bas, quatre cases (cinq avec « Trouver »). « Plus » ouvre la feuille des autres
          rubriques. */}
      <nav
        aria-label={T.menu}
        className={`bg-paper border-border rounded-t-3xl border-t shadow-[0_-12px_32px_-14px_color-mix(in_srgb,var(--color-mocha)_35%,transparent)] ${enConsole ? "sticky" : "fixed max-[239px]:static"} inset-x-0 bottom-0 z-20 flex min-h-[calc(64px+env(safe-area-inset-bottom))] flex-wrap items-stretch justify-around pb-[env(safe-area-inset-bottom)] ${trouver === null ? BARRE_A_QUATRE : BARRE_A_CINQ} max-[239px]:h-auto max-[239px]:grid-cols-1 min-[900px]:hidden`}
      >
        {casesBarre.map((c) => (
          <LienBarre key={c.cle} c={c} />
        ))}
        {enConsole ? (
          // Console (lecture seule, aucun bouton ni JavaScript) : la même liste dans un <details> natif.
          <details className="group relative">
            <summary
              className={`${CASE_BARRE} text-fg h-full cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full max-[239px]:w-10 ${plusActif ? "bg-terracotta-soft text-terracotta-deep" : ""}`}
              >
                <Icone nom="plus" taille={24} />
              </span>
              <span className="text-center leading-tight">{T.barre.plus}</span>
            </summary>
            <div className="bg-paper text-fg border-border absolute right-0 bottom-full w-64 rounded-t-2xl border p-4">
              {listePlus}
            </div>
          </details>
        ) : (
          <PlusFeuille
            libelle={T.barre.plus}
            titre={T.plusTitre}
            fermer={T.plusFermer}
            classeCase={`${CASE_BARRE} text-fg`}
            actif={plusActif}
            dessin={<Icone nom="plus" taille={24} />}
          >
            {listePlus}
            <Deconnexion id={id} jeton={jeton} surMocha={false} />
          </PlusFeuille>
        )}
      </nav>
    </div>
  );
}
