// Cartes des campagnes, en trois groupes : En cours / À venir / Terminées (lot L4 de F156).
// Composant serveur : formulaires `<form action>` seulement, aucun JavaScript propre.

import type { CampaignRow } from "@/server/actions/content-gen/coverage";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { mettreEnPause, reprendre } from "./actions";
import { lienCampagneAxion } from "../liens";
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

const CLASSE_STATUT: Readonly<Record<string, string>> = {
  running: "cc-vert",
  paused: "cc-safran",
  failed: "cc-framb",
  completed: "cc-sable",
  cancelled: "cc-sable",
  scheduled: "cc-prune",
  draft: "cc-sable",
  queued: "cc-ocre",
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

function jour(d: Date | null): string | null {
  if (d === null) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);
}

function dates(c: Campagne): string {
  const debut = jour(c.startDate);
  const fin = jour(c.endDate);
  if (debut && fin) return `Du ${debut} au ${fin}`;
  if (debut) return `À partir du ${debut}`;
  if (fin) return `Jusqu'au ${fin}`;
  return "Dates non fixées";
}

function pourcentage(c: Campagne): number {
  if (c.totalTargetCount <= 0) return 0;
  return Math.min(100, Math.round((c.publishedCount / c.totalTargetCount) * 100));
}

function Carte({
  c,
  adminPrefix,
  ecriture,
}: {
  c: Campagne;
  adminPrefix: string;
  ecriture: boolean;
}) {
  const pct = pourcentage(c);
  const fiche = lienCampagneAxion(adminPrefix, c.id);
  return (
    <li className="cc-carte" data-statut={c.status}>
      <span className={`cc-tag ${CLASSE_STATUT[c.status] ?? "cc-sable"}`}>
        {LIBELLE_STATUT[c.status] ?? c.status}
      </span>
      <h3>{c.name}</h3>
      <div
        className="cc-barre"
        role="progressbar"
        aria-label={`Avancement de ${c.name}`}
        aria-valuemin={0}
        aria-valuemax={Math.max(c.totalTargetCount, 0)}
        aria-valuenow={Math.min(c.publishedCount, Math.max(c.totalTargetCount, 0))}
      >
        <i style={{ width: `${pct}%`, background: "var(--cc-brique)" }} />
      </div>
      <div className="cc-info">
        <span>
          {c.publishedCount} / {c.totalTargetCount} publiés
        </span>
        <span>{pct} %</span>
      </div>
      <p className="cc-date">{dates(c)}</p>
      <div className="cc-camp-actions">
        <a className="cc-btn cc-btn-n cc-sm" href={fiche}>
          Ouvrir<span className="cc-sr"> la campagne {c.name}</span>
        </a>
        {ecriture && c.status === "running" ? (
          <form action={mettreEnPause}>
            <input type="hidden" name="id" value={c.id} />
            <SubmitButton
              className="cc-btn cc-btn-s cc-sm"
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
          <h2 id={`camp-${g}`}>
            {TITRE_GROUPE[g]} ({groupes[g].length})
          </h2>
          {g === "en_cours" ? (
            <p className="cc-camp-note">
              Ce groupe réunit les campagnes en cours, en pause et programmées dont la date est
              passée. La pastille du menu ne compte que les campagnes en cours d&apos;exécution.
            </p>
          ) : null}
          {groupes[g].length === 0 ? (
            <p className="cc-camp-vide">Aucune campagne.</p>
          ) : (
            <ul className="cc-camp-grille">
              {groupes[g].map((c) => (
                <Carte key={c.id} c={c} adminPrefix={adminPrefix} ecriture={ecriture} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
