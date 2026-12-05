// Onglet « Connexions » de la fiche d'un apporteur (plan 2026-12-04, lots 10-11). SERVEUR, 0 Ko de JS.
// L'appelant a déjà contrôlé `peutVoirConnexionsApporteur`. Aucune empreinte d'IP n'est affichée.

import Link from "next/link";

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import { AdminEmptyState } from "@/components/admin/ui/AdminEmptyState";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import type {
  LectureConnexions,
  ResumeConnexions,
} from "@/features/apporteurs-reseau/journal-connexions-lecture";

import {
  LIBELLE_EVENEMENT,
  MOT_TON,
  TEXTES,
  dateLongue,
  detailLigne,
  libelleAppareil,
  libelleLieu,
  tonDe,
} from "./textes-connexions";

export function ConnexionsEspace({
  lecture,
  resume,
  ficheHref,
  avecAutomatiques,
}: {
  lecture: LectureConnexions;
  resume: ResumeConnexions;
  /** `/fr/<prefix>/apporteurs/<id>` */
  ficheHref: string;
  avecAutomatiques: boolean;
}): React.JSX.Element {
  if (lecture.indisponible) {
    return (
      <AdminCard as="section">
        <h2 className="font-semibold">{TEXTES.titre}</h2>
        <p role="alert" className="mt-2">
          <strong>{TEXTES.indisponible}.</strong> {TEXTES.indisponibleDetail}
        </p>
      </AdminCard>
    );
  }
  const debutSuivi = resume.indisponible ? null : resume.debutSuivi;
  const base = `${ficheHref}?onglet=connexions`;
  return (
    <AdminCard as="section">
      <h2 className="font-semibold">{TEXTES.titre}</h2>
      {debutSuivi ? <p className="mt-1 text-sm">{TEXTES.suivi(debutSuivi)}</p> : null}
      {!resume.indisponible ? (
        <div className="mt-3 rounded border p-3 text-sm">
          <p>
            {resume.visites30j} visite{resume.visites30j > 1 ? "s" : ""} sur 30 jours
            {resume.derniere ? ` · dernière : ${dateLongue(resume.derniere.debutAt)}` : ""}
          </p>
          {resume.echecs7j > 0 ? (
            <p>
              {resume.echecs7j} tentative{resume.echecs7j > 1 ? "s" : ""} ratée
              {resume.echecs7j > 1 ? "s" : ""} récente{resume.echecs7j > 1 ? "s" : ""} →{" "}
              <Link href={`${ficheHref}?onglet=contrat#envoi-lien`} className="underline">
                {TEXTES.renvoyer}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      {lecture.lignes.length === 0 ? (
        <AdminEmptyState title={TEXTES.vide(debutSuivi ?? new Date())} variant="inline" />
      ) : (
        <div className="bg-paper mt-3 overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th scope="col">Quand</th>
                <th scope="col">Ce qui s&apos;est passé</th>
                <th scope="col">Appareil</th>
                <th scope="col">Lieu (approx.)</th>
              </tr>
            </thead>
            <tbody>
              {lecture.lignes.map((l) => {
                const ton = tonDe(l.evenement);
                const detail = detailLigne(l);
                const libelle =
                  (LIBELLE_EVENEMENT as Record<string, string>)[l.evenement] ?? l.evenement;
                return (
                  <tr key={l.id}>
                    <td>{dateLongue(l.debutAt)}</td>
                    <td>
                      <AdminBadge tone={ton}>{MOT_TON[ton]}</AdminBadge> {libelle}
                      {l.automatique ? <span> ({TEXTES.automatique})</span> : null}
                      {detail ? <div>{detail}</div> : null}
                    </td>
                    <td>{libelleAppareil(l)}</td>
                    <td>{libelleLieu(l.pays, l.ville)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AdminPagination
        page={lecture.page}
        totalPages={lecture.totalPages}
        baseHref={ficheHref}
        preservedParams={{ onglet: "connexions", auto: avecAutomatiques ? "1" : undefined }}
      />

      {avecAutomatiques ? (
        <p className="mt-3 text-sm">
          <Link href={base} className="underline">
            {TEXTES.masquerAuto}
          </Link>
        </p>
      ) : lecture.automatiquesMasquees > 0 ? (
        <p className="mt-3 text-sm">
          <Link href={`${base}&auto=1`} className="underline">
            {TEXTES.afficherAuto(lecture.automatiquesMasquees)}
          </Link>
        </p>
      ) : null}
    </AdminCard>
  );
}
