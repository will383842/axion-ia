/**
 * [Partie B, PR 12] Console « Affectations et suivi » : ce qui demande un geste d'Axion-IA.com, jamais une mesure des
 * collaborateurs. Trois listes : alerte (aucune suite 5 jours ouvrés après le rappel annoncé), SIRET à compléter, cas à
 * trancher. Administrateurs seulement ; la garde passe AVANT toute lecture. Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import {
  lireVueSuiviConsole,
  reevaluerEcheances,
  type LigneSuiviConsole,
} from "@/features/apporteurs-reseau/suivi-demande-page";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import {
  attribuerDemandeForm,
  completerSiretDemandeForm,
  libererDemandeForm,
} from "@/server/actions/equipe/suivi-demandes";
import { hhMm, jjmm } from "@/server/equipe/demandes/console";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Affectations et suivi | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const LIBELLE: Record<string, string> = {
  provisoire: "réservée (priorité en cours)",
  gardee: "réservée (premier geste noté)",
  a_trancher: "à trancher",
};

function Ligne({
  l,
  avecSiret,
  aTrancher = false,
}: {
  l: LigneSuiviConsole;
  avecSiret: boolean;
  aTrancher?: boolean;
}) {
  return (
    <li className="border-border rounded-lg border p-3">
      <p>
        {l.prenom ?? "Collaborateur"} · demande du {jjmm(l.recueAt)} à {hhMm(l.recueAt)} ·{" "}
        {LIBELLE[l.affectation] ?? l.affectation}
        {l.siret
          ? ` · SIRET ${l.siret}${l.siretConfirme ? "" : " (saisi par la personne, à confirmer)"}`
          : ""}
        {l.presentationId ? " · réservation créée" : ""}
      </p>
      {l.alerteDepuis ? (
        <p className="mt-1">
          Aucune suite notée depuis le rappel annoncé (échéance du {jjmm(l.alerteDepuis)}).
        </p>
      ) : null}
      {l.note ? <p className="text-fg-soft mt-1">Note : « {l.note} »</p> : null}
      {aTrancher ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <form action={attribuerDemandeForm} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="demandeId" value={l.demandeId} />
            <label className="flex items-center gap-2">
              SIRET
              <input
                name="siret"
                inputMode="numeric"
                maxLength={17}
                defaultValue={l.siret ?? ""}
                className="border-border min-h-[40px] rounded border px-2"
              />
            </label>
            <button type="submit" className="min-h-[40px] rounded border px-3 font-semibold">
              Attribuer à la personne
            </button>
          </form>
          <form action={libererDemandeForm}>
            <input type="hidden" name="demandeId" value={l.demandeId} />
            <button type="submit" className="min-h-[40px] rounded border px-3 font-semibold">
              Libérer (non attribuée)
            </button>
          </form>
        </div>
      ) : null}
      {avecSiret && !aTrancher ? (
        <form action={completerSiretDemandeForm} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="demandeId" value={l.demandeId} />
          <label className="flex items-center gap-2">
            SIRET
            <input
              name="siret"
              inputMode="numeric"
              maxLength={17}
              required
              className="border-border min-h-[40px] rounded border px-2"
            />
          </label>
          <button type="submit" className="min-h-[40px] rounded border px-3 font-semibold">
            Compléter
          </button>
        </form>
      ) : null}
    </li>
  );
}

function Liste({
  titre,
  vide,
  lignes,
  avecSiret,
  aTrancher = false,
}: {
  titre: string;
  vide: string;
  lignes: LigneSuiviConsole[];
  avecSiret: boolean;
  aTrancher?: boolean;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-lg font-semibold">{titre}</h2>
      {lignes.length === 0 ? (
        <p>{vide}</p>
      ) : (
        <ul className="space-y-2">
          {lignes.map((l) => (
            <Ligne key={l.demandeId} l={l} avecSiret={avecSiret} aTrancher={aTrancher} />
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function SuiviAffectationsPage({
  params,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
}) {
  const { locale, adminPrefix } = await params;
  const base = `/${locale}/${adminPrefix}`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Le suivi des affectations est réservé aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const maintenant = new Date();
  const allume = await interrupteurEquipeActif(CLES_EQUIPE.affectationAutoPage).catch(() => false);
  if (allume) await reevaluerEcheances(maintenant);
  const vue = allume ? await lireVueSuiviConsole(maintenant) : null;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Affectations et suivi"
        description="Les entreprises venues d'une page et réservées à un collaborateur. Rien ici ne mesure ni ne compare les collaborateurs."
      />
      <p className="mb-4">
        <Link className="underline" href={`${base}/collaborateurs/demandes`}>
          ← Retour aux demandes reçues
        </Link>
      </p>
      {vue === null ? (
        <p>
          L&apos;affectation automatique des demandes de page est éteinte : aucune réservation
          n&apos;est créée.
        </p>
      ) : (
        <>
          <Liste
            titre="Aucune suite notée 5 jours ouvrés après le rappel annoncé"
            vide="Aucune demande dans ce cas."
            lignes={vue.alertes}
            avecSiret={false}
          />
          <Liste
            titre="SIRET à compléter"
            vide="Toutes les demandes affectées ont un SIRET."
            lignes={vue.siretACompleter}
            avecSiret
          />
          <Liste
            titre="À trancher"
            vide="Aucun cas à trancher."
            lignes={vue.aTrancher}
            avecSiret={false}
            aTrancher
          />
        </>
      )}
    </AdminPageShell>
  );
}
