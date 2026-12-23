/** P-bing-5 : branche les lectures Bing réelles sur le relevé élargi (appelé par le worker). */
import { tacheBingElargi } from "./releve-elargi";
import { bingMedecinActif, tacheBingMedecin } from "./medecin";

export async function brancherBingElargi(pages: ReadonlyArray<string>): Promise<void> {
  const [bing, { prisma }] = await Promise.all([
    import("@/server/content-gen/seo/bing-wmt-client"),
    import("@/lib/prisma"),
  ]);
  await tacheBingElargi({
    prisma,
    pages,
    lire: {
      etatCle: bing.bingWmtEtatCle,
      liens: bing.bingWmtGetLinkCounts,
      reglage: bing.bingWmtGetReglage,
      requetes: async () => {
        const l = await bing.bingWmtGetQueryStats();
        if (l === null) return null;
        const vues = new Map<string, number>();
        for (const x of l) vues.set(x.cle, (vues.get(x.cle) ?? 0) + x.impressions);
        return [...vues].sort((a, b) => b[1] - a[1]).map(([cle]) => cle);
      },
      pageRequete: bing.bingWmtGetPageRequete,
    },
  });
}

/** P-bing-6 : branche le médecin Bing. Ici pour garder UN seul importeur du client Bing. */
export async function brancherBingMedecin(): Promise<void> {
  if (!bingMedecinActif()) return;
  const [bing, { prisma }, sondes, http, memoire] = await Promise.all([
    import("@/server/content-gen/seo/bing-wmt-client"),
    import("@/lib/prisma"),
    import("../sondes/tache"),
    import("../sondes/http"),
    import("@/lib/seo/bing-wmt-quota-memoire"),
  ]);
  await tacheBingMedecin({
    prisma,
    plansDuSite: () => sondes.plansDuSitemap(fetch, http.HOTE_PAR_DEFAUT),
    plansBing: bing.bingWmtGetFeeds,
    infoUrl: bing.bingWmtGetUrlInfo,
    pageSaine: async (url) => {
      const r = await http.requeteBornee(fetch, url);
      if (!r.ok || r.res.status !== 200) return false;
      if (/noindex/i.test(r.res.headers.get("x-robots-tag") ?? "")) return false;
      return !/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(await http.texteBorne(r.res));
    },
    quota: bing.bingWmtGetQuota,
    debutQuota: (q) => memoire.memoriserDebutQuota(q),
    fetchUrl: bing.bingWmtFetchUrl,
    soumettrePlan: bing.bingWmtSubmitFeed,
  });
}
