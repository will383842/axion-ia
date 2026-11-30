// Le CADRE de l'espace apporteur : barre latérale sur ordinateur, barre du haut et
// onglets sur téléphone. Composant SERVEUR : aucun JavaScript client envoyé au
// navigateur, les liens sont de simples <a>. Les hauteurs sont fixes (h-14,
// h-[64px]) pour un CLS nul ; aucune image ni police nouvelle.

import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";

import { seDeconnecterAction } from "./actions-deconnexion";
import { icone } from "./Coquille";
import { ONGLETS, TEXTES_ESPACE, type Onglet } from "./textes-espace";

/** Les tracés SVG de chaque onglet (24 × 24). */
const ICONES: Record<Onglet, string> = {
  accueil: "M3 11l9-8 9 8v10h-6v-6H9v6H3z",
  entreprises: "M4 21V5h10v16M14 9h6v12M8 9h2M8 13h2M8 17h2",
  commissions: "M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H6",
  stats: "M4 20V10M10 20V4M16 20v-7M2 20h20",
  challenge: "M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 6h3v2a3 3 0 01-3 3M7 6H4v2a3 3 0 003 3",
  documents: "M6 2h9l5 5v15H6zM14 2v6h6",
  factures: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6",
  aide: "M12 22a10 10 0 100-20 10 10 0 000 20zM9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01",
};

const QUITTER = "M15 3h5v18h-5M10 17l5-5-5-5M15 12H3";

/** Les adresses de chaque onglet, sous l'espace personnel (id + jeton). */
function chemins(base: string): Record<Onglet, string> {
  return {
    accueil: base,
    entreprises: `${base}/entreprises`,
    commissions: `${base}/mes-commissions`,
    stats: `${base}/stats`,
    challenge: `${base}/challenge`,
    documents: `${base}/documents`,
    factures: `${base}/factures`,
    aide: `${base}/aide`,
  };
}

/**
 * Les onglets visibles, dans l'ordre du menu. Commissions, stats et factures
 * suivent l'interrupteur « Mes commissions » ; challenge suit le sien.
 */
export function ongletsVisibles(): Onglet[] {
  const commissions = mesCommissionsActive();
  const onglets: Onglet[] = ["accueil", "entreprises"];
  if (commissions) onglets.push("commissions", "stats");
  if (challengesEspaceActifs()) onglets.push("challenge");
  onglets.push("documents");
  if (commissions) onglets.push("factures");
  onglets.push("aide");
  return onglets;
}

/** La marque, avec le « · » dans le terracotta lisible sur le fond mocha. */
function Marque() {
  const [avant = "", apres = ""] = TEXTES_ESPACE.marque.split("·");
  return (
    <p className="text-[18px] font-bold tracking-[0.08em] uppercase">
      {avant}
      <span className="text-terracotta-on-mocha">·</span>
      {apres}
    </p>
  );
}

/** Un lien de la colonne d'ordinateur. */
function LienAside({ onglet, actif, href }: { onglet: Onglet; actif: boolean; href: string }) {
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 text-[16px] font-semibold ${
        actif ? "bg-terracotta text-white" : "text-mocha-fg-muted hover:bg-white/10"
      }`}
    >
      {icone(ICONES[onglet], "h-6 w-6")}
      <span>{ONGLETS[onglet]}</span>
    </a>
  );
}

/** Un onglet de la barre du bas, sur téléphone. */
function LienOnglet({ onglet, actif, href }: { onglet: Onglet; actif: boolean; href: string }) {
  return (
    <a
      href={href}
      aria-current={actif ? "page" : undefined}
      className={`flex flex-col items-center justify-center gap-1 text-[11px] ${
        actif ? "text-terracotta-on-mocha" : "text-mocha-fg-muted"
      }`}
    >
      {icone(ICONES[onglet], "h-6 w-6")}
      <span>{ONGLETS[onglet]}</span>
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
}: {
  id: string;
  jeton: string;
  court?: boolean;
}) {
  return (
    <form action={seDeconnecterAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <button
        type="submit"
        className="text-mocha-fg-muted flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-[15px] font-semibold hover:bg-white/10"
      >
        {icone(QUITTER, "h-5 w-5")}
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
  jeton: string;
  prenom: string;
  titre: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const { actif, base, id, jeton, prenom, titre, children } = p;
  const CHEMIN: Record<Onglet, string> = chemins(base);
  const visibles = ongletsVisibles();
  // Les onglets du bas : tout sauf factures et aide (six au plus, toujours).
  const dansLeBas = visibles.filter((o) => o !== "factures" && o !== "aide");
  const initiale = prenom.trim().charAt(0).toUpperCase() || "·";

  return (
    <div className="bg-bg text-fg min-h-dvh min-[900px]:grid min-[900px]:grid-cols-[260px_1fr]">
      <a href="#contenu" className="sr-only focus:not-sr-only">
        Aller au contenu
      </a>

      {/* Ordinateur : la colonne de navigation, fixe. */}
      <aside className="bg-mocha text-mocha-fg sticky top-0 hidden h-dvh flex-col p-5 min-[900px]:flex">
        <Marque />
        <nav aria-label={TEXTES_ESPACE.menu} className="mt-8 flex flex-col gap-1">
          {visibles.map((onglet) => (
            <LienAside
              key={onglet}
              onglet={onglet}
              actif={onglet === actif}
              href={CHEMIN[onglet]}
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
            <span className="text-[15px] font-semibold">{prenom}</span>
          </div>
          <FormDeconnexion id={id} jeton={jeton} />
        </div>
      </aside>

      {/* Téléphone : la barre du haut, de hauteur fixe. */}
      <header className="bg-mocha text-mocha-fg sticky top-0 z-20 flex h-14 items-center justify-between px-4 min-[900px]:hidden">
        <Marque />
        <div className="flex items-center gap-1">
          {visibles.includes("factures") ? (
            <a
              href={CHEMIN.factures}
              aria-label={ONGLETS.factures}
              className="flex h-11 w-11 items-center justify-center"
            >
              {icone(ICONES.factures, "h-6 w-6")}
            </a>
          ) : null}
          <a
            href={CHEMIN.aide}
            aria-label={ONGLETS.aide}
            className="flex h-11 w-11 items-center justify-center"
          >
            {icone(ICONES.aide, "h-6 w-6")}
          </a>
          <FormDeconnexion id={id} jeton={jeton} court />
        </div>
      </header>

      <main
        id="contenu"
        className="mx-auto w-full max-w-5xl px-4 pt-5 pb-28 min-[900px]:px-10 min-[900px]:pb-12"
      >
        <h1 className="font-serif text-[28px] leading-tight font-medium">{titre}</h1>
        {children}
      </main>

      {/* Téléphone : les onglets du bas, sans factures ni aide. */}
      <nav
        aria-label={TEXTES_ESPACE.menu}
        className="bg-mocha fixed inset-x-0 bottom-0 z-20 grid h-[calc(64px+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col pb-[env(safe-area-inset-bottom)] min-[900px]:hidden"
      >
        {dansLeBas.map((onglet) => (
          <LienOnglet key={onglet} onglet={onglet} actif={onglet === actif} href={CHEMIN[onglet]} />
        ))}
      </nav>
    </div>
  );
}
