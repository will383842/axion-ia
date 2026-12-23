/** P-bing-5 : branche les lectures Bing réelles sur le relevé élargi (appelé par le worker). */
import { tacheBingElargi } from "./releve-elargi";

export async function brancherBingElargi(pages: ReadonlyArray<string>): Promise<void> {
  const [bing, { prisma }] = await Promise.all([
    import("../adaptateur/axion-server-content-gen-seo-bing-wmt-client"),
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
