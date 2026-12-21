import { ArrowDown, ArrowUp, ArrowUpRight, MapPinned } from 'lucide-react';
import Image from 'next/image';
import Link from '@/components/app-link';
import { JapanGuidePhoto } from '@/components/japan-guide-photo';
import photos from '@/lib/japan-destination-photos.json';
import { destinations, destinationsPath, destinationsUpdated, walkingDirections } from '@/lib/japan-destinations';
import { buildBreadcrumbJsonLd, serializeJsonLd } from '@/lib/json-ld';
import { buildSeoMetadata, DEFAULT_OG_IMAGE } from '@/lib/seo-metadata';
import styles from './destinations.module.css';

const title = '일본 여행지 6곳, 도시별 하루 코스';
export const metadata = buildSeoMetadata({
  title: '일본 여행지 추천 6곳 | 하루 코스와 반나절 동선, 쇼핑 지도',
  description: '도쿄·오사카·교토·후쿠오카·삿포로·오키나와 나하의 명소와 쇼핑 거리를 도시별로 세 곳씩 묶었습니다. 일본어 지명과 도보 지도, 반나절 일정으로 여행을 계획해 보세요.',
  path: destinationsPath,
  image: { path: DEFAULT_OG_IMAGE, alt: '면세모아 DFMOA' },
});

const crumbs = [
  { name: '홈', path: '/' },
  { name: '일본 여행 쇼핑', path: '/japan' },
  { name: '일본 여행지', path: destinationsPath },
];

export default function JapanDestinationsPage() {
  return <section className={`page-section is-tight ${styles.page}`}>
    <div className={`container ${styles.inner}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([buildBreadcrumbJsonLd(crumbs)]) }} />
      <nav className="breadcrumb" aria-label="현재 위치">
        <Link href="/">홈</Link><span>/</span><Link href="/japan">일본 여행 쇼핑</Link><span>/</span><span>일본 여행지</span>
      </nav>
      <h1 className="page-title">{title}</h1>
      <p className={styles.lead}>관심 있는 도시를 고르면 같은 지역에서 걸어서 둘러볼 세 곳을 볼 수 있어요. 도착일이나 귀국일에는 반나절 코스를 참고하세요.</p>
      <nav id="cities" aria-label="도시별 코스 바로가기" className={styles.cities}>
        {destinations.map(city => <a key={city.slug} href={'#' + city.slug}>
          <div className={styles.cover}>
            <Image src={photos[city.stops[city.coverStop][0]].src} fill unoptimized alt="" />
          </div>
          <strong>{city.name}<ArrowDown size={16} aria-hidden /></strong>
          <span>{city.theme}</span>
        </a>)}
      </nav>
      <p className={styles.source}>관광 자료 확인 <time dateTime={destinationsUpdated}>{destinationsUpdated}</time> · 면세모아가 제안하는 동선입니다. 휴무일과 당일 운영 시간은 방문 전에 확인하세요.</p>
      {destinations.map(city => <section key={city.slug} className={styles.city} id={city.slug} aria-labelledby={city.slug + '-title'}>
        <header className={styles.heading}>
          <div><h2 id={city.slug + '-title'}>{city.name} <span>· {city.area}</span></h2><p>{city.theme}</p></div>
          <a href={walkingDirections(city)} target="_blank" rel="noreferrer" aria-label={city.name + ' 도보 코스 Google 지도에서 보기'}>
            <MapPinned size={17} aria-hidden /> 도보 지도 <ArrowUpRight size={15} aria-hidden />
          </a>
        </header>
        <ol className={styles.route}>
          {city.stops.map(([name, local, tip], index) => <li key={local}>
            <span className={styles.number} aria-hidden>{index + 1}</span>
            <div><h3>{name} <span lang="ja">{local}</span></h3><p>{tip}</p></div>
            <JapanGuidePhoto className={styles.photo} src={photos[name].src} alt={photos[name].alt}
              name={name} japanese={local} />
          </li>)}
        </ol>
        <dl className={styles.tips}>
          <dt>반나절 코스</dt><dd>{city.short}</dd>
          <dt>선물 고르기</dt><dd>{city.gift}</dd>
        </dl>
        <div className={styles.links}>
          {city.sources.map(([label, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={14} aria-hidden /></a>)}
          <a href="#cities">도시 목록 <ArrowUp size={14} aria-hidden /></a>
        </div>
        <details className={styles.credits}>
          <summary>사진 출처와 이용 조건</summary>
          <ul>
            {city.stops.map(([name]) => {
              const { source, author, license, licenseUrl } = photos[name];
              return <li key={name}>
                <a href={source} target="_blank" rel="noreferrer">{name} · {author}</a>
                {' · Wikimedia Commons · '}
                {licenseUrl ? <a href={licenseUrl} target="_blank" rel="noreferrer">{license}</a> : '퍼블릭 도메인'}
              </li>;
            })}
          </ul>
        </details>
      </section>)}
      <nav className={styles.next} aria-label="일본 여행 예산과 쇼핑">
        <Link className="button" href="/guide/japan-shopping-price-checklist#japan-shopping-list">쇼핑리스트 16선과 예산 계산</Link>
        <Link className="ghost-button" href="/japan#yen-tools">엔화 계산기</Link>
        <Link className="ghost-button" href="/japan/flight-deals">항공권·수하물 비교</Link>
      </nav>
    </div>
  </section>;
}
