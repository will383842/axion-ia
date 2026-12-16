// Les messages next-intl de l'aperçu de « Ma page web » (page d'aperçu et page `cadre`). Hors `[locale]/` : le
// proxy ne pose pas la langue ; les composants du gabarit (liens `@/i18n/navigation`) ont besoin du contexte
// `next-intl`, sinon « No intl context found ». Seuls les espaces de noms utiles : pas tout fr.json (~37 Ko).

import { getMessages } from "next-intl/server";

const NAMESPACES_APERCU = ["_", "common"] as const;

export async function messagesApercu(): Promise<Record<string, unknown>> {
  const tous = (await getMessages({ locale: "fr" })) as Record<string, unknown>;
  return Object.fromEntries(
    NAMESPACES_APERCU.filter((ns) => ns in tous).map((ns) => [ns, tous[ns]]),
  );
}
