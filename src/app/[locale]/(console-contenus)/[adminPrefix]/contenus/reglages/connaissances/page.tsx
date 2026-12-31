// Réglages › Connaissances : les fiches publiées, en lecture seule. Le texte se déplie sur place.

import { redirect } from "next/navigation";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole, lienReglage } from "@/features/console-contenus/liens";
import "@/features/console-contenus/reglages/connaissances/connaissances.css";
import { texteLisible } from "@/features/console-contenus/reglages/connaissances/texte";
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
  const where = {
    status: "published" as const,
    deletedAt: null,
    ...(q
      ? {
          translations: {
            some: {
              locale: "fr" as const,
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { bodyText: { contains: q, mode: "insensitive" as const } },
              ],
            },
          },
        }
      : {}),
  };
  const [total, fiches] = await Promise.all([
    prisma.knowledgeEntry.count({ where }),
    prisma.knowledgeEntry.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PAR_PAGE,
      take: PAR_PAGE,
      select: {
        id: true,
        slug: true,
        translations: {
          where: { locale: "fr" },
          select: { title: true, body: true, bodyText: true },
        },
      },
    }),
  ]);
  return { total, fiches };
}

export default async function PageConnaissances({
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
  const ici = lienReglage(adminPrefix, "connaissances");
  // Au-delà de la dernière page : on revient à la dernière.
  const derniere = donnees ? Math.max(1, Math.ceil(donnees.total / PAR_PAGE)) : page;
  if (page > derniere) {
    redirect(lienReglage(adminPrefix, "connaissances", { q: q || undefined, page: derniere }));
  }

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-rech-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Les <em>connaissances</em>
      </h1>
      <p className="cc-date">Nos chiffres, exemples et situations concrètes.</p>
      <Recherche action={ici} q={q} libelle="Chercher dans les fiches" />
      {donnees === null ? (
        <p>Liste indisponible. Réessayez dans un instant.</p>
      ) : donnees.fiches.length === 0 ? (
        <div className="cc-vide-carte">
          <span className="cc-vide-ico" aria-hidden="true">
            📚
          </span>
          <span className="cc-vide-txt">
            {q ? "Aucune fiche ne correspond." : "Aucune fiche publiée pour le moment."}
          </span>
        </div>
      ) : (
        <>
          <p className="cc-info">
            {donnees.total.toLocaleString("fr-FR")} fiche{donnees.total > 1 ? "s" : ""}
          </p>
          <ul className="cc-liste cc-conn">
            {donnees.fiches.map((f) => {
              const t = f.translations[0];
              const texte = t ? texteLisible(t.bodyText, t.body) : "";
              return (
                <li key={f.id} className="cc-carte">
                  <h3>{t?.title ?? f.slug}</h3>
                  {texte ? (
                    <details>
                      <summary>Lire le texte</summary>
                      <p className="cc-conn-texte">{texte}</p>
                    </details>
                  ) : (
                    <span className="cc-info">Pas de texte en français.</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {donnees ? (
        <Pages
          page={page}
          total={donnees.total}
          lien={(n) => lienReglage(adminPrefix, "connaissances", { q: q || undefined, page: n })}
        />
      ) : null}
    </Cadre>
  );
}
