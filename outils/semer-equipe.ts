import { writeFileSync } from "node:fs";
import { prisma } from "@/lib/prisma";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "@/lib/equipe/__fixtures__/thomas-v2";
import { creerJetonApercu } from "@/lib/equipe/apercu-signe";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env["DATABASE_URL"] ?? "")) throw new Error("base non locale");
const c = (x: unknown) => x as any;
async function main() {
  const out: any = {};
  for (const [k, f] of [["elle", CAMILLE_V2], ["lui", THOMAS_V2]] as const) {
    const slug = `${f.prenom.toLowerCase()}-recette`;
    const data = c({ slug, category: "apporteur", status: "a_valider", firstName: f.prenom, jobTitle: f.jobTitle, bioMd: f.bioMd, languages: [...f.languages], categoryAnswers: f.categoryAnswers, questionnaireVersion: "v2", citySlug: f.ville.toLowerCase(), afficherVille: true, departmentCode: f.departementCode, locationLabel: f.ville, showOnMap: false, photoKind: "avatar" });
    const m = await prisma.teamMember.upsert({ where: { slug }, create: data, update: data });
    out[k] = { slug, valide: `/fr/equipe/${slug}?apercu=${creerJetonApercu(m.id, Date.now() )}`, long: `/fr/equipe/${slug}?apercu=${creerJetonApercu(m.id, Date.now() + 6 * 3600_000)}`, expire: `/fr/equipe/${slug}?apercu=${creerJetonApercu(m.id, Date.now() - 3600_000)}`, invalide: `/fr/equipe/${slug}?apercu=1.${"0".repeat(64)}` };
  }
  writeFileSync(process.argv[2]!, JSON.stringify(out, null, 1)); console.log(out);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
