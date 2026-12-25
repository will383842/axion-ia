/**
 * F2 (lot L4) : console « Types de collaborateur ». Liste des types, état de leur hub (absent / aperçu
 * `noindex` / en ligne), création d'un type. Créer ou renommer un type = son hub, sans travail à la main.
 * Lecture : tout administrateur ; écriture : super administrateur (revérifié par l'action).
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { FormulaireType } from "@/components/admin/collaborateurs/types/FormulaireType";
import { gardePageCollaborateurs } from "@/server/equipe-garde-page";
import { lireTypesConsole } from "@/server/equipe/types/lecture-console";
import { creerTypeAction } from "@/server/actions/equipe/types";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { SEUIL_HUB_INDEXABLE, type EtatHubType } from "@/lib/equipe/hub-type";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Types de collaborateur | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const ETAT: Record<EtatHubType, { texte: string; tone: "neutral" | "warning" | "success" }> = {
  absent: { texte: "Absent (renvoi vers le contact)", tone: "neutral" },
  noindex: { texte: "Aperçu, non indexé", tone: "warning" },
  indexable: { texte: "En ligne, indexé", tone: "success" },
};

export default async function TypesCollaborateurPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}) {
  const { locale, adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardePageCollaborateurs(`/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const base = `/${locale}/${adminPrefix}/collaborateurs/types`;
  const [types, allume] = await Promise.all([
    lireTypesConsole(),
    interrupteurEquipeActif(CLES_EQUIPE.hubsParType),
  ]);
  const peutEcrire = acces.role === "super_admin";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Types de collaborateur"
        description={`Chaque type a son hub /fr/equipe/<adresse>, indexé dès ${SEUIL_HUB_INDEXABLE} fiches indexables, en aperçu non indexé à 1, absent à 0.`}
      />
      <p className="mb-4" data-etat-interrupteur-hubs>
        Hubs par type :{" "}
        {allume ? (
          <AdminBadge tone="success">allumés</AdminBadge>
        ) : (
          <AdminBadge tone="neutral">éteints : aucun hub n’est servi</AdminBadge>
        )}
      </p>
      {sp.ok ? (
        <p role="status" className="mb-4">
          <AdminBadge tone="success">Enregistré : {sp.ok}</AdminBadge>
        </p>
      ) : null}
      {sp.erreur ? (
        <p role="alert" className="mb-4 font-medium">
          {sp.erreur}
        </p>
      ) : null}

      {/* Le tableau défile dans son propre cadre : la page ne défile jamais à l'horizontale (390 px). */}
      <div
        className="mb-8 max-w-full overflow-x-auto"
        data-cadre-liste-types
        tabIndex={0}
        role="region"
        aria-label="Liste des types de collaborateur"
      >
        <table className="w-full text-left text-sm" data-liste-types>
          <thead>
            <tr>
              <th className="py-2">Type</th>
              <th>Libellé public</th>
              <th>Adresse du hub</th>
              <th>Fiches indexables</th>
              <th>Hub</th>
              <th>Actif</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {types.map(({ type, etat, n }) => (
              <tr key={type.slug} className="border-border border-t" data-type={type.slug}>
                <td className="py-2">
                  {type.libelleInterne} <code className="text-xs">({type.slug})</code>
                </td>
                <td>{type.libellePublic}</td>
                <td>
                  <code>/fr/equipe/{type.hubSlug}</code>
                </td>
                <td>{n}</td>
                <td>
                  <AdminBadge tone={ETAT[etat].tone}>{ETAT[etat].texte}</AdminBadge>
                </td>
                <td>{type.actif ? "oui" : "non"}</td>
                <td>
                  <Link className="underline" href={`${base}/${type.slug}`}>
                    Modifier
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {peutEcrire ? (
        <section aria-labelledby="titre-nouveau-type">
          <h2 id="titre-nouveau-type" className="mb-3 text-lg font-semibold">
            Nouveau type
          </h2>
          <FormulaireType action={creerTypeAction} retour={base} />
        </section>
      ) : (
        <p>Créer ou modifier un type est réservé au super administrateur.</p>
      )}
    </AdminPageShell>
  );
}
