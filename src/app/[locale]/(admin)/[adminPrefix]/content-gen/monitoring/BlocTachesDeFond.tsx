// Bloc en lecture seule « Programme des tâches de fond » : dernière mesure du conteneur worker et
// 10 derniers redémarrages avec leur verdict. Données : lib/trace-memoire.ts (Redis). Sans donnée
// ou Redis en panne : « Aucune mesure disponible », jamais un zéro trompeur.

import { AdminCard } from "@/components/admin/ui";
import { formatDateFr } from "@/lib/format-date-fr";
import type { Mesure, Redemarrage, TypeVerdict } from "@/server/queue/lib/trace-memoire";

export interface DonneesTachesDeFond {
  mesure: Mesure | null;
  ageS: number | null;
  redemarrages: Redemarrage[];
}

function formatDuree(s: number | null | undefined): string | null {
  if (s === null || s === undefined || !Number.isFinite(s)) return null;
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

const EXPLICATIONS: Record<TypeVerdict, string> = {
  "tas-plein": "La mémoire de travail du programme était presque pleine à la dernière mesure.",
  "sortie-code": "Le programme s'est arrêté de lui-même.",
  "erreur-non-geree": "Une erreur imprévue a arrêté le programme.",
  "tue-memoire-haute": "Arrêté brutalement, sans message ; la mémoire était presque pleine.",
  "tue-memoire-basse": "Arrêté brutalement, sans message ; mémoire basse à la dernière mesure.",
  sigterm: "Arrêt demandé (mise en ligne ou redémarrage voulu).",
  sigint: "Arrêt demandé (interruption manuelle).",
  "oom-prouve":
    "Le système a arrêté le programme faute de mémoire (compteur du conteneur en hausse).",
  "nouveau-conteneur": "Nouveau conteneur lors d'une mise en ligne : aucune panne constatée.",
  "premier-demarrage": "Premier démarrage : aucune trace avant.",
};

export function expliquerVerdict(
  r: Pick<Redemarrage, "type" | "detail"> & { ageTraceS?: number | null },
): string {
  const base = EXPLICATIONS[r.type] ?? "Cause inconnue.";
  if (r.type === "sortie-code" && r.detail) return `${base} Code ${r.detail}.`;
  if (r.type === "erreur-non-geree" && r.detail) return `${base} Type : ${r.detail}.`;
  const duree = formatDuree(r.ageTraceS);
  if (r.type === "tue-memoire-basse") {
    return `${base.replace(/\.$/, "")}${duree ? `, ${duree} avant le redémarrage` : ""} ; un pic soudain reste possible.`;
  }
  if ((r.type === "tue-memoire-haute" || r.type === "tas-plein") && duree) {
    return `${base} Dernière mesure ${duree} avant le redémarrage.`;
  }
  return base;
}

export function formatMo(octets: number | null | undefined): string {
  if (octets === null || octets === undefined || !Number.isFinite(octets)) return "—";
  return `${Math.round(octets / 1_048_576).toLocaleString("fr-FR")} Mo`;
}

type MesureDetail = Pick<
  Mesure,
  "rss" | "heapUsed" | "heapLimit" | "cgCourant" | "cgMax" | "files"
>;

/** Ligne de détail à partir de chiffres déjà enregistrés ; null si la mesure est absente. */
export function ligneDetailMesure(m: MesureDetail | null | undefined): string | null {
  if (!m) return null;
  const listeFiles = Array.isArray(m.files) ? m.files : [];
  const files =
    listeFiles.length > 0 ? `files en cours : ${listeFiles.join(", ")}` : "aucune file en cours";
  return [
    `Mémoire de travail du programme : ${formatMo(m.heapUsed)} sur ${formatMo(m.heapLimit)}`,
    `mémoire totale du programme : ${formatMo(m.rss)}`,
    `mémoire du conteneur : ${formatMo(m.cgCourant)} sur ${formatMo(m.cgMax)}`,
    files,
  ].join(" ; ");
}

export function formatAge(s: number | null): string {
  if (s === null) return "—";
  if (s < 60) return `il y a ${s} s`;
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86_400) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86_400)} j`;
}

export function BlocTachesDeFond({ donnees }: { donnees: DonneesTachesDeFond | null }) {
  const m = donnees?.mesure ?? null;
  const utilisee = m ? (m.cgCourant ?? m.rss) : null;
  const limite = m ? m.cgMax : null;
  return (
    <AdminCard as="section" variant="informational">
      <h2 className="text-lg font-semibold">Programme des tâches de fond</h2>
      {!donnees ? (
        <p className="mt-3 text-sm" data-testid="taches-fond-vide">
          Aucune mesure disponible
        </p>
      ) : (
        <>
          <div className="mt-3 text-sm" data-testid="taches-fond-mesure">
            <h3 className="font-medium">Dernière mesure</h3>
            {m ? (
              <>
                <p>
                  Mémoire utilisée : {formatMo(utilisee)}
                  {limite !== null ? ` sur ${formatMo(limite)} de limite` : " (limite inconnue)"}
                  {m?.cgBrut ? " (valeur brute, cache non retranché)" : ""}
                  {" — "}
                  {formatAge(donnees.ageS)}
                </p>
                <p data-testid="taches-fond-mesure-detail">{ligneDetailMesure(m)}.</p>
              </>
            ) : (
              <p>Aucune mesure disponible</p>
            )}
          </div>
          <div className="mt-4 text-sm">
            <h3 className="font-medium">Derniers redémarrages</h3>
            {donnees.redemarrages.length === 0 ? (
              <p data-testid="taches-fond-aucun-redemarrage">Aucun redémarrage enregistré</p>
            ) : (
              <ul className="mt-1 space-y-1" data-testid="taches-fond-redemarrages">
                {donnees.redemarrages.map((r, i) => (
                  <li key={`${r.t}-${i}`}>
                    <span className="tabular-nums">{formatDateFr(r.t)}</span> — {r.verdict}.{" "}
                    {expliquerVerdict(r)}
                    {r.mesure ? (
                      <span className="block text-xs" data-testid="taches-fond-redemarrage-detail">
                        Dernière mesure avant l&apos;arrêt : {ligneDetailMesure(r.mesure)}.
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </AdminCard>
  );
}
