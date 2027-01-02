import { catalogVariants, compactCatalogText, normalizeCatalogText, normalizeLiquidSizes } from "./catalog-text.mjs";
import { normalizeShillaSnapshotItem } from "./guest-price.mjs";
import { applyStoreChecks, matchesReviewedListing } from "./store-checks.mjs";
import { isDoSon75ml, matchesDoSonReference, shillaCollectionDetail, shillaDetail, shinsegaeDetail,
 SHINSEGAE_BEAUTY, SHINSEGAE_LIQUOR, SHINSEGAE_REVIEW_ANR } from "./shinsegae-product-details.mjs";
import verifiedIdentities from './verified-offer-identities.json' with { type: 'json' };
import { pilotBottle, royalSaluteShilla, SHINSEGAE_HOME, whiskyPilot } from "./whisky-pilot.mjs";
export const OFFER_VALIDATION_VERSION = 'exact-product-v5';
export const SHILLA_BLUE_LABEL_LISTING = whiskyPilot.p26.shillaUrl;
export const ROYAL_SALUTE_SIGNATURE_SHILLA_ID = "shilla-" + royalSaluteShilla.shillaSku;
const DO_SON_EDP_SHILLA_ID = "shilla-064113000627";

// Older Shilla feed amounts for the standard bottle cannot be reconstructed from the title alone.
export function hasPublicPriceEvidence(productId, storeId, item, reviews) {
 if (item.id?.startsWith("review-")) return matchesReviewedListing(productId, storeId, item, reviews);
 if (productId === "p17" && storeId === "shilla") return item.id === "shilla-001810000515" && item.manufacturerRef === "PG5401";
 if (productId === "p29" && storeId === "shilla") return item.id === ROYAL_SALUTE_SIGNATURE_SHILLA_ID;
 if (!matchesDoSonReference(productId, item.manufacturerRef)) return false;
 if (productId === "p116" && storeId === "shilla") return item.id === DO_SON_EDP_SHILLA_ID;
 const viaDetail = [item.url, item.priceEvidenceUrl].some(url => typeof url === "string" && url.includes("/estore/kr/ko/p/"));
 const shilla = viaDetail ? shillaCollectionDetail(productId) : shillaDetail(productId);
 if (shilla && storeId === "shilla") return item.id === "shilla-" + shilla.sku &&
   item.manufacturerRef === shilla.ref && item.priceEvidenceUrl === shilla.url;
 const detail = shinsegaeDetail(productId);
 if (detail && storeId === "shinsegae") return item.id === "shinsegae-" + detail.code &&
   item.manufacturerRef === detail.ref && ([detail.url, SHINSEGAE_HOME, SHINSEGAE_BEAUTY].includes(item.priceEvidenceUrl) ||
     (productId === "p17" && item.priceEvidenceUrl === SHINSEGAE_REVIEW_ANR &&
       matchesReviewedListing(productId, storeId, item, reviews)));
 const bottle = pilotBottle(productId);
 if (!bottle) return true;
 if (storeId === 'shinsegae') return item.id === 'shinsegae-' + bottle.ssgCode &&
   [SHINSEGAE_HOME, SHINSEGAE_LIQUOR].includes(item.priceEvidenceUrl);
 if (storeId !== 'shilla') return true;
 return item.id === 'shilla-' + bottle.shillaSku && item.priceEvidenceUrl === bottle.shillaUrl;
}
const diptyqueBrands = ['Diptyque', '딥티크', '딥디크', '디프티크'];
const brands = {
 p117:diptyqueBrands,p118:diptyqueBrands,
 p1:['CREED','크리드'],p2:['Jo Malone','Jo Malone London','조말론','조말론런던'],p3:['Sulwhasoo','설화수'],p4:['SK-II','에스케이투'],p5:['Glenfiddich','글렌피딕'],
 p6:['Hibiki','히비키','Suntory','산토리'],p9:diptyqueBrands,p116:diptyqueBrands,p10:['Byredo','바이레도'],p11:['Le Labo','르 라보'],p12:['Chanel','샤넬'],p13:['Dior','디올'],p14:['Tom Ford','Tom Ford Beauty','톰 포드 뷰티'],
 p15:['Maison Margiela','Maison Margiela Fragrances','메종 마르지엘라 향수'],p16:['Penhaligons','펜할리곤스'],p17:['Estee Lauder','에스티 로더'],p18:['Lancome','랑콤'],p19:['Hera','헤라'],
 p20:['Kiehls','키엘'],p21:['La Mer','라 메르'],p22:['Shiseido','시세이도'],p23:['Biotherm','비오템'],p24:['Aesop','이솝'],p25:['Ballantines','발렌타인'],
 p26:['Johnnie Walker','조니워커'],p27:['Macallan','The Macallan','맥캘란'],p28:['Yamazaki','야마자키'],p29:['Royal Salute','로얄살루트'],p30:['Glenmorangie','글렌모렌지'],p31:['Hennessy','헤네시'],p32:['Don Julio','돈훌리오'],
 p71:['KGC','정관장'],p74:['Solgar','솔가'],p92:['Sony','소니'],p101:['Sony','소니'],p102:['Sony','소니'],p103:['GNC'],
};
const normalizeBrand = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\p{Script=Latin}/gu, letter => letter.normalize('NFD').replace(/\p{M}/gu, '')).replace(/[^a-z0-9가-힣]/g, '');
// One fail-closed matching policy for exported pages, live results and daily snapshots.
const doSonEdt = { name: /do\s*son|도\s*손/i, variant: 'edt', reject: /limited|리미티드|한정|edition|에디션/i };
const rules = {
 p1: { name: /aventus|어벤투스/i, reject: /cologne|코롱|absolu|앱솔루|압솔루|앱솔뤼|for\s*her|포\s*허/i },
 p2: { name: /english\s*pear.*freesia|잉글리쉬\s*페어.*프리지아/i, require: /cologne|코롱/i, reject: /diffuser|디퓨저|로션|바디|캔들|mist|미스트|트리오/i },
 p3: { name: /first\s*care|윤조/i },
 p4: { name: /facial\s*treatment\s*essence|페이셜\s*트리트먼트\s*에센스|피테라/i, reject: /\bmen\b|맨\s*페이셜/i },
 p5: { name: /glenfiddich|글렌피딕/i, variant: '15년', require: /solera|솔레라/i, reject: /perpetual|퍼페추얼|sherry|셰리|쉐리/i },
 p6: { name: /(?:hibiki|히비키)\s*(?:japanese\s*harmony|재패니즈\s*하모니)/i, reject: /master|마스터|blend.er.s?\s*choice|블렌더|edition|에디션|limited|한정/i },
 p9: doSonEdt, p117: doSonEdt, p118: doSonEdt,
 p116: { name: /do\s*son|도\s*손/i, variant: 'edp', reject: /limited|리미티드|한정|edition|에디션/i },
 p10: { name: /blanche|블랑쉬/i, variant: 'edp', reject: /absolu|앱솔뤼|압솔뤼|앱솔루/i },
 p11: { name: /santal\s*33|상탈\s*33/i, variant: 'edp' },
 p12: { name: /bleu|블루\s*드\s*샤넬/i, variant: 'edp' },
 p13: { name: /sauvage|소바쥬|소바주/i, variant: 'edp' },
 p14: { name: /oud\s*wood|오드\s*우드/i, variant: 'edp' },
 p15: { name: /lazy\s*sunday\s*morning|레이지\s*선데이\s*모닝/i },
 p16: { name: /halfeti|할페티/i, variant: 'edp' },
 p17: { name: /advanced\s*night\s*repair|나이트\s*리페어|\bANR\b/i },
 p18: { name: /genifique|제니피끄/i, reject: /ultimate|얼티미트|얼티메이트/i },
 p19: { name: /black\s*cushion|블랙\s*쿠션/i, reject: /톤\s*업|선\s*파운데이션|tone.?up|sun\s*foundation/i },
 p20: { name: /ultra\s*facial.*cream|울트라\s*훼이셜.*크림/i, reject: /oil.?free|오일.?프리/i },
 p21: { name: /moisturizing\s*cream|모이스춰라이징\s*크림/i },
 p22: { name: /ultimune|얼티뮨/i },
 p23: { name: /life\s*plankton|라이프\s*플랑크톤/i },
 p24: { name: /resurrection|레저렉션/i, require: /hand\s*balm|핸드\s*밤/i },
 p25: { name: /ballantine|발렌타인/i, variant: '21년', reject: /edition|에디션|말본|malbon|아티스트|glenburgie|글렌버기|single\s*malt|싱글\s*몰트/i },
 p26: { name: /johnnie\s*walker|조니\s*워커/i, require: /\bblue\b|블루/i, reject: /edition|에디션|xordinaire|엑스오디네어/i },
 p27: { name: /macallan|맥캘란/i, variant: '12년', require: /double\s*cask|더블\s*캐스크/i },
 p28: { name: /yamazaki|야마자키/i, variant: '12년' },
 p29: { name: /royal\s*salute|로얄\s*살루트/i, variant: '21년', reject: /vintage|빈티지|edition|에디션|루나|뉴이어|peated|피[티트]드|피트\s*블렌드/i },
 p30: { name: /glenmorangie|글렌모렌지/i, variant: '10년' },
 p31: { name: /hennessy|헤네시/i, require: /\bXO\b|엑스오/i, reject: /paradis|파라디/i },
 p32: { name: /don\s*julio|돈\s*훌리오/i, require: /1942/, reject: /에디션|한정|edition|limited|lunar\s*new\s*year/i },
 p92: { name: /^(?:무선 노이즈 캔슬링 헤드폰 (?:플래티넘 실버|미드나잇 블루|블랙) )?WH[\s-]*1000XM5\/(?:[BSPL]|PME)(?:\s+노이즈캔슬링\s+헤드폰\s+5세대)?$/i, modelOnly: true },
 p71: { name: /^에브리타임\s*로얄\s*\(\s*30포\s*\)$/, modelOnly: true },
 p74: { name: /^(?:솔가|solgar)\s*(?:비타민|vitamin)\s*D3\s*1000(?:\s*IU)?\s*90(?:정|\s*tablets?)$/i, modelOnly: true },
 p101: { name: /^(?:노이즈캔슬링 무선 이어폰 (?:플래티넘 실버|스모키 핑크|블랙) )?WF[\s-]*1000XM5\/(?:[BSP]|PCE)(?:\s+노이즈캔슬링\s+무선이어폰\s+5세대)?$/i, modelOnly: true },
 p102: { name: /^(?:가벼운 노이즈캔슬링 헤드폰 (?:화이트|블랙) )?WH[\s-]*CH720N\/(?:[BWN]|BCE)$/i, modelOnly: true },
 p103: { name: /^메가맨\s*스포츠\s*남성\s*멀티비타민\s*180정(?:\s*\(비타민,종합,BCAA\))?$/, modelOnly: true },
};
export function supportsOfferValidation(product) {
 return Boolean(rules[product.id] || verifiedIdentities[product.id]);
}

function matchesBrand(product, item) {
 return !product.brand || (brands[product.id] ?? [product.brand]).some(brand => normalizeBrand(brand) === normalizeBrand(item.brand));
}

function matchesNamedVariant(rule, title) {
 if (!rule.name.test(title) || (rule.require && !rule.require.test(title))) return false;
 if (!rule.variant) return true;
 const variants = catalogVariants(normalizeCatalogText(title));
 return variants.length === 1 && variants[0] === rule.variant;
}

// Related candidates may be special editions, but must still belong to the requested product family.
export function isRelatedProductOffer(product, item) {
 if (isDoSon75ml(product.id) || rules[product.id] === doSonEdt) return isVerifiedProductOffer(product, item);
 if (!matchesBrand(product, item)) return false;
 const title = (item.title ?? '').normalize('NFKC');
 const rule = rules[product.id];
 if (rule) return matchesNamedVariant(rule, title);
 const identity = verifiedIdentities[product.id];
 if (identity?.offers.some(offer => offer.id === item.id)) return true;
 const name = compactCatalogText(normalizeCatalogText(product.name ?? ''));
 return name.length > 2 && compactCatalogText(normalizeCatalogText(title)).includes(name);
}

function isStandardBlueLabel(title) {
 // The standard listing consists of the brand, Blue Label, size and optional whisky/ABV description.
 const remainder = normalizeLiquidSizes(title)
   .replace(/johnnie\s*walker|조니\s*워커|blue(?:\s*label)?|블루(?:\s*라벨)?/gi, '')
   .replace(/\b(?:blended|scotch|whisk[e]?y|abv)\b|블렌디드|스카치|위스키/gi, '')
   .replace(/\d+(?:\.\d+)?\s*(?:ml|%)/gi, '');
 return !/[\p{L}\p{N}]/u.test(remainder);
}

/** @typedef {{id?:string,brand?:string,title?:string,manufacturerRef?:string,priceKrw?:number|null,priceUsd?:number|null}} OfferIdentity */
/** @param {{id:string,volume:string,brand?:string}} product @param {OfferIdentity} item */
export function getOfferMatchReason(product, item) {
 const sourceTitle = (item.title ?? '').normalize('NFKC');
 const title = product.id === 'p71'
   ? sourceTitle.replace(/^\[BEST\]\s*/i, '').replace(/\(10ml\s*[*×x]\s*30포\)/i, '(30포)')
   : sourceTitle;
 // Guard product kind before matching the model: model names also occur on accessories.
 if (/이어\s*패드|교체용|보호\s*케이스|케이스\s*단품|충전\s*케이스\s*단품|\b(?:earpads?|replacement|accessor(?:y|ies)|shower\s*gel|body\s*(?:wash|lotion|cream|mist))\b|샤워\s*젤|샤워\s*겔|바디\s*(?:워시|로션|크림|미스트)/i.test(title)) return 'different_product_kind';
 if (/\b(?:duo|trio|set|refill|discovery|pack\s*of\s*[2-9]|[2-9]\s*pack)\b|리필|듀오|세트|디스커버리|묶음|[+]|[x×*]\s*\d|(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:개입|개\s*묶음|개\s*세트|팩|박스|병|개)(?![가-힣\d])/i.test(title)) return 'bundle_or_refill';
 if (/(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:개(?:입|묶음|세트)?|병|박스|팩|pcs?\b|pieces?\b|bottles?\b)/i.test(title)) return 'bundle_or_refill';
 const identity = verifiedIdentities[product.id];
 if (identity) {
   const normalize = value => String(value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
   return identity.offers.some(offer => item.id === offer.id &&
     normalize(item.brand) === normalize(offer.brand) && normalize(title) === normalize(offer.title) &&
     (!("manufacturerRef" in offer) || item.manufacturerRef === offer.manufacturerRef)) ? null : 'different_or_unverified_model';
 }
 const rule = rules[product.id];
 if (!rule) return 'model_not_verified';
 if (!matchesBrand(product, item)) return 'brand_not_verified';
 if (!title || !matchesNamedVariant(rule, title) || (rule.reject && rule.reject.test(title))) return 'different_or_unverified_model';
 if (!matchesDoSonReference(product.id, item.manufacturerRef)) return 'manufacturer_reference_not_verified';
 if (product.id === 'p116' && item.id?.startsWith('shilla-') && item.id !== DO_SON_EDP_SHILLA_ID) return 'different_or_unverified_model';
 if (product.id === 'p32' && item.id?.startsWith('shilla-') &&
     (item.id !== 'shilla-254931000001' || (item.manufacturerRef && item.manufacturerRef !== 'DON JULIO 1942 0.75L'))) return 'manufacturer_reference_not_verified';
 const detail = shinsegaeDetail(product.id);
 const shilla = shillaDetail(product.id);
 if (product.id === 'p102' && item.id === 'shilla-' + shillaCollectionDetail(product.id).sku &&
     !/WH[\s-]*CH720N\/W$/i.test(title.trim())) return 'different_or_unverified_model';
 if (shilla && item.id?.startsWith('shilla-')) {
   if (item.id !== 'shilla-' + shilla.sku || item.manufacturerRef !== shilla.ref) return 'manufacturer_reference_not_verified';
 } else if (detail && item.manufacturerRef && item.manufacturerRef !== detail.ref) return 'manufacturer_reference_not_verified';
 if (detail && item.id?.startsWith('shinsegae-') &&
   (item.id !== 'shinsegae-' + detail.code || item.manufacturerRef !== detail.ref)) return 'manufacturer_reference_not_verified';
 if (product.id === 'p26' && !isStandardBlueLabel(title)) return 'different_or_unverified_model';
 if (product.id === 'p29' && item.id?.startsWith('shilla-') && item.id !== ROYAL_SALUTE_SIGNATURE_SHILLA_ID) return 'different_or_unverified_model';
 const bottle = pilotBottle(product.id);
 if (bottle) {
  // These retailers have distinct SKUs for the standard bottle and limited editions.
  if (item.id?.startsWith('shilla-') && item.id !== 'shilla-' + bottle.shillaSku) return 'different_or_unverified_model';
  if (item.id?.startsWith('shinsegae-') && item.id !== 'shinsegae-' + bottle.ssgCode) return 'different_or_unverified_model';
 }
 const capacities = normalizeLiquidSizes(title).match(/[\d.,]*\d\s*(?:ml|g)(?![a-z])/gi) ?? [];
 if (capacities.length > 1) return 'multiple_sizes';
 if (!rule.modelOnly) {
  const volume = product.volume.match(/^(\d+(?:\.\d+)?)\s*(ml|g)$/i);
  if (!volume) return 'size_not_verified';
  const observed = capacities[0]?.match(/^([\d.]+)\s*(ml|g)$/i);
  if (!observed || Number(observed[1]) !== Number(volume[1]) || observed[2].toLowerCase() !== volume[2].toLowerCase()) return 'size_not_verified';
 }
 return null;
}
/** @param {{id:string,volume:string,brand?:string}} product @param {OfferIdentity} item */
export function isVerifiedProductOffer(product, item) { return getOfferMatchReason(product,item) === null; }
/** @template T @param {{id:string,volume:string}} product @param {T} snapshot @returns {T} */
export function filterVerifiedSnapshot(product, snapshot, reviews) {
 if (!snapshot || typeof snapshot !== 'object' || !('sources' in snapshot)) return snapshot;
 const value = /** @type {{sources:Record<string,any>}} */ (snapshot);
 const sources = Object.fromEntries(Object.entries(value.sources).map(([id,source]) => {
  const verified = (source.items ?? []).filter(item => isVerifiedProductOffer(product,item) && hasPublicPriceEvidence(product.id, id, item, reviews));
  const items = id === 'shilla' ? verified.map(normalizeShillaSnapshotItem).filter(Boolean) : verified.filter(item => item.priceBasis === "guest");
  return [id,{...source,items,...(source.items?.length && !items.length ? {status:'error',error:'product_match_failed'} : {})}];
 }));
 return /** @type {T} */ ({...snapshot,sources});
}

// Keep a verified product photo independently of any price, timestamp or stock state.
// Recheck the saved identity on read, including variant/size and retailer SKU.
function productPhoto(product, storeId, item) {
 if (typeof item?.id !== "string" || !item.id.startsWith(storeId + "-") || typeof item.imageUrl !== "string" ||
     !isVerifiedProductOffer(product, item) || !hasPublicPriceEvidence(product.id, storeId, item)) return;
 const { id, title, brand, manufacturerRef, priceEvidenceUrl, imageUrl } = item;
 const domain = { shilla: "shilladfs.com", shinsegae: "ssgdfs.com", lotte: "lottedfs.com", hyundai: "hddfs.com" }[storeId];
 if (!domain || !URL.canParse(imageUrl)) return;
 const url = new URL(imageUrl);
 if (url.protocol !== "https:" || url.username || url.password ||
     !(url.hostname === domain || url.hostname.endsWith("." + domain))) return;
 return { storeId, id, title, brand, manufacturerRef, priceEvidenceUrl, imageUrl };
}

function snapshotPhoto(product, snapshot, previous) {
 const saved = previous ?? snapshot.productImage;
 const prior = saved && productPhoto(product, saved.storeId, saved);
 const entries = Object.entries(snapshot.sources).flatMap(([storeId, source]) =>
   source.items.filter(item => item.imageUrl).map(item => ({ storeId, item })));
 // Refresh the URL for the same SKU. A different cheapest seller must not displace it.
 if (prior) {
   const current = entries.find(row => row.storeId === prior.storeId && row.item.id === prior.id);
   return productPhoto(product, prior.storeId, current?.item) ?? prior;
 }
 for (const { storeId, item } of entries.sort((a, b) => a.item.priceKrw - b.item.priceKrw)) {
   const photo = productPhoto(product, storeId, item);
   if (photo) return photo;
 }
}

// Daily collection may replace every store row. Migrate pre-existing snapshots on
// their first refresh, before an empty result can discard the last verified photo.
export function retainProductImage(product, current, previous) {
 const verified = filterVerifiedSnapshot(product, current);
 const prior = previous?.sources && previous.productId === product.id && previous.productSlug === product.slug
   ? snapshotPhoto(product, filterVerifiedSnapshot(product, previous)) : undefined;
 return { ...verified, productImage: snapshotPhoto(product, verified, prior) };
}

// Validate the feed before deciding whether a newer offer supersedes a review.
/** @template T @param {{id:string,volume:string}} product @param {T} snapshot @param {number} [now] @param {typeof import("../../data/official-store-checks.json")} [reviews] @returns {T} */
export function preparePriceSnapshot(product, snapshot, now = Date.now(), reviews) {
 const verified = filterVerifiedSnapshot(product, snapshot);
 if (!verified?.sources) return verified;
 const productImage = snapshotPhoto(product, verified);
 return filterVerifiedSnapshot(product, applyStoreChecks({ ...verified, productImage }, now, reviews), reviews);
}
