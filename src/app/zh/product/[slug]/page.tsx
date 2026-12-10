import { notFound } from "next/navigation";
import { TravelerProduct } from "@/components/traveler-pages";
import { getEnglishCatalog, internationalProductMetadata } from "@/lib/international-catalog";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return getEnglishCatalog().map(item => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const item = getEnglishCatalog().find(entry => entry.slug === slug);
  return item ? internationalProductMetadata(item, "zh") : {};
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const item = getEnglishCatalog().find(entry => entry.slug === slug);
  if (!item) notFound();
  return <TravelerProduct locale="zh" item={item} />;
}
