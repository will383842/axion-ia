import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { kbPagePath } from "../../../_views/fil-kb";
import { descriptionMetaKbPage2027, titreMetaKbPage2027 } from "./contenu-2027";

/** Page N (N ≥ 2) : canonique vers elle-même ; titre et description portent le numéro de page. */
export async function metaKbPage2027(page: number): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: kbPagePath(page),
    title: titreMetaKbPage2027(page),
    description: descriptionMetaKbPage2027(page),
    alternates: { fr: kbPagePath(page), en: kbPagePath(page) },
  });
}
