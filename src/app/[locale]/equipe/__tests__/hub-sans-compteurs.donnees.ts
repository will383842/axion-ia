/** Données fictives de `hub-sans-compteurs.spec.tsx` : deux personnes en métropole, une en outre-mer. */
import { indexable, TYPE_APPORTEUR } from "@/lib/equipe/__fixtures__/hub-type";
import { composerHubType } from "@/lib/equipe/hub-type";

export const MEMBRES = [
  indexable({ slug: "camille-lyon" }),
  indexable({ slug: "thomas-nantes", departmentCode: "44", latitude: 47.21, longitude: -1.55 }),
  indexable({ slug: "lea-saint-denis", departmentCode: "974", latitude: -20.9, longitude: 55.45 }),
];

const POINTS = MEMBRES.map((m) => ({
  slug: m.slug,
  firstName: m.firstName!,
  category: m.category,
  citySlug: m.citySlug,
  afficherVille: m.afficherVille,
  locationLabel: m.locationLabel,
  departmentCode: m.departmentCode,
  latitude: m.latitude,
  longitude: m.longitude,
}));

export const hubDeTest = () => composerHubType(TYPE_APPORTEUR, MEMBRES, POINTS);
