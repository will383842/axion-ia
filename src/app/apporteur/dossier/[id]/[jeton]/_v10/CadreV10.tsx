// Le CADRE V10 de l'espace apporteur (écran E-01) : panneau mocha flottant sur ordinateur, en-tête et
// barre du bas sur téléphone. SERVEUR, zéro JavaScript client. MÊMES props que EspaceCadre, MÊME menu
// (ongletsVisibles : les entrées actuelles, plus « Ma page web » après « Accueil », lot DS-27).
// Affiché seulement quand `espaceV10Pour(id)` est vrai (aiguillage d'une ligne dans EspaceCadre).

import { changementEmailActif } from "@/features/apporteurs-reseau/interrupteur-changement-email";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { seDeconnecterAction } from "../actions-deconnexion";
import { entreeDuMenu, menuSimplifie, ongletsVisibles, type EspaceCadre } from "../EspaceCadre";
import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import {
  MENU_COURT,
  MENU_DOCUMENTS_RENOMME,
  MENU_LONG,
  ONGLETS,
  SOUS_ONGLETS,
  type Onglet,
  type OngletMenu,
} from "../textes-espace";
import { LiensLegaux } from "../_communs/LiensLegaux";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { OngletsSoulignes, type OngletSouligne } from "./blocs/OngletsSoulignes";
import { PastilleInitiales } from "./blocs/PastilleInitiales";
import { Icone, type NomIcone } from "./icones";
import { TEXTES_CADRE as T } from "./textes-v10/cadre";

type PropsCadre = Parameters<typeof EspaceCadre>[0] & {
  /** La date de contresignature, si la page la connaît : sinon la ligne « depuis » est absente. */
  signeLe?: Date | string | null;
  /** La vue pose elle-même ses sous-onglets (« Mes commissions », DS-7) : le cadre ne pose pas les siens. */
  sousOngletsParLaVue?: boolean;
};

const ICONE: Record<Onglet, NomIcone> = {
  accueil: "accueil",
  entreprises: "entreprises",
  mapage: "moi",
  commissions: "commissions",
  stats: "activite",
  challenge: "coche",
  documents: "compte",
  supports: "fiche",
  factures: "fiche",
  aide: "aide",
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
  "shadow-[0_2px_4px_color-mix(in_srgb,var(--color-mocha)_18%,transparent),0_18px_36px_-10px_color-mix(in_srgb,var(--color-mocha)_40%,transparent)]";
/** Barre du bas : 18 px minimum (décision de Will : espace apporteur ≥ 18 px). */
const TEXTE_BARRE = "text-[1.125rem]";

function libelle(o: Onglet, court: boolean): string {
  if (!menuSimplifie()) return ONGLETS[o];
  if (o === "documents" && changementEmailActif()) {
    return court ? MENU_DOCUMENTS_RENOMME.court : MENU_DOCUMENTS_RENOMME.long;
  }
  return (court ? MENU_COURT : MENU_LONG)[o as OngletMenu] ?? ONGLETS[o];
}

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

/** La déconnexion : un <details> qui demande confirmation, puis le formulaire actuel (id + jeton). */
function Deconnexion({ id, jeton, surMocha }: { id: string; jeton: string; surMocha: boolean }) {
  return (
    <details className="group">
      <summary
        className={`flex min-h-[48px] cursor-pointer list-none items-center gap-3 rounded-xl px-3 text-[18px] font-semibold [&::-webkit-details-marker]:hidden ${
          surMocha ? "text-mocha-fg-muted hover:bg-white/10" : "text-fg-soft hover:bg-sand"
        }`}
      >
        <Icone nom="deconnexion" taille={22} />
        {T.deconnexion}
      </summary>
      <div
        className={`mt-2 rounded-xl p-4 ${surMocha ? "bg-white/10" : "bg-paper border-border border"}`}
      >
        <p className="text-[18px] font-bold">{T.deconnexionQuestion}</p>
        <p className={`mt-1 text-[18px] ${surMocha ? "text-mocha-fg-muted" : "text-fg-soft"}`}>
          {T.deconnexionExplication}
        </p>
        <form action={seDeconnecterAction} className="mt-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <button
            type="submit"
            className="border-border text-fg bg-paper focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            {T.deconnexionConfirmer}
          </button>
        </form>
      </div>
    </details>
  );
}

function LienPanneau({ o, actif, href }: { o: Onglet; actif: boolean; href: string | null }) {
  const contenu = (
    <>
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-lg ${actif ? "bg-white/20" : "bg-white/10"}`}
      >
        <Icone nom={ICONE[o]} taille={22} />
      </span>
      <span className="whitespace-nowrap">{libelle(o, false)}</span>
    </>
  );
  const base = "flex min-h-[48px] items-center gap-3 rounded-xl px-2 text-[18px] font-semibold";
  if (href === null)
    return <span className={`${base} text-mocha-fg-muted opacity-60`}>{contenu}</span>;
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`${base} ${
        actif
          ? "bg-terracotta text-white shadow-[inset_4px_0_0_var(--color-paper)]"
          : "text-mocha-fg-muted hover:bg-white/10"
      }`}
    >
      {contenu}
    </a>
  );
}

function LienBarre({ o, actif, href }: { o: Onglet; actif: boolean; href: string | null }) {
  const contenu = (
    <>
      <span
        className={`flex h-7 w-14 items-center justify-center rounded-full ${actif ? "bg-terracotta text-white" : ""}`}
      >
        <Icone nom={ICONE[o]} taille={24} />
      </span>
      <span className="text-center leading-tight">{libelle(o, true)}</span>
    </>
  );
  const base = `flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 ${TEXTE_BARRE} font-semibold`;
  if (href === null)
    return <span className={`${base} text-mocha-fg-muted opacity-60`}>{contenu}</span>;
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`${base} ${actif ? "text-white" : "text-mocha-fg-muted"}`}
    >
      {contenu}
    </a>
  );
}

/** Le cadre commun des pages de l'espace, nouveau dessin. */
export function CadreV10(p: PropsCadre): React.JSX.Element {
  const { actif, id, prenom, titre, sousTitre, signeLe, ongletsSansLien = [], children } = p;
  const contexte: ContexteEspace = p.contexte ?? {
    mode: "apporteur",
    id,
    jeton: p.jeton ?? "",
    base: p.base,
  };
  const enConsole = estConsole(contexte);
  const jeton = enConsole ? "" : (p.jeton ?? "");
  const lien = (o: Onglet): string | null =>
    enConsole && ongletsSansLien.includes(o) ? null : lienOnglet(contexte, SUFFIXES[o]);

  const visibles = ongletsVisibles();
  const simplifie = menuSimplifie();
  const actifMenu = simplifie ? entreeDuMenu(actif) : actif;
  // Barre du bas : les mêmes quatre entrées qu'avant. « Ma page web » (DS-27) n'y entre pas : à 360 px,
  // cinq cases de 72 px ne portent pas « Commissions » (90 px à 14 px) ; elle est dans l'en-tête et dans le pied.
  const dansLeBas = simplifie
    ? visibles.filter((o) => o !== "documents" && o !== "mapage")
    : visibles.filter((o) => !["factures", "aide", "mapage", "supports"].includes(o));
  const horsBarre = visibles.filter((o) => !dansLeBas.includes(o));
  const travail = visibles.filter((o) => TRAVAIL.includes(o));
  const ressources = visibles.filter((o) => !TRAVAIL.includes(o) && o !== "documents");
  const aMonCompte = visibles.includes("documents");

  const sousOnglets: OngletSouligne[] = [];
  const entree = entreeDuMenu(actif);
  if (simplifie && !p.sousOngletsParLaVue && (entree === "commissions" || entree === "documents")) {
    const table: Partial<Record<Onglet, string>> = SOUS_ONGLETS[entree];
    for (const cle of Object.keys(table) as Onglet[]) {
      if (cle === "challenge" && !challengesEspaceActifs()) continue;
      sousOnglets.push({
        href: lien(cle),
        libelle: table[cle] ?? ONGLETS[cle],
        actif: cle === actif,
      });
    }
  }

  const depuis = moisAnnee(signeLe);
  const colonne = enConsole ? "min-h-[640px]" : "sticky top-4 h-[calc(100dvh-2rem)]";
  const rangees =
    dansLeBas.length >= 5
      ? "max-[359px]:h-[calc(96px+env(safe-area-inset-bottom))] max-[359px]:grid-flow-row max-[359px]:auto-cols-auto max-[359px]:auto-rows-[48px] max-[359px]:grid-cols-3"
      : dansLeBas.length === 4
        ? "max-[359px]:h-[calc(96px+env(safe-area-inset-bottom))] max-[359px]:grid-flow-row max-[359px]:auto-cols-auto max-[359px]:auto-rows-[48px] max-[359px]:grid-cols-2"
        : "";

  const groupe = (titreGroupe: string, liste: Onglet[]) =>
    liste.length === 0 ? null : (
      <div className="mt-5">
        <p className="text-mocha-fg-muted px-2 text-[18px] font-bold">{titreGroupe}</p>
        <ul className="mt-1 flex flex-col gap-1">
          {liste.map((o) => (
            <li key={o}>
              <LienPanneau o={o} actif={o === actifMenu} href={lien(o)} />
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <div
      className={`bg-bg text-fg ${enConsole ? "min-h-[640px]" : "min-h-dvh"} min-[900px]:grid min-[900px]:grid-cols-[300px_1fr]`}
    >
      <a href="#contenu" className="sr-only focus:not-sr-only">
        {T.aller}
      </a>

      {/* Ordinateur : le panneau mocha flottant. */}
      <aside className="hidden p-4 min-[900px]:block">
        <div
          className={`bg-mocha text-mocha-fg flex flex-col overflow-y-auto rounded-2xl p-5 ${OMBRE_PANNEAU} ${colonne}`}
        >
          <p className="text-mocha-fg-muted text-[18px] font-bold">{T.marque}</p>
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-white/10 p-3">
            <PastilleInitiales nom={prenom} className="size-14 text-[22px]" />
            <div className="min-w-0">
              <p className="truncate text-[20px] font-extrabold">{prenom}</p>
              {depuis ? (
                <p className="text-mocha-fg-muted text-[18px]">{T.depuis(depuis)}</p>
              ) : null}
            </div>
          </div>
          {!enConsole && visibles.includes("entreprises") && lien("entreprises") !== null ? (
            <BoutonPrincipal href={`${lien("entreprises")}#declarer`} className="mt-3 w-full">
              <Icone nom="declarer" taille={22} />
              {T.declarer}
            </BoutonPrincipal>
          ) : null}
          <nav aria-label={T.menu}>
            {groupe(T.groupeTravail, travail)}
            {groupe(T.groupeRessources, ressources)}
          </nav>
          <div className="mt-auto flex flex-col gap-1 pt-6">
            {aMonCompte ? (
              <LienPanneau
                o="documents"
                actif={"documents" === actifMenu}
                href={lien("documents")}
              />
            ) : null}
            {enConsole ? null : <Deconnexion id={id} jeton={jeton} surMocha />}
          </div>
        </div>
      </aside>

      {/* Téléphone : l'en-tête, de hauteur fixe. */}
      <header
        className={`bg-mocha text-mocha-fg ${enConsole ? "relative" : "sticky top-0"} z-20 flex h-14 items-center justify-between px-4 min-[900px]:hidden`}
      >
        <p className="text-[18px] font-bold">{T.marque}</p>
        <div className="flex items-center gap-1">
          {simplifie && visibles.includes("mapage") && lien("mapage") !== null ? (
            <a
              href={lien("mapage") ?? undefined}
              aria-label={libelle("mapage", false)}
              aria-current={actifMenu === "mapage" ? "page" : undefined}
              className={`flex size-12 items-center justify-center rounded-xl ${actifMenu === "mapage" ? "bg-terracotta text-white" : ""}`}
            >
              <Icone nom={ICONE.mapage} taille={24} />
            </a>
          ) : null}
          {visibles.includes("aide") && lien("aide") !== null ? (
            <a
              href={lien("aide") ?? undefined}
              className="flex min-h-[48px] items-center px-3 text-[18px] font-semibold"
            >
              {T.aide}
            </a>
          ) : null}
          {aMonCompte && lien("documents") !== null ? (
            <a
              href={lien("documents") ?? undefined}
              aria-label={changementEmailActif() ? MENU_DOCUMENTS_RENOMME.long : T.monCompte}
              aria-current={actifMenu === "documents" ? "page" : undefined}
              className="flex size-12 items-center justify-center"
            >
              <PastilleInitiales nom={prenom} />
            </a>
          ) : null}
        </div>
      </header>

      <main
        id="contenu"
        className="mx-auto w-full max-w-5xl px-4 pt-6 pb-32 text-[clamp(1.125rem,1.05rem+0.3vw,1.25rem)] min-[900px]:px-10 min-[900px]:pb-12"
      >
        <h1 className="text-[clamp(2.25rem,1.6rem+2vw,3.5rem)] leading-tight font-extrabold">
          {titre}
        </h1>
        {sousTitre ? <p className="mt-1 text-[1.125rem] opacity-80">{sousTitre}</p> : null}
        {sousOnglets.length > 1 ? (
          <div className="mt-4">
            <OngletsSoulignes etiquette={SOUS_ONGLETS.titre} onglets={sousOnglets} />
          </div>
        ) : null}
        {children}

        {/* Téléphone : le pied, avec ce que la barre du bas ne porte pas, et la déconnexion. */}
        <footer className="border-border mt-10 border-t pt-4 min-[900px]:hidden">
          {horsBarre.length > 0 ? (
            <nav aria-label={T.autresPages}>
              <ul className="flex flex-col">
                {horsBarre.map((o) =>
                  lien(o) === null ? null : (
                    <li key={o}>
                      <a
                        href={lien(o) ?? undefined}
                        aria-current={o === actifMenu ? "page" : undefined}
                        className="text-fg flex min-h-[48px] items-center gap-3 text-[18px] font-semibold"
                      >
                        <Icone nom={ICONE[o]} taille={22} />
                        {libelle(o, false)}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </nav>
          ) : null}
          {enConsole ? null : <Deconnexion id={id} jeton={jeton} surMocha={false} />}
        </footer>
        {/* Toutes largeurs : les pages légales, sans fuite du lien personnel. */}
        {enConsole ? null : (
          <LiensLegaux className="border-border mt-10 border-t pt-4 min-[900px]:mt-12" />
        )}
      </main>

      {/* Téléphone : la barre du bas. */}
      <nav
        aria-label={T.menu}
        className={`bg-mocha ${enConsole ? "sticky" : "fixed"} inset-x-0 bottom-0 z-20 grid h-[calc(64px+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col pb-[env(safe-area-inset-bottom)] min-[900px]:hidden ${rangees}`}
      >
        {dansLeBas.map((o) => (
          <LienBarre key={o} o={o} actif={o === actifMenu} href={lien(o)} />
        ))}
      </nav>
    </div>
  );
}
