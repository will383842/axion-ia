// Cartes des campagnes, en quatre groupes : En cours / À venir / Brouillons / Terminées.
// Composant serveur : formulaires `<form action>` seulement, aucun JavaScript propre.

import type { ReactNode } from "react";
import type { CampaignRow } from "@/server/actions/content-gen/coverage";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { mettreEnPause, reprendre } from "./actions";
import { familleDeCampagne, TAG_FAMILLE, type Famille } from "../famille";
import { lienCampagne, lienConsole } from "../liens";
import { STATS_VIDES, type StatsCampagne } from "./lire-stats";
import "./campagnes.css";

export type Campagne = Pick<
  CampaignRow,
  "id" | "name" | "status" | "totalTargetCount" | "publishedCount" | "startDate" | "endDate"
>;

export type GroupeCampagnes = "en_cours" | "a_venir" | "brouillons" | "terminees";

const STATUTS_FINAUX = new Set(["completed", "failed", "cancelled"]);

export const TITRE_GROUPE: Readonly<Record<GroupeCampagnes, string>> = {
  en_cours: "En cours",
  a_venir: "À venir",
  brouillons: "Brouillons",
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

/** Groupe d'une campagne : un brouillon et une programmée ne sont jamais « en cours ». */
export function groupeDe(c: Campagne, maintenant: Date): GroupeCampagnes {
  if (STATUTS_FINAUX.has(c.status)) return "terminees";
  if (c.status === "draft") return "brouillons";
  if (c.status === "scheduled") return "a_venir";
  if (c.status === "queued" && estFuture(c.startDate, maintenant)) return "a_venir";
  return "en_cours";
}

function estFuture(d: Date | null, maintenant: Date): boolean {
  return d !== null && d.getTime() > maintenant.getTime();
}

/** Trie les campagnes dans les trois groupes ; le tri interne garde l'ordre reçu. */
export function trierEnGroupes(
  campagnes: ReadonlyArray<Campagne>,
  maintenant: Date,
): Record<GroupeCampagnes, Campagne[]> {
  const sortie: Record<GroupeCampagnes, Campagne[]> = {
    en_cours: [],
    a_venir: [],
    brouillons: [],
    terminees: [],
  };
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

/** Date passée : le planificateur la démarre à son prochain passage (quelques minutes). */
function texteProgrammee(debut: Date | null, maintenant: Date): string {
  if (debut === null) return "Programmée";
  return estFuture(debut, maintenant)
    ? `Démarre le ${court(debut)}`
    : "Démarre dans quelques minutes";
}

/** Pastille d'état : texte, classe de couleur et couleur de la barre. */
function pastilleEtat(
  c: Campagne,
  groupe: GroupeCampagnes,
  maintenant: Date,
): { texte: string; classe: string; barre: string } {
  const famille = STYLE_FAMILLE[familleDeCampagne(c.name)];
  if (groupe === "terminees") {
    return {
      texte: LIBELLE_STATUT[c.status] ?? "Terminée",
      classe: "cc-sable",
      barre: "var(--cc-fg2)",
    };
  }
  if (groupe === "brouillons") {
    return { texte: "Brouillon", classe: "cc-sable", barre: "var(--cc-fg2)" };
  }
  if (groupe === "a_venir") {
    const prune = familleDeCampagne(c.name) !== "ville";
    return {
      texte: texteProgrammee(c.startDate, maintenant),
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
function droite(c: Campagne, groupe: GroupeCampagnes, maintenant: Date): string {
  if (groupe === "brouillons") {
    if (c.startDate === null) return "non lancée";
    return estFuture(c.startDate, maintenant)
      ? `non lancée, début prévu le ${court(c.startDate)}`
      : "non lancée, début prévu dépassé";
  }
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

const FORMAT_DOLLARS = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function compte(n: number, un: string, plusieurs: string): string {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

/** Chiffres sous la barre. `null` : lecture en panne, c'est écrit (jamais des zéros). */
function Chiffres({
  stats,
  brouillon,
  adminPrefix,
  nom,
}: {
  stats: StatsCampagne | null;
  brouillon: boolean;
  adminPrefix: string;
  nom: string;
}) {
  if (stats === null) {
    return (
      <ul className="cc-camp-stats">
        <li>Chiffres indisponibles pour le moment</li>
      </ul>
    );
  }
  if (brouillon && stats.depenseUsd <= 0) {
    return (
      <ul className="cc-camp-stats">
        <li>Rien dépensé</li>
      </ul>
    );
  }
  return (
    <ul className="cc-camp-stats">
      <li>Dépensé : {FORMAT_DOLLARS.format(stats.depenseUsd)} $</li>
      <li>{compte(stats.echecs, "échec", "échecs")}</li>
      <li>
        {stats.aRelire > 0 ? (
          <a href={lienConsole(adminPrefix, "relire")}>
            {stats.aRelire} à relire<span className="cc-sr"> (campagne {nom})</span>
          </a>
        ) : (
          "0 à relire"
        )}
      </li>
      {stats.bloques > 0 ? <li>{compte(stats.bloques, "bloqué", "bloqués")}</li> : null}
      {stats.annules > 0 ? <li>{compte(stats.annules, "annulé", "annulés")}</li> : null}
    </ul>
  );
}

function Carte({
  c,
  groupe,
  adminPrefix,
  ecriture,
  maintenant,
  stats,
}: {
  c: Campagne;
  groupe: GroupeCampagnes;
  adminPrefix: string;
  ecriture: boolean;
  maintenant: Date;
  stats: StatsCampagne | null;
}) {
  const pct = pourcentage(c);
  const fiche = lienCampagne(adminPrefix, c.id);
  const etat = pastilleEtat(c, groupe, maintenant);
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
        <span>{droite(c, groupe, maintenant)}</span>
      </div>
      <Chiffres
        stats={stats}
        brouillon={groupe === "brouillons"}
        adminPrefix={adminPrefix}
        nom={c.name}
      />
      <div className="cc-camp-actions">
        <a className="cc-btn cc-btn-s cc-sm" href={fiche}>
          Ouvrir<span className="cc-sr"> la campagne {c.name}</span>
        </a>
        {groupe === "terminees" || c.publishedCount > 0 ? (
          <a
            className="cc-btn cc-btn-n cc-sm"
            href={lienConsole(adminPrefix, "publies", { campagne: c.id })}
          >
            Voir les résultats<span className="cc-sr"> de la campagne {c.name}</span>
          </a>
        ) : null}
        {ecriture && groupe === "brouillons" ? (
          // Un LIEN, pas un formulaire : il ne lance rien, il montre le coût.
          <a
            className="cc-btn cc-btn-p cc-sm"
            href={lienConsole(adminPrefix, "campagnes", { lancer: c.id }, "lancer")}
            aria-label={`Lancer ${c.name} : voir le coût avant de confirmer`}
          >
            Lancer
          </a>
        ) : null}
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
        {ecriture && c.status === "paused" ? (
          <a
            className="cc-btn cc-btn-s cc-sm"
            href={lienConsole(adminPrefix, "campagnes", { lancer: c.id }, "lancer")}
          >
            Voir le coût de la reprise<span className="cc-sr"> de la campagne {c.name}</span>
          </a>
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
  brouillons: "Brouillons",
  terminees: "Terminées",
};

const VIDE: Readonly<Record<GroupeCampagnes, string>> = {
  en_cours: "Aucune campagne en cours",
  a_venir: "Aucune campagne programmée",
  brouillons: "Aucun brouillon",
  terminees: "Aucune campagne terminée",
};

export function Cartes({
  campagnes,
  adminPrefix,
  ecriture,
  maintenant,
  stats,
}: {
  campagnes: ReadonlyArray<Campagne>;
  adminPrefix: string;
  ecriture: boolean;
  maintenant: Date;
  /** `null` : la lecture des chiffres a échoué. */
  stats: ReadonlyMap<string, StatsCampagne> | null;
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
              {g === "en_cours" || g === "a_venir" ? (
                <a
                  className="cc-btn cc-btn-p"
                  href={lienConsole(adminPrefix, "campagnes", { nouvelle: 1 }, "nouvelle")}
                >
                  + Nouvelle campagne
                </a>
              ) : null}
            </div>
          ) : (
            <ul className="cc-camp-grille">
              {groupes[g].map((c) => (
                <Carte
                  key={c.id}
                  c={c}
                  groupe={g}
                  adminPrefix={adminPrefix}
                  ecriture={ecriture}
                  maintenant={maintenant}
                  stats={stats === null ? null : (stats.get(c.id) ?? STATS_VIDES)}
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

/** Campagnes archivées : repliées, consultables par « Ouvrir ». `null` : lecture impossible. */
export function Archivees({
  campagnes,
  adminPrefix,
}: {
  campagnes: ReadonlyArray<Campagne> | null;
  adminPrefix: string;
}) {
  if (campagnes === null) {
    return <p className="cc-info">Campagnes archivées : indisponible.</p>;
  }
  if (campagnes.length === 0) return null;
  return (
    <details className="cc-camp-archives">
      <summary>Archivées ({campagnes.length})</summary>
      <ul className="cc-liste">
        {campagnes.map((c) => (
          <li key={c.id} className="cc-ligne">
            <span>{c.name}</span>
            <a className="cc-btn cc-btn-s cc-sm" href={lienCampagne(adminPrefix, c.id)}>
              Ouvrir<span className="cc-sr"> la campagne {c.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
