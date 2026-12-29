/**
 * Console V10 — liste « À traiter » (lot IMP-17), rangée en sept familles. Composant SERVEUR, zéro
 * JavaScript. Une ligne par geste : libellé, aide, nombre, ancienneté du plus vieux quand elle est
 * connue, lien « Ouvrir ». Une file à zéro reste affichée (« Rien à traiter ») : on voit que le
 * contrôle a eu lieu. Une famille sans ligne le dit.
 */
import Link from "next/link";

import {
  FAMILLES_A_TRAITER,
  type AjoutATraiter,
  type FamilleATraiter,
} from "@/server/admin/apporteurs-complement-a-traiter";

import {
  CLES_FILES_A_TRAITER,
  FICHES_FILES_A_TRAITER,
  hrefDeFile,
  type CleFileATraiter,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

const FAMILLE_DE_FILE: Readonly<Record<CleFileATraiter, FamilleATraiter>> = {
  "a-qualifier": "Argent",
  "a-verser": "Argent",
  "demandes-non-rappelees": "Entreprises",
  "pages-web-a-valider": "Pages",
  "photos-a-valider": "Pages",
  "passage-quotidien-en-erreur": "Système",
};

export { FAMILLES_A_TRAITER, type AjoutATraiter, type FamilleATraiter };

const FAMILLE_SANS_LIGNE: Partial<Record<FamilleATraiter, string>> = {
  Challenges: "Les challenges sont éteints : rien n'est compté ici.",
};

/** Délai par défaut : au-delà de ce nombre de jours, le plus ancien est dit « en retard ». */
export const JOURS_AVANT_RETARD = 3;

/** Le virement est dû au plus tard 30 jours après l'encaissement (contrat). */
const DELAI_DE_FILE: Partial<Record<CleFileATraiter, number>> = { "a-verser": 30 };

export type LigneATraiter = Omit<AjoutATraiter, "href"> & {
  href: string | null;
  /** Lu sur les échéances : remplace le calcul en jours. */
  enRetard?: boolean | undefined;
};

export function anciennete(
  depuis: Date,
  maintenant: Date,
  delaiJours: number = JOURS_AVANT_RETARD,
  enRetard?: boolean,
): string {
  const jours = joursDepuis(depuis, maintenant);
  const suffixe = (enRetard ?? jours > delaiJours) ? " · en retard" : "";
  if (jours === 0) return `Le plus ancien : aujourd'hui${suffixe}`;
  return `Le plus ancien : ${jours} j${suffixe}`;
}

/** Les lignes de l'écran, dans l'ordre : les files d'IMP-04 puis les ajouts. */
export function lignesATraiter({
  base,
  compteurs,
  ajouts = [],
  ages = {},
  versementEnRetard,
  sansLiensReserves = false,
}: {
  base: string;
  compteurs: CompteursATraiter;
  ajouts?: ReadonlyArray<AjoutATraiter> | undefined;
  ages?: Partial<Record<CleFileATraiter, Date | null>> | undefined;
  versementEnRetard?: boolean | undefined;
  sansLiensReserves?: boolean | undefined;
}): LigneATraiter[] {
  const files: LigneATraiter[] = CLES_FILES_A_TRAITER.map((cle) => ({
    cle,
    famille: FAMILLE_DE_FILE[cle],
    libelle: FICHES_FILES_A_TRAITER[cle].libelle,
    aide: FICHES_FILES_A_TRAITER[cle].aide,
    href:
      cle === "passage-quotidien-en-erreur" ||
      (sansLiensReserves && FICHES_FILES_A_TRAITER[cle].chemin.startsWith("/collaborateurs/"))
        ? null
        : hrefDeFile(base, cle),
    nombre: compteurs[cle].compte,
    plusAncien: ages[cle] ?? null,
    delaiJours: DELAI_DE_FILE[cle] ?? JOURS_AVANT_RETARD,
    enRetard: cle === "a-verser" ? versementEnRetard : undefined,
  }));
  return [...files, ...ajouts];
}

export const joursDepuis = (depuis: Date, maintenant: Date): number =>
  Math.max(0, Math.floor((maintenant.getTime() - depuis.getTime()) / 86_400_000));

export function ListeATraiter({
  base,
  compteurs,
  active,
  ajouts = [],
  ages = {},
  maintenant = new Date(),
  versementEnRetard,
  sansLiensReserves = false,
}: {
  /** Vrai : les écrans « Collaborateurs » (administrateurs) se comptent sans lien « Ouvrir ». */
  sansLiensReserves?: boolean;
  /** `/fr/<adminPrefix>` */
  base: string;
  compteurs: CompteursATraiter;
  /** La file nommée par `?file=`, mise en avant. */
  active: CleFileATraiter | null;
  ajouts?: ReadonlyArray<AjoutATraiter>;
  ages?: Partial<Record<CleFileATraiter, Date | null>>;
  maintenant?: Date;
  /** Versement mensuel : une échéance est passée (absent : le calcul en jours s'applique). */
  versementEnRetard?: boolean;
}): React.ReactElement {
  const lignes = lignesATraiter({
    base,
    compteurs,
    ajouts,
    ages,
    versementEnRetard,
    sansLiensReserves,
  });
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {FAMILLES_A_TRAITER.map((famille) => {
        const siennes = lignes.filter((l) => l.famille === famille);
        return (
          <section key={famille} data-famille={famille} className="flex flex-col gap-2">
            <h2 className="font-semibold">{famille}</h2>
            {siennes.length === 0 ? (
              <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
                {FAMILLE_SANS_LIGNE[famille] ?? "Rien à traiter."}
              </p>
            ) : (
              <ul className="flex flex-col gap-[var(--space-admin-3)]">
                {siennes.map((l) => (
                  <li
                    key={l.cle}
                    data-ligne={l.cle}
                    aria-current={active === l.cle ? "true" : undefined}
                    className={`flex min-h-[56px] flex-wrap items-center justify-between gap-3 rounded-[var(--radius-admin-xl)] border bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] ${active === l.cle ? "border-[color:var(--color-admin-accent)]" : "border-[color:var(--color-admin-border)]"}`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{l.libelle}</p>
                      <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
                        {l.nombre === null
                          ? "Nombre indisponible pour le moment."
                          : l.nombre === 0
                            ? "Rien à traiter."
                            : l.aide}
                      </p>
                      {l.nombre && l.plusAncien ? (
                        <p className="text-[length:var(--text-admin-md)] font-medium">
                          {anciennete(l.plusAncien, maintenant, l.delaiJours, l.enRetard)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-4">
                      <span
                        className="text-2xl font-semibold tabular-nums"
                        aria-label={
                          l.nombre === null
                            ? "indisponible"
                            : `${l.nombre}${l.ouPlus ? " ou plus" : ""} à traiter`
                        }
                      >
                        {l.nombre ?? "—"}
                        {l.ouPlus ? " ou plus" : null}
                      </span>
                      {l.href ? (
                        <Link
                          href={l.href}
                          aria-label={`Ouvrir : ${l.libelle}`}
                          className="inline-flex min-h-[44px] items-center underline focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none"
                        >
                          Ouvrir
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
