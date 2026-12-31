// Réglages › Mots-clés : lecture seule, 50 par page, recherche sur le mot.

import { redirect } from "next/navigation";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole, lienReglage } from "@/features/console-contenus/liens";
import {
  lirePage,
  lireRecherche,
  Pages,
  PAR_PAGE,
  Recherche,
} from "@/features/console-contenus/reglages/mots-cles/Recherche";
import "@/features/console-contenus/reglages/mots-cles/mots-cles.css";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function lire(q: string, page: number) {
  const where = q ? { term: { contains: q, mode: "insensitive" as const } } : {};
  const [total, lignes] = await Promise.all([
    prisma.keyword.count({ where }),
    prisma.keyword.findMany({
      where,
      orderBy: [{ priorite: { sort: "asc", nulls: "last" } }, { term: "asc" }],
      skip: (page - 1) * PAR_PAGE,
      take: PAR_PAGE,
      select: { id: true, term: true, urlCible: true, searchVolume: true, usageCount: true },
    }),
  ]);
  return { total, lignes };
}

export default async function PageMotsCles({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ q?: string | undefined; page?: string | undefined }>;
}) {
  const { adminPrefix } = await params;
  const sp = (await searchParams) ?? {};
  const q = lireRecherche(sp.q);
  const page = lirePage(sp.page);
  const donnees = await lire(q, page).catch(() => null);
  const ici = lienReglage(adminPrefix, "mots-cles");
  // Au-delà de la dernière page : on revient à la dernière.
  const derniere = donnees ? Math.max(1, Math.ceil(donnees.total / PAR_PAGE)) : page;
  if (page > derniere) {
    redirect(lienReglage(adminPrefix, "mots-cles", { q: q || undefined, page: derniere }));
  }

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-rech-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Les mots-<em>clés</em>
      </h1>
      <p className="cc-date">Les recherches Google que nos articles visent.</p>
      <Recherche action={ici} q={q} libelle="Chercher un mot" />
      {donnees === null ? (
        <p>Liste indisponible. Réessayez dans un instant.</p>
      ) : donnees.lignes.length === 0 ? (
        <div className="cc-vide-carte">
          <span className="cc-vide-ico" aria-hidden="true">
            🔑
          </span>
          <span className="cc-vide-txt">
            {q ? "Aucun mot ne correspond." : "Aucun mot-clé pour le moment."}
          </span>
        </div>
      ) : (
        <>
          <p className="cc-info">
            {donnees.total.toLocaleString("fr-FR")} mot{donnees.total > 1 ? "s" : ""}-clé
            {donnees.total > 1 ? "s" : ""}
          </p>
          <table className="cc-mc">
            <thead>
              <tr>
                <th scope="col">Mot</th>
                <th scope="col">Page visée</th>
                <th scope="col">Recherches par mois</th>
                <th scope="col">Utilisations</th>
              </tr>
            </thead>
            <tbody>
              {donnees.lignes.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.term}</th>
                  <td data-titre="Page visée">{l.urlCible ?? "aucune"}</td>
                  <td data-titre="Recherches par mois">
                    {l.searchVolume === null ? "inconnu" : l.searchVolume.toLocaleString("fr-FR")}
                  </td>
                  <td data-titre="Utilisations">{l.usageCount.toLocaleString("fr-FR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {donnees ? (
        <Pages
          page={page}
          total={donnees.total}
          lien={(n) => lienReglage(adminPrefix, "mots-cles", { q: q || undefined, page: n })}
        />
      ) : null}
    </Cadre>
  );
}
