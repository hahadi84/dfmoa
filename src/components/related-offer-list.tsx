"use client";

import { useState } from "react";
import { OfferTable } from "@/components/offer-table";
import { catalogSizes, normalizeCatalogText } from "@/lib/catalog-text.mjs";
import type { LiveOffer } from "@/lib/search-types";

function volumeLabel(title: string) {
  const sizes = catalogSizes(normalizeCatalogText(title))
    .filter(size => size.endsWith("ml"))
    .map(size => size.replace("∙", "."));
  const distinct = [...new Set(sizes)];
  if (!distinct.length) return "용량 미확인";
  if (distinct.length > 1) return "여러 용량 표기";
  return distinct[0];
}

export function RelatedOfferList({ offers }: { offers: LiveOffer[] }) {
  const [selected, setSelected] = useState("전체");
  if (!offers.length) return null;

  const rows = offers.map(offer => ({ offer, volume: volumeLabel(offer.title) }));
  const volumes = new Set(rows.map(row => row.volume));
  const sizes = [...volumes].filter(volume => volume.endsWith("ml"))
    .sort((a, b) => parseFloat(a) - parseFloat(b));
  const otherLabels = ["여러 용량 표기", "용량 미확인"].filter(label => volumes.has(label));
  const options = ["전체", ...sizes, ...otherLabels];
  const visible = selected === "전체"
    ? offers
    : rows.filter(row => row.volume === selected).map(row => row.offer);

  return (
    <article className="surface-card" aria-labelledby="related-offers-title">
      <div className="section-head">
        <div>
          <h2 className="card-title" id="related-offers-title">관련 후보</h2>
          <p className="section-copy">상품명과 에디션이 다를 수 있어 가격 비교에서 제외합니다.</p>
        </div>
      </div>
      {(sizes.length > 1 || selected !== "전체") && (
        <div className="candidate-volume-filter">
          <div className="chip-row" role="group" aria-label="후보 용량 선택">
            {options.map(option => (
              <button key={option} type="button" className="chip" aria-pressed={selected === option}
                onClick={() => setSelected(option)}>{option}</button>
            ))}
          </div>
          <span role="status">{selected} 후보 {visible.length}개</span>
        </div>
      )}
      {visible.length > 0 && <OfferTable offers={visible} page="search" relatedCandidates />}
    </article>
  );
}
