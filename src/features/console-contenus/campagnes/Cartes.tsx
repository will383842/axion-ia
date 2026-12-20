// Cartes des campagnes, en trois groupes : En cours / À venir / Terminées (lot L4 de F156).
// Composant serveur : formulaires `<form action>` seulement, aucun JavaScript propre.

import type { ReactNode } from "react";
import type { CampaignRow } from "@/server/actions/content-gen/coverage";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { mettreEnPause, reprendre } from "./actions";
import { familleDeCampagne, TAG_FAMILLE, type Famille } from "../famille";
import { lienCampagneAxion, lienConsole, lienNouvelleCampagneAxion } from "../liens";
import "./campagnes.css";

export type Campagne = Pick<
  CampaignRow,
  "id" | "name" | "status" | "totalTargetCount" | "publishedCount" | "startDate" | "endDate"
>;

export type GroupeCampagnes = "en_cours" | "a_venir" | "terminees";

const STATUTS_FINAUX = new Set(["completed", "failed", "cancelled"]);
const STATUTS_AVANT_DEPART = new Set(["draft", "scheduled", "queued"]);

export const TITRE_GROUPE: Readonly<Record<GroupeCampagnes, string>> = {
  en_cours: "En cours",
  a_venir: "À venir",
  terminees: "Terminées",
};

const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  draft: "Brouillon",
  queued: "En file",
  scheduled: "Programmée",
  running: "En cours",
  paused: "En pause",
  completed: "Terminée",
  failed: "En échec",
  cancelled: "Annulée",
};

/** Pastille d'état : classe `cc-tag` et couleur de la barre (maquettes v2). */
const STYLE_FAMILLE: Readonly<Record<Famille, { tag: string; barre: string }>> = {
  ville: { tag: "cc-vert", barre: "var(--cc-vert)" },
  guide: { tag: "cc-safran", barre: "var(--cc-or)" },
  actualite: { tag: TAG_FAMILLE.actualite, barre: "var(--cc-framboise)" },
};

/** Groupe d'une campagne : terminée > à venir (date de début future) > en cours. */
export function groupeDe(c: Campagne, maintenant: Date): GroupeCampagnes {
  if (STATUTS_FINAUX.has(c.status)) return "terminees";
  if (
    STATUTS_AVANT_DEPART.has(c.status) &&
    c.startDate !== null &&
    c.startDate.getTime() > maintenant.getTime()
  ) {
    return "a_venir";
  }
  return "en_cours";
}

/** Trie les campagnes dans les trois groupes ; le tri interne garde l'ordre reçu. */
export function trierEnGroupes(
  campagnes: ReadonlyArray<Campagne>,
  maintenant: Date,
): Record<GroupeCampagnes, Campagne[]> {
  const sortie: Record<GroupeCampagnes, Campagne[]> = { en_cours: [], a_venir: [], terminees: [] };
  for (const c of campagnes) sortie[groupeDe(c, maintenant)].push(c);
  sortie.a_venir.sort((a, b) => (a.startDate?.getTime() ?? 0) - (b.startDate?.getTime() ?? 0));
  return sortie;
}

const FORMAT_COURT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

function court(d: Date | null): string | null {
  return d === null ? null : FORMAT_COURT.format(d);
}

/** Pastille d'état : texte, classe de couleur et couleur de la barre. */
function pastilleEtat(
  c: Campagne,
  groupe: GroupeCampagnes,
): { texte: string; classe: string; barre: string } {
  const famille = STYLE_FAMILLE[familleDeCampagne(c.name)];
  if (groupe === "terminees") {
    return {
      texte: LIBELLE_STATUT[c.status] ?? "Terminée",
      classe: "cc-sable",
      barre: "var(--cc-fg2)",
    };
  }
  if (groupe === "a_venir") {
    const prune = familleDeCampagne(c.name) !== "ville";
    return {
      texte: `Démarre le ${court(c.startDate) ?? "bientôt"}`,
      classe: prune ? "cc-prune" : "cc-ocre",
      barre: prune ? "var(--cc-prune)" : "var(--cc-ocre-f)",
    };
  }
  if (c.status === "running") {
    return {
      texte: familleDeCampagne(c.name) === "actualite" ? "Actualités" : "En cours",
      classe: famille.tag,
      barre: famille.barre,
    };
  }
  return {
    texte: LIBELLE_STATUT[c.status] ?? c.status,
    classe: c.status === "failed" ? "cc-framb" : "cc-sable",
    barre: famille.barre,
  };
}

/** Ligne d'information : « 32 / 50 articles » à gauche, la date utile à droite. */
function droite(c: Campagne, groupe: GroupeCampagnes): string {
  if (groupe === "terminees") {
    const fin = court(c.endDate);
    return fin ? `finie le ${fin}` : "terminée";
  }
  if (groupe === "a_venir") {
    const d = court(c.startDate);
    const f = court(c.endDate);
    return d && f ? `${d} → ${f}` : (d ?? "dates non fixées");
  }
  const fin = court(c.endDate);
  return fin ? `fin le ${fin}` : "sans date de fin";
}

function pourcentage(c: Campagne): number {
  if (c.totalTargetCount <= 0) return 0;
  return Math.min(100, Math.round((c.publishedCount / c.totalTargetCount) * 100));
}

function Carte({
  c,
  groupe,
  adminPrefix,
  ecriture,
}: {
  c: Campagne;
  groupe: GroupeCampagnes;
  adminPrefix: string;
  ecriture: boolean;
}) {
  const pct = pourcentage(c);
  const fiche = lienCampagneAxion(adminPrefix, c.id);
  const etat = pastilleEtat(c, groupe);
  return (
    <li className="cc-carte" data-statut={c.status}>
      <span className={`cc-tag ${etat.classe}`}>{etat.texte}</span>
      <h3 className="cc-une-ligne" title={c.name}>
        {c.name}
      </h3>
      <div
        className="cc-barre"
        role="progressbar"
        aria-label={`Avancement de ${c.name}`}
        aria-valuemin={0}
        aria-valuemax={Math.max(c.totalTargetCount, 0)}
        aria-valuenow={Math.min(c.publishedCount, Math.max(c.totalTargetCount, 0))}
      >
        <i style={{ width: `${pct}%`, background: etat.barre }} />
      </div>
      <div className="cc-info">
        <span>
          {c.publishedCount} / {c.totalTargetCount} articles
        </span>
        <span>{droite(c, groupe)}</span>
      </div>
      <div className="cc-camp-actions">
        {groupe === "terminees" ? (
          <a className="cc-btn cc-btn-n cc-sm" href={lienConsole(adminPrefix, "publies")}>
            Voir les résultats<span className="cc-sr"> de la campagne {c.name}</span>
          </a>
        ) : (
          <a className="cc-btn cc-btn-s cc-sm" href={fiche}>
            {groupe === "a_venir" ? "Modifier" : "Ouvrir"}
            <span className="cc-sr"> la campagne {c.name}</span>
          </a>
        )}
        {ecriture && c.status === "running" ? (
          <form action={mettreEnPause}>
            <input type="hidden" name="id" value={c.id} />
            <SubmitButton
              className="cc-btn cc-btn-n cc-sm"
              pendingLabel="Mise en pause…"
              ariaLabel={`Mettre en pause ${c.name}`}
            >
              Mettre en pause
            </SubmitButton>
          </form>
        ) : null}
        {ecriture && c.status === "paused" ? (
          <form action={reprendre}>
            <input type="hidden" name="id" value={c.id} />
            <SubmitButton
              className="cc-btn cc-btn-p cc-sm"
              pendingLabel="Reprise…"
              ariaLabel={`Reprendre ${c.name}`}
            >
              Reprendre
            </SubmitButton>
          </form>
        ) : null}
      </div>
    </li>
  );
}

const TITRE: Readonly<Record<GroupeCampagnes, ReactNode>> = {
  en_cours: (
    <>
      En <em>cours</em>
    </>
  ),
  a_venir: (
    <>
      À <em>venir</em>
    </>
  ),
  terminees: "Terminées",
};

const VIDE: Readonly<Record<GroupeCampagnes, string>> = {
  en_cours: "Aucune campagne en cours",
  a_venir: "Aucune campagne programmée",
  terminees: "Aucune campagne terminée",
};

export function Cartes({
  campagnes,
  adminPrefix,
  ecriture,
  maintenant,
}: {
  campagnes: ReadonlyArray<Campagne>;
  adminPrefix: string;
  ecriture: boolean;
  maintenant: Date;
}) {
  const groupes = trierEnGroupes(campagnes, maintenant);
  return (
    <>
      {(Object.keys(TITRE_GROUPE) as GroupeCampagnes[]).map((g) => (
        <section key={g} aria-labelledby={`camp-${g}`}>
          <h2 id={`camp-${g}`}>{TITRE[g]}</h2>
          {groupes[g].length === 0 ? (
            <div className="cc-vide-carte">
              <span className="cc-vide-ico" aria-hidden="true">
                {g === "terminees" ? "✓" : "▶"}
              </span>
              <span className="cc-vide-txt">{VIDE[g]}</span>
              {g !== "terminees" ? (
                <a className="cc-btn cc-btn-p" href={lienNouvelleCampagneAxion(adminPrefix)}>
                  + Nouvelle campagne
                </a>
              ) : null}
            </div>
          ) : (
            <ul className="cc-camp-grille">
              {groupes[g].map((c) => (
                <Carte key={c.id} c={c} groupe={g} adminPrefix={adminPrefix} ecriture={ecriture} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
