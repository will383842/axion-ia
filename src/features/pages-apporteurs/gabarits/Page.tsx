/**
 * Choisit le gabarit par famille, pose le cadre et les données structurées. Composant serveur.
 * Un gabarit est chargé par son NOM (`./Argent.tsx`, `./Guide.tsx`…) : les lots 0b ajoutent leurs fichiers sans
 * toucher à celui-ci. Tête et pied de page : ceux du site.
 */
import type { ComponentType } from "react";

import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

import type { Contexte } from "../blocs/Bloc";
import type { Moment } from "../blocs/EnCeMoment";
import type { Cible } from "../blocs/Liens";
import { chiffresPages, type ChiffresPages } from "../chiffres";
import { developper } from "../jetons";
import { NOM_GABARIT } from "../registre";
import {
  donneesStructurees,
  lireEnCeMoment,
  miseAJourDesChallenges,
  SLUG_CHALLENGES,
} from "../seo";
import type { EntreeRegistre, Famille, PageApporteur } from "../types";

export const CLE_FEUILLE = "pages-apporteurs";

/** Le contexte, avec le bloc « en ce moment » de la seule page des challenges. */
export type ContextePage = Contexte & { moment?: Moment };

/** Dite quand « Premiers pas » est lisible ; sinon l'accroche écrite de la page reste. */
const ACCROCHE_ARRIVEE = "Dès votre arrivée, un premier challenge vous attend.";

export interface ProprietesGabarit {
  ctx: ContextePage;
  entree: EntreeRegistre;
}

/** Feuilles des lots 0b : chargées seulement pour leurs familles. */
const FEUILLE_DE_FAMILLE: Readonly<Partial<Record<Famille, string>>> = {
  guide: "pages-apporteurs-b1",
  question: "pages-apporteurs-b1",
  comparatif: "pages-apporteurs-b1",
  sommaire: "pages-apporteurs-b1",
  profil: "pages-apporteurs-b2",
  metier: "pages-apporteurs-b2",
  situation: "pages-apporteurs-b2",
};

async function casLies(page: PageApporteur): Promise<Contexte["cas"]> {
  const ids = [
    ...(page.casLies ?? []),
    ...page.liens.flatMap((l) => (l.type === "cas" ? [l.id] : [])),
  ];
  if (ids.length === 0) return [];
  const [{ casPublies }, { cheminCas }] = await Promise.all([
    import("@/lib/cas-concrets/publication"),
    import("@/lib/cas-concrets/seo"),
  ]);
  return casPublies()
    .filter((x) => ids.includes(x.id) || ids.includes(x.slug))
    .map((x) => ({
      id: ids.includes(x.id) ? x.id : x.slug,
      titre: x.titre,
      href: `/fr${cheminCas(x.slug)}`,
    }));
}

/** Un lien déjà montré dans le corps (sommaire ou cas concrets) n'est pas répété dans « À lire aussi ». */
export function liensSansDoublon(page: PageApporteur): PageApporteur["liens"] {
  const dansLeSommaire = new Set(
    page.sections.flatMap((s) =>
      s.bloc.type === "sommaire" ? s.bloc.themes.flatMap((t) => t.slugs) : [],
    ),
  );
  const casMontres = page.sections.some((s) => s.bloc.type === "cas-concrets");
  return page.liens.filter(
    (l) => !(l.type === "cas" && casMontres) && !(l.type === "page" && dansLeSommaire.has(l.slug)),
  );
}

export async function PageApporteurs({
  page: brute,
  entree,
  ouvertes = [],
  chiffres = chiffresPages(),
}: {
  page: PageApporteur;
  entree: EntreeRegistre;
  /** Pages ouvertes : les seules vers lesquelles un lien est rendu. */
  ouvertes?: ReadonlyArray<Cible>;
  chiffres?: ChiffresPages;
}) {
  const moment = brute.slug === SLUG_CHALLENGES ? await lireEnCeMoment() : null;
  const page = avecEspacesInsecables(
    developper(
      moment
        ? {
            ...brute,
            misAJour: miseAJourDesChallenges(brute.misAJour, moment),
            ...(moment.premiersPas ? { accroche: ACCROCHE_ARRIVEE } : {}),
          }
        : brute,
      chiffres,
    ),
  );
  const charge = (await import(`../gabarits/${NOM_GABARIT[entree.famille]}.tsx`)) as {
    default: ComponentType<ProprietesGabarit>;
  };
  const Gabarit = charge.default;
  const feuille = FEUILLE_DE_FAMILLE[entree.famille];
  const ctx: ContextePage = {
    page: { ...page, liens: liensSansDoublon(page) },
    c: chiffres,
    ouvertes,
    cas: await casLies(page),
    ...(moment ? { moment } : {}),
  };
  return (
    <div className="p27" data-refonte="2027" data-page={CLE_FEUILLE} data-gabarit={entree.famille}>
      <FeuillePages2027 />
      <FeuillePage2027 cle={CLE_FEUILLE} />
      <FeuillePage2027 cle="pages-apporteurs-v1" />
      {feuille ? <FeuillePage2027 cle={feuille} /> : null}
      <div className={`aa aa--${entree.famille}`}>
        <Gabarit ctx={ctx} entree={entree} />
      </div>
      {donneesStructurees(page, entree, ouvertes).map((n) => (
        <script
          key={`${String(n["@type"])}-${String(n["name"] ?? "")}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(n).replace(/</g, "\\u003c") }}
        />
      ))}
    </div>
  );
}
