import type { Metadata } from "next";
import Link from "@/components/app-link";
import { CategoryPicture } from "@/components/product-image";
import { categories } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "인기 카테고리",
  description: "공항면세점 인기 카테고리 전체 목록입니다.",
  alternates: {
    canonical: "/category",
  },
};

export default function CategoryIndexPage() {
  return (
    <section className="page-section is-tight category-directory">
      <div className="container">
        <div className="breadcrumb">
          <Link href="/">홈</Link>
          <span>/</span>
          <span>카테고리</span>
        </div>

        <h1 className="page-title">인기 카테고리</h1>

        <div className="cards-grid category-index-grid" style={{ marginTop: 14 }}>
          {categories.map((category) => (
            <Link key={category.slug} href={`/category/${category.slug}`} className="store-card category-card">
              <h2 className="directory-name"><CategoryPicture slug={category.slug} />{category.name}</h2>
              <div className="store-meta">
                <div className="store-name-row">
                  <strong className="card-title">{category.headline}</strong>
                  <span aria-hidden="true">→</span>
                </div>
                <p className="section-copy">{category.intro}</p>
              </div>
              <div className="chip-row">
                {category.keywords.slice(0, 3).map((keyword) => (
                  <span key={keyword} className="chip is-soft">
                    {keyword}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
