// Le CADRE de l'espace apporteur : barre latérale sur ordinateur, barre du haut et
// onglets sur téléphone. Composant SERVEUR : aucun JavaScript client envoyé au
// navigateur, les liens sont de simples <a>. Les hauteurs sont fixes (h-14,
// h-[64px]) pour un CLS nul ; aucune image ni police nouvelle.

import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { changementEmailActif } from "@/features/apporteurs-reseau/interrupteur-changement-email";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";

import { seDeconnecterAction } from "./actions-deconnexion";
import { CadreV10, type Bandeau } from "./_v10/CadreV10";
import { LiensLegaux } from "./_communs/LiensLegaux";
import { icone } from "./Coquille";
import { estConsole, lienOnglet, type ContexteEspace } from "./_vues/contexte";
import {
  MENU_COURT,
  MENU_DOCUMENTS_RENOMME,
  MENU_LONG,
  ONGLETS,
  SOUS_ONGLETS,
  TEXTES_ESPACE,
  type Onglet,
  type OngletMenu,
} from "./textes-espace";

/** Assemble des classes : les valeurs fausses sont ignorées, aucun espace en trop (le HTML d'avant reste identique). */
function classes(...p: (string | false)[]): string {
  return p.filter(Boolean).join(" ");
}

/** Les tracés SVG de chaque onglet (24 × 24). */
const ICONES: Record<Onglet, string> = {
  accueil: "M3 11l9-8 9 8v10h-6v-6H9v6H3z",
  entreprises: "M4 21V5h10v16M14 9h6v12M8 9h2M8 13h2M8 17h2",
  mapage: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  commissions: "M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H6",
  stats: "M4 20V10M10 20V4M16 20v-7M2 20h20",
  challenge: "M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 6h3v2a3 3 0 01-3 3M7 6H4v2a3 3 0 003 3",
  documents: "M6 2h9l5 5v15H6zM14 2v6h6",
  supports: "M3 6h18v12H3zM7 10h5M7 14h3M15 10h2v4h-2z",
  factures: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6",
  aide: "M12 22a10 10 0 100-20 10 10 0 000 20zM9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01",
};

const QUITTER = "M15 3h5v18h-5M10 17l5-5-5-5M15 12H3";

/** La fin de l'adresse de chaque onglet, sous l'espace (le début est `base`). */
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

/** Les adresses de chaque onglet, sous l'espace personnel (id + jeton) ou sous la console. */
function chemins(base: string, contexte?: ContexteEspace): Record<Onglet, string> {
  const ctx: ContexteEspace = contexte ?? { mode: "apporteur", id: "", jeton: "", base };
  const sortie = {} as Record<Onglet, string>;
  for (const o of Object.keys(SUFFIXES) as Onglet[]) sortie[o] = lienOnglet(ctx, SUFFIXES[o]);
  return sortie;
}

/**
 * Les onglets visibles, dans l'ordre du menu. Commissions, stats et factures
 * suivent l'interrupteur « Mes commissions » ; challenge suit le sien.
 */
export function ongletsVisibles(): Onglet[] {
  const commissions = mesCommissionsActive();
  if (menuSimplifie()) {
    // « Ma page web » juste après « Accueil » (DS-27). « Mes supports » seulement si la carte ou les fiches sont allumées,
    // « Mes commissions » suit son interrupteur, « Mon compte » (l'adresse /documents) est toujours là.
    const menu: Onglet[] = ["accueil", "mapage", "entreprises"];
    if (carteVisiteActive() || supportsFichesActifs()) menu.push("supports");
    if (commissions) menu.push("commissions");
    menu.push("documents");
    return menu;
  }
  const onglets: Onglet[] = ["accueil", "entreprises", "mapage"];
  if (commissions) onglets.push("commissions", "stats");
  if (challengesEspaceActifs()) onglets.push("challenge");
  onglets.push("documents");
  if (carteVisiteActive()) onglets.push("supports");
  if (commissions) onglets.push("factures");
  onglets.push("aide");
  return onglets;
}

/**
 * Le menu à cinq entrées est derrière l'interrupteur des fiches : ÉTEINT, l'espace reste tel qu'il était.
 */
export function menuSimplifie(): boolean {
  return supportsFichesActifs();
}

/** L'entrée du menu simplifié qui porte une page : factures et stats sont sous « Mes commissions », etc. */
export function entreeDuMenu(actif: Onglet): OngletMenu {
  if (actif === "stats" || actif === "factures") return "commissions";
  if (actif === "aide" || actif === "challenge") return "documents";
  return actif;
}

function libelleMenu(o: Onglet, court: boolean): string {
  if (!menuSimplifie()) return ONGLETS[o];
  if (o === "documents" && changementEmailActif()) {
    return court ? MENU_DOCUMENTS_RENOMME.court : MENU_DOCUMENTS_RENOMME.long;
  }
  return (court ? MENU_COURT : MENU_LONG)[o as OngletMenu] ?? ONGLETS[o];
}

/** La marque, avec le « · » dans le terracotta lisible sur le fond mocha. */
function Marque() {
  if (menuSimplifie()) {
    return <p className="text-[17px] font-bold whitespace-nowrap">{TEXTES_ESPACE.marqueCom}</p>;
  }
  const [avant = "", apres = ""] = TEXTES_ESPACE.marque.split("·");
  return (
    <p className="text-[18px] font-bold tracking-[0.08em] uppercase">
      {avant}
      <span className="text-terracotta-on-mocha">·</span>
      {apres}
    </p>
  );
}

/** Les liens sous le titre, dans le menu simplifié : les pages qui n'ont plus d'entrée de menu. */
function sousOngletsDe(
  entree: OngletMenu,
  lien: (o: Onglet) => string | null,
): { cle: Onglet; libelle: string; href: string | null }[] {
  if (entree !== "commissions" && entree !== "documents") return [];
  const table: Partial<Record<Onglet, string>> = SOUS_ONGLETS[entree];
  const sortie: { cle: Onglet; libelle: string; href: string | null }[] = [];
  for (const cle of Object.keys(table) as Onglet[]) {
    if (cle === "challenge" && !challengesEspaceActifs()) continue;
    sortie.push({ cle, libelle: table[cle] ?? ONGLETS[cle], href: lien(cle) });
  }
  return sortie;
}

/** Un lien de la colonne d'ordinateur. */
function LienAside({
  onglet,
  actif,
  href,
}: {
  onglet: Onglet;
  actif: boolean;
  href: string | null;
}) {
  const libelle = libelleMenu(onglet, false);
  if (href === null) {
    return (
      <span
        className={`text-mocha-fg-muted flex min-h-[48px] items-center gap-3 rounded-xl px-3 ${menuSimplifie() ? "text-[18px]" : "text-[16px]"} font-semibold opacity-60`}
      >
        {icone(ICONES[onglet], "h-6 w-6")}
        <span>{libelle}</span>
      </span>
    );
  }
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 ${menuSimplifie() ? "text-[18px]" : "text-[16px]"} font-semibold ${
        actif ? "bg-terracotta text-white" : "text-mocha-fg-muted hover:bg-white/10"
      }`}
    >
      {icone(ICONES[onglet], "h-6 w-6")}
      <span>{libelle}</span>
    </a>
  );
}

/**
 * Sous 360 px, 5 onglets ou plus ne tiennent plus sur une rangée (« Commissions » seul fait ~69 px
 * pour une case de ~53 px à 320 px) : la barre passe sur deux rangées de trois cases de 44 px, sans
 * réduire les libellés. À 360 px et plus, rien ne change.
 */
const DEUX_RANGEES_CLASSES =
  "max-[359px]:h-[calc(88px+env(safe-area-inset-bottom))] max-[359px]:auto-cols-auto max-[359px]:auto-rows-[44px] max-[359px]:grid-flow-row max-[359px]:grid-cols-3";

/** Un onglet de la barre du bas, sur téléphone. */
function LienOnglet({
  onglet,
  actif,
  href,
}: {
  onglet: Onglet;
  actif: boolean;
  href: string | null;
}) {
  const libelle = libelleMenu(onglet, true);
  // Menu simplifié : 13 px dès 360 px, 12 px en dessous (quatre cases, jamais d'icône seule).
  const taille = menuSimplifie() ? "text-[12px] min-[360px]:text-[13px]" : "text-[11px]";
  if (href === null) {
    return (
      <span
        className={`text-mocha-fg-muted flex flex-col items-center justify-center gap-1 ${taille} opacity-60 max-[359px]:gap-0.5`}
      >
        {icone(ICONES[onglet], "h-6 w-6")}
        <span>{libelle}</span>
      </span>
    );
  }
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`flex flex-col items-center justify-center gap-1 ${taille} max-[359px]:gap-0.5 ${
        actif ? "text-terracotta-on-mocha" : "text-mocha-fg-muted"
      }`}
    >
      {icone(ICONES[onglet], "h-6 w-6")}
      <span>{libelle}</span>
    </a>
  );
}

/**
 * La déconnexion : deux champs cachés (id + jeton) et un bouton dont le nom
 * accessible est le texte visible (« Se déconnecter », « Quitter » dans
 * l'en-tête). Aucun aria-label : il contredirait le libellé affiché (WCAG 2.5.3).
 */
function FormDeconnexion({
  id,
  jeton,
  court = false,
  serre = false,
}: {
  id: string;
  jeton: string;
  court?: boolean;
  /** En-tête du téléphone, menu simplifié : sous 400 px, sans icône et à marges serrées (place de « Ma page web »). */
  serre?: boolean;
}) {
  return (
    <form action={seDeconnecterAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <button
        type="submit"
        className={classes(
          `text-mocha-fg-muted flex min-h-[44px] items-center gap-2 rounded-xl px-3 ${menuSimplifie() ? "text-[18px]" : "text-[15px]"} font-semibold hover:bg-white/10`,
          serre && "max-[399px]:px-2",
        )}
      >
        {serre ? (
          <span aria-hidden="true" className="max-[399px]:hidden">
            {icone(QUITTER, "h-5 w-5")}
          </span>
        ) : (
          icone(QUITTER, "h-5 w-5")
        )}
        <span>{court ? TEXTES_ESPACE.quitterCourt : TEXTES_ESPACE.quitter}</span>
      </button>
    </form>
  );
}

/** Le cadre commun des pages de l'espace apporteur. */
export function EspaceCadre(p: {
  actif: Onglet;
  base: string;
  id: string;
  /** Le jeton de l'apporteur. Absent en vue administrateur : il n'existe alors nulle part. */
  jeton?: string;
  prenom: string;
  titre: string;
  /** Nouvel espace seulement : la contresignature, pour « depuis … ». L'espace actuel l'ignore. */
  signeLe?: Date | string | null | undefined;
  /** Nouvel espace seulement : la page est « Mes réseaux et outils ». */
  surOutils?: boolean;
  /** Nouvel espace seulement : la page est « Trouver des entreprises » ; son entrée seule est marquée. */
  surTrouver?: boolean;
  /** Une ligne sous le titre (« Ma page web : pour booster votre visibilité »). */
  sousTitre?: string;
  /** Nouvel espace seulement : le titre posé sur un bandeau de tête. L'espace actuel l'ignore. */
  bandeau?: Bandeau;
  /** Nouvel espace seulement : la vue écrit elle-même le titre dans son bloc de tête. */
  titreDansLaVue?: boolean;
  /** Nouvel espace seulement : la vue pose elle-même les sous-onglets, sous son bloc de tête. */
  sousOngletsParLaVue?: boolean;
  /**
   * Absent : l'espace de l'apporteur, rendu exactement comme avant. `console` : la vue
   * administrateur en lecture seule : aucun formulaire, aucune déconnexion, liens sous
   * `contexte.base`.
   */
  contexte?: ContexteEspace;
  /** Vue administrateur seulement : les onglets sans page console, rendus sans lien. */
  ongletsSansLien?: readonly Onglet[];
  children: React.ReactNode;
}): React.JSX.Element {
  if (espaceV10Pour(p.id)) return <CadreV10 {...p} />; // V10 : interrupteur éteint = ce fichier tel quel
  const { actif, id, prenom, titre, sousTitre, contexte, ongletsSansLien = [], children } = p;
  const base = contexte?.base ?? p.base;
  const enConsole = contexte !== undefined && estConsole(contexte);
  // Hors console, `jeton` vient de l'apporteur ; en console, on n'en lit jamais.
  const jeton = enConsole ? "" : (p.jeton ?? "");
  const CHEMIN: Record<Onglet, string> = chemins(base, contexte);
  const lien = (o: Onglet): string | null =>
    enConsole && ongletsSansLien.includes(o) ? null : CHEMIN[o];
  const visibles = ongletsVisibles();
  // Les onglets du bas : tout sauf factures, aide, « Ma page web » et « Supports » (six au plus, toujours ;
  // « Supports » vit dans la colonne d'ordinateur et se rejoint depuis « Documents » sur téléphone).
  const simplifie = menuSimplifie();
  // Menu simplifié : « Ma page web » (DS-27) reste HORS de la barre du bas, qui garde quatre cases :
  // à 360 px, cinq cases de 72 px ne portent pas « Commissions » (84 px à 13 px) ni « Entreprises » (71,5 px) ;
  // elle se rejoint par l'icône de l'en-tête.
  const dansLeBas = simplifie
    ? visibles.filter((o) => o !== "documents" && o !== "mapage")
    : visibles.filter(
        (o) => o !== "factures" && o !== "aide" && o !== "mapage" && o !== "supports",
      );
  const entree = entreeDuMenu(actif);
  const actifMenu = simplifie ? entree : actif;
  const sousOnglets = simplifie ? sousOngletsDe(entree, lien) : [];
  const DEUX_RANGEES = dansLeBas.length >= 5 ? DEUX_RANGEES_CLASSES : "";
  // En-tête du téléphone : « Ma page web » (DS-27) y est une icône ; la place se prend sur les marges, sous 400 px.
  const avecMapageEnTete = simplifie && visibles.includes("mapage") && lien("mapage") !== null;
  const initiale = prenom.trim().charAt(0).toUpperCase() || "·";

  return (
    <div
      className={
        enConsole
          ? "bg-bg text-fg min-h-[640px] min-[900px]:grid min-[900px]:grid-cols-[260px_1fr]"
          : "bg-bg text-fg min-h-dvh min-[900px]:grid min-[900px]:grid-cols-[260px_1fr]"
      }
    >
      <a href="#contenu" className="sr-only focus:not-sr-only">
        Aller au contenu
      </a>

      {/* Ordinateur : la colonne de navigation, fixe. */}
      <aside
        className={
          enConsole
            ? "bg-mocha text-mocha-fg hidden h-auto min-h-[640px] flex-col p-5 min-[900px]:flex"
            : "bg-mocha text-mocha-fg sticky top-0 hidden h-dvh flex-col p-5 min-[900px]:flex"
        }
      >
        <Marque />
        <nav aria-label={TEXTES_ESPACE.menu} className="mt-8 flex flex-col gap-1">
          {visibles.map((onglet) => (
            <LienAside
              key={onglet}
              onglet={onglet}
              actif={onglet === actifMenu}
              href={lien(onglet)}
            />
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3 pt-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="bg-terracotta grid h-10 w-10 place-items-center rounded-full font-bold text-white"
            >
              {initiale}
            </span>
            <span className={`${simplifie ? "text-[18px]" : "text-[15px]"} font-semibold`}>
              {prenom}
            </span>
          </div>
          {enConsole ? null : <FormDeconnexion id={id} jeton={jeton} />}
        </div>
      </aside>

      {/* Téléphone : la barre du haut, de hauteur fixe. */}
      <header
        className={
          enConsole
            ? classes(
                "bg-mocha text-mocha-fg relative flex h-14 items-center justify-between px-4 min-[900px]:hidden",
                avecMapageEnTete && "max-[399px]:px-3",
              )
            : classes(
                "bg-mocha text-mocha-fg sticky top-0 z-20 flex h-14 items-center justify-between px-4 min-[900px]:hidden",
                avecMapageEnTete && "max-[399px]:px-3",
              )
        }
      >
        <Marque />
        <div className="flex items-center gap-1 max-[359px]:gap-0">
          {avecMapageEnTete ? (
            <a
              href={lien("mapage") ?? undefined}
              aria-label={MENU_LONG.mapage}
              aria-current={entree === "mapage" ? "page" : undefined}
              className={`flex h-11 w-11 items-center justify-center rounded-xl max-[359px]:w-9 ${entree === "mapage" ? "bg-terracotta text-white" : ""}`}
            >
              {icone(ICONES.mapage, "h-6 w-6")}
            </a>
          ) : null}
          {simplifie && lien("documents") !== null ? (
            <a
              href={lien("documents") ?? undefined}
              aria-current={entree === "documents" ? "page" : undefined}
              className={classes(
                "flex min-h-[44px] items-center px-2 text-[18px] font-semibold underline-offset-4 aria-[current=page]:underline",
                avecMapageEnTete && "max-[399px]:px-1",
              )}
            >
              {changementEmailActif() ? MENU_DOCUMENTS_RENOMME.court : MENU_COURT.documents}
            </a>
          ) : null}
          {simplifie ? null : visibles.includes("factures") && lien("factures") !== null ? (
            <a
              href={lien("factures") ?? undefined}
              aria-label={ONGLETS.factures}
              className="flex h-11 w-11 items-center justify-center max-[359px]:w-9"
            >
              {icone(ICONES.factures, "h-6 w-6")}
            </a>
          ) : null}
          {!simplifie && lien("mapage") !== null ? (
            <a
              href={lien("mapage") ?? undefined}
              aria-label={ONGLETS.mapage}
              className="flex h-11 w-11 items-center justify-center max-[359px]:w-9"
            >
              {icone(ICONES.mapage, "h-6 w-6")}
            </a>
          ) : null}
          {!simplifie && lien("aide") !== null ? (
            <a
              href={lien("aide") ?? undefined}
              aria-label={ONGLETS.aide}
              className="flex h-11 w-11 items-center justify-center max-[359px]:w-9"
            >
              {icone(ICONES.aide, "h-6 w-6")}
            </a>
          ) : null}
          {enConsole ? null : (
            <FormDeconnexion id={id} jeton={jeton} court serre={avecMapageEnTete} />
          )}
        </div>
      </header>

      <main
        id="contenu"
        className="mx-auto w-full max-w-5xl px-4 pt-5 pb-28 min-[900px]:px-10 min-[900px]:pb-12"
      >
        <h1
          className={
            simplifie
              ? "font-serif text-[36px] leading-tight font-medium min-[900px]:text-[44px]"
              : "font-serif text-[28px] leading-tight font-medium"
          }
        >
          {titre}
        </h1>
        {sousTitre ? <p className="text-fg-soft mt-1 text-[16px]">{sousTitre}</p> : null}
        {sousOnglets.length > 1 ? (
          <nav aria-label={SOUS_ONGLETS.titre} className="mt-4 flex flex-wrap gap-2">
            {sousOnglets.map((o) =>
              o.href === null ? (
                <span
                  key={o.cle}
                  className="border-border text-fg-soft inline-flex min-h-[48px] items-center rounded-full border px-4 text-[18px] font-semibold"
                >
                  {o.libelle}
                </span>
              ) : (
                <a
                  key={o.cle}
                  href={o.href}
                  aria-current={o.cle === actif ? "page" : undefined}
                  className="border-border text-fg aria-[current=page]:bg-terracotta inline-flex min-h-[48px] items-center rounded-full border px-4 text-[18px] font-semibold aria-[current=page]:border-transparent aria-[current=page]:text-white"
                >
                  {o.libelle}
                </a>
              ),
            )}
          </nav>
        ) : null}
        {children}
        {/* Les pages légales, sans fuite du lien personnel. */}
        {enConsole ? null : <LiensLegaux className="border-border mt-10 border-t pt-4" />}
      </main>

      {/* Téléphone : les onglets du bas, sans factures ni aide. */}
      <nav
        aria-label={TEXTES_ESPACE.menu}
        className={
          enConsole
            ? `bg-mocha sticky inset-x-0 bottom-0 z-20 grid h-[calc(64px+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col pb-[env(safe-area-inset-bottom)] min-[900px]:hidden ${DEUX_RANGEES}`
            : `bg-mocha fixed inset-x-0 bottom-0 z-20 grid h-[calc(64px+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col pb-[env(safe-area-inset-bottom)] min-[900px]:hidden ${DEUX_RANGEES}`
        }
      >
        {dansLeBas.map((onglet) => (
          <LienOnglet
            key={onglet}
            onglet={onglet}
            actif={onglet === actifMenu}
            href={lien(onglet)}
          />
        ))}
      </nav>
    </div>
  );
}
