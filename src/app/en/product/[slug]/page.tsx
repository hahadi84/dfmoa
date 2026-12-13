import { InternationalProduct } from "@/components/international-product";
import { internationalProductMetadata, readTranslatedProduct, translatedProductParams } from "@/lib/international-catalog";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return translatedProductParams();
}

export async function generateMetadata({params}: Props) {
  return internationalProductMetadata(await readTranslatedProduct(params), "en");
}

export default async function Page({params}: Props) {
  return <InternationalProduct locale="en" item={await readTranslatedProduct(params)}/>;
}
