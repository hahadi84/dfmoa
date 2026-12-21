import type photos from './japan-destination-photos.json';

export const destinationsPath = '/japan/destinations';
export const destinationsUpdated = '2026-12-20';

type Stop = [name: keyof typeof photos, japanese: string, suggestion: string];
type Destination = {
  slug: string;
  name: string;
  area: string;
  theme: string;
  location: string;
  stops: [Stop, Stop, Stop];
  coverStop: 0 | 1 | 2;
  short: string;
  gift: string;
  sources: [label: string, url: string][];
};

export const destinations: Destination[] = [
  {
    slug: 'tokyo', name: '도쿄', area: '아사쿠사', theme: '전통 간식과 강변 산책', location: '東京都台東区',
    coverStop: 1,
    stops: [
      ['나카미세 거리', '仲見世商店街', '가미나리몬의 붉은 제등 아래에서 출발해요. 참배길을 따라 걸으며 전통 부채와 간식 가게를 둘러보세요.'],
      ['센소지', '浅草寺', '호조몬을 지나 본당까지 걸어 보세요. 다시 같은 길로 돌아오기보다 동쪽 골목을 거쳐 강변으로 나가면 풍경이 달라져요.'],
      ['아즈마바시', '吾妻橋', '스미다강 너머로 도쿄 스카이트리가 보이는 다리예요. 해가 기울 무렵 강변에서 하루를 마무리해 보세요.'],
    ],
    short: '나카미세와 센소지만 묶으세요. 아침 일찍 도착해 가게가 닫혀 있다면 절부터 보고 돌아오는 길에 쇼핑하세요.',
    gift: '부채는 접었을 때의 길이를, 과자는 개별 포장 수와 선물할 날까지 남은 기한을 확인하세요.',
    sources: [
      ['도쿄 관광 공식 가이드', 'https://www.gotokyo.org/kr/destinations/eastern-tokyo/asakusa/index.html'],
    ],
  },
  {
    slug: 'osaka', name: '오사카', area: '미나미', theme: '빈티지 쇼핑과 야경', location: '大阪市中央区',
    coverStop: 2,
    stops: [
      ['아메리카무라', 'アメリカ村 三角公園', '삼각공원을 기준으로 골목의 빈티지 옷 가게를 먼저 둘러보세요. 입어 볼 옷이 많다면 이곳에 시간을 가장 넉넉하게 두세요.'],
      ['신사이바시스지', '心斎橋筋商店街', '상점가를 따라 남쪽으로 내려오며 화장품과 일용품을 비교해 보세요. 도톤보리 쪽으로 걸으면 왔던 길을 되짚을 필요가 없어요.'],
      ['도톤보리', '道頓堀 戎橋', '에비스바시에서 강 양쪽의 간판을 구경하고 저녁을 드세요. 야경 사진이 목적이라면 쇼핑을 먼저 마치는 편이 좋아요.'],
    ],
    short: '저녁에 도착하면 신사이바시스지와 도톤보리만 걸어 보세요. 옷 쇼핑이 목적이면 아메리카무라부터 시작하세요.',
    gift: '화장품은 제품명 옆 색상 번호를 사진으로 남겨 두세요. 같은 치크라도 색이 다르면 가격 비교가 소용없어요.',
    sources: [
      ['오사카 관광국 미나미 코스', 'https://osaka-info.jp/ko/modelcourse/minami/'],
      ['일본정부관광국', 'https://www.japan.travel/ko/destinations/kansai/osaka/dotonbori-and-shinsaibashi/'],
    ],
  },
  {
    slug: 'kyoto', name: '교토', area: '히가시야마', theme: '사찰과 돌길 산책', location: '京都市東山区',
    coverStop: 0,
    stops: [
      ['기요미즈데라', '清水寺', '사찰을 먼저 둘러보고 언덕 아래로 내려오는 순서예요. 일찍 도착했다면 상점이 열리기 전에 본당 주변 전망을 즐기세요.'],
      ['산넨자카', '産寧坂', '돌계단을 내려가 니넨자카 쪽으로 이어 가세요. 야사카탑을 바라보며 걷다가 찻집에서 쉬어 가기 좋은 구간이에요.'],
      ['야사카 신사', '八坂神社', '신사 서쪽 문으로 나오면 기온 거리로 이어져요. 한적하게 쉬고 싶다면 반대편 마루야마 공원 쪽을 골라 보세요.'],
    ],
    short: '기요미즈데라와 산넨자카에 집중하세요. 계단이 부담스럽다면 기온 쪽에서 야사카 신사와 마루야마 공원만 돌아보는 방법도 있어요.',
    gift: '차를 선물할 때는 잎차와 티백을 구분하세요. 찻주전자가 없는 분에게는 한 잔씩 우릴 수 있는 티백이 편해요.',
    sources: [
      ['교토시 관광 가이드', 'https://kyoto.travel/ko/itineraries/higashiyama-at-dawn/'],
    ],
  },
  {
    slug: 'fukuoka', name: '후쿠오카', area: '하카타', theme: '비 오는 날의 상점가', location: '福岡市博多区',
    coverStop: 2,
    stops: [
      ['가와바타 상점가', '川端通商店街', '나카스카와바타역 쪽부터 지붕이 있는 상점가를 걸어 보세요. 하카타 인형을 구경하고 식당에서 점심을 해결하기 좋은 구간이에요.'],
      ['구시다 신사', '櫛田神社', '하카타의 전통을 만날 수 있는 신사예요. 비가 계속 오면 맞은편 하카타 마치야 향토관에서 옛 생활상을 살펴보세요.'],
      ['캐널시티 하카타', 'キャナルシティ博多', '마지막에 쇼핑몰을 들르면 부피가 큰 물건을 들고 걷는 구간이 짧아져요. 식사와 쇼핑을 한곳에서 마치기 좋아요.'],
    ],
    short: '가와바타 상점가에서 점심을 먹고 구시다 신사까지 걸어 보세요. 비가 많이 오면 쇼핑몰 안에서 보낼 시간을 늘리세요.',
    gift: '전통 공예품은 상자까지 포함한 크기를 물어보세요. 진열대에서 본 인형보다 포장 부피가 클 수 있어요.',
    sources: [
      ['후쿠오카시 관광 가이드', 'https://www.gofukuoka.jp/ko/route/detail/1b40e668-a118-47b6-b2c1-233b860f2612'],
    ],
  },
  {
    slug: 'sapporo', name: '삿포로', area: '오도리', theme: '공원과 눈 오는 날 쇼핑', location: '札幌市中央区',
    coverStop: 0,
    stops: [
      ['오도리 공원', '大通公園', '공원을 따라 산책하다가 남쪽의 다누키코지로 향하세요. 눈이나 비가 오면 오도리역에서 지하상가 폴타운을 이용해 이동할 수 있어요.'],
      ['다누키코지 상점가', '狸小路商店街', '지붕이 있는 긴 상점가예요. 빈티지 의류가 궁금하면 1초메 쪽으로, 일본차를 찾는다면 7초메 쪽으로 방향을 잡으세요.'],
      ['스스키노', 'すすきの交差点', '쇼핑을 마치고 스스키노로 내려가 저녁을 드세요. 날씨가 좋지 않다면 야외 산책보다 식사 시간을 넉넉히 잡으세요.'],
    ],
    short: '다누키코지에서 원하는 쪽만 골라 걷고 스스키노에서 저녁을 드세요. 눈이 많이 오면 공원은 생략해도 좋아요.',
    gift: '여러 명에게 줄 과자는 상자 수보다 낱개 수로 비교하세요. 초콜릿은 귀국하는 날까지 포장에 적힌 보관 온도를 지킬 수 있는지 먼저 보세요.',
    sources: [
      ['삿포로 공식 산책 코스', 'https://visit.sapporo.travel/ko/itineraries/01/'],
      ['다누키코지 공식 안내', 'https://visit.sapporo.travel/ko/discover/city/tanuki-koji-shopping-street/'],
    ],
  },
  {
    slug: 'naha', name: '오키나와 나하', area: '국제거리', theme: '도자기와 현지 시장', location: '沖縄県那覇市',
    coverStop: 2,
    stops: [
      ['쓰보야 야치문 거리', '壺屋やちむん通り', '오키나와 도자기 가게들이 모인 돌길이에요. 마음에 드는 그릇을 발견하면 지름과 깊이를 함께 비교해 보세요.'],
      ['마키시 공설시장', '第一牧志公設市場', '시장 구경과 점심을 한 번에 즐기기 좋아요. 1층에서 고른 재료를 2층에서 조리하려면 주문 전에 조리비와 이용 방법을 물어보세요.'],
      ['국제거리', '国際通り 県庁前駅', '마키시 쪽에서 겐초마에역 방향으로 걸으며 간식과 기념품을 골라 보세요. 쇼핑을 마친 뒤 모노레일로 이동하기 편해요.'],
    ],
    short: '도자기가 목적이면 쓰보야와 시장만 묶으세요. 마지막 날 짐이 많다면 시장에서 식사한 뒤 국제거리 한 구간만 걸어도 좋아요.',
    gift: '그릇은 포장 전에 이가 나간 곳이 없는지 확인하고, 여러 장이면 그릇 사이마다 완충재를 부탁하세요.',
    sources: [
      ['오키나와 공식 여행 가이드(영어)', 'https://visitokinawajapan.com/travel-inspiration/get-to-know-naha/'],
      ['일본정부관광국 국제거리', 'https://www.japan.travel/ko/spot/587/'],
    ],
  },
];

export function walkingDirections({ location, stops }: Destination) {
  const [origin, waypoints, destination] = stops.map(([, place]) => location + ' ' + place);
  const query = new URLSearchParams({ api: '1', origin, waypoints, destination, travelmode: 'walking' });
  return 'https://www.google.com/maps/dir/?' + query.toString();
}
