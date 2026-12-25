// Onglet « Google » : dépôt d'un export « Pages » de la Search Console (V2-5).
// Composant serveur ; le formulaire est un <form action={actionServeur}> natif. Seul le champ fichier
// (`ChampFichierBorne`) est un composant client : il refuse un fichier trop lourd avant l'envoi.
import { AdminCard } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { importerExportGsc } from "@/server/actions/content-gen/pilotage-import-gsc";
import { libelleMotif } from "@/server/seo-pilotage/motifs";
import { OCTETS_MAX } from "@/server/seo-pilotage/import-gsc/lecture";
import { importGscActif } from "@/server/seo-pilotage/import-gsc/executer";
import { LIBELLES_ENRICHIS } from "@/server/seo-pilotage/import-gsc/ameliorations";
import {
  lireResumeEnrichis,
  type ResumeEnrichi,
} from "@/server/seo-pilotage/lecture-unique/enrichis-google";
import { lireDernierImport, type DernierImport } from "@/server/seo-pilotage/import-gsc/dernier";
import { familles404Actif, lireFamilles404 } from "@/server/seo-pilotage/familles-404";
import { ChampFichierBorne } from "./ChampFichierBorne";
import { Familles404Vue } from "./Familles404";

const LIBELLES_TYPE: Readonly<Record<string, string>> = {
  gsc_pages_apercu: "aperçu des pages",
  gsc_pages_motif: "motif d'exclusion",
  gsc_enrichi: "amélioration (résultats enrichis)",
  bing_ai_performance: "Bing, AI Performance",
};

const jourFr = (iso: string): string =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(
    new Date(iso),
  );

const libelleDernier = (motif: string): string =>
  motif.startsWith("enrichi:")
    ? (LIBELLES_ENRICHIS[motif.slice("enrichi:".length)] ?? motif)
    : libelleMotif(motif);

const nb = (n: number | null): string =>
  n === null ? "non fourni" : new Intl.NumberFormat("fr-FR").format(n);

export function ImportGscVue({
  actif,
  dernier,
  autorise = false,
  enrichis,
}: {
  readonly actif: boolean;
  /** Rôle `super_admin` ou `admin` : l'action serveur refuse tout autre rôle, donc le formulaire n'est pas montré. */
  readonly autorise?: boolean;
  /** `null` = aucun import ; `"indisponible"` = lecture impossible (table absente). */
  readonly dernier: DernierImport | null | "indisponible";
  /** N12 : dernières valeurs par amélioration. */
  readonly enrichis?: ReadonlyArray<ResumeEnrichi> | "indisponible";
}) {
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">Déposer un export de la Search Console</h3>
        <p className="admin-meta-block">
          Dans la Search Console, onglet « Pages », bouton « Exporter » : déposez ici l&apos;aperçu
          ou un motif d&apos;exclusion, ou un rapport « Améliorations » (fils d&apos;Ariane, offres
          d&apos;emploi…) (fichier .zip ou .csv, 2 Mo au plus). Un fichier déjà déposé n&apos;est
          jamais compté deux fois.
        </p>
        {dernier === "indisponible" ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Dernier dépôt : <strong>indisponible</strong> pour l&apos;instant (ce n&apos;est pas un
            zéro).
          </p>
        ) : dernier === null ? (
          <p className="text-sm">Aucun export déposé pour l&apos;instant.</p>
        ) : (
          <p className="text-sm">
            Dernier dépôt le {jourFr(dernier.importeLe)} :{" "}
            {LIBELLES_TYPE[dernier.type] ?? dernier.type}
            {dernier.motif ? ` (${libelleDernier(dernier.motif)})` : ""}.
          </p>
        )}
        {enrichis === "indisponible" ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Résultats enrichis : <strong>indisponibles</strong> pour l&apos;instant (ce n&apos;est
            pas un zéro).
          </p>
        ) : enrichis && enrichis.length > 0 ? (
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">
              Résultats enrichis (chiffres exacts de Google)
            </h4>
            <ul className="text-sm">
              {enrichis.map((e) => (
                <li key={e.type}>
                  {LIBELLES_ENRICHIS[e.type] ?? e.type} au {jourFr(e.jour)} : {nb(e.valide)}{" "}
                  valides, {nb(e.avertissement)} avec avertissements, {nb(e.invalide)} non valides.
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!autorise ? (
          <p className="text-sm">Le dépôt d&apos;un export est réservé aux administrateurs.</p>
        ) : actif ? (
          <form action={importerExportGsc} className="flex flex-wrap items-center gap-3">
            <label className="text-sm" htmlFor="import-gsc-fichier">
              Fichier
            </label>
            <ChampFichierBorne
              id="import-gsc-fichier"
              name="fichier"
              accept=".zip,.csv"
              required
              maxOctets={OCTETS_MAX}
            />
            <button type="submit" className="admin-button">
              Importer
            </button>
          </form>
        ) : (
          <p className="text-sm">
            Le dépôt est <strong>éteint</strong> sur ce serveur : rien ne sera écrit.
          </p>
        )}
      </div>
    </AdminCard>
  );
}

export async function ImportGsc({ autorise = false }: { readonly autorise?: boolean } = {}) {
  const dernier = await lireDernierImport(prisma).catch(() => "indisponible" as const);
  const enrichis = await lireResumeEnrichis(prisma).catch(() => "indisponible" as const);
  const vue = (
    <ImportGscVue
      actif={importGscActif()}
      dernier={dernier}
      autorise={autorise}
      enrichis={enrichis}
    />
  );
  // P-technique-6 : éteint, rien n'est lu ni affiché.
  if (!familles404Actif()) return vue;
  const familles = await lireFamilles404(prisma).catch(() => ({ etat: "indisponible" as const }));
  return (
    <>
      {vue}
      <Familles404Vue donnees={familles} />
    </>
  );
}
