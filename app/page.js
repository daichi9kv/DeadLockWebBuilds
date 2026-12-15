import BuildMaker from "../components/BuildMaker.js";
import { getCatalog } from "../lib/catalog.js";

export default async function HomePage() {
  const catalog = await getCatalog();
  return <BuildMaker catalog={catalog} />;
}
