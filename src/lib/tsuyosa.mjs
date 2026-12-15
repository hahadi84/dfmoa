// Manufacturer references identify the dial, not a duty-free listing or a price.
export const tsuyosaModels = [
  { ref: "NJ0150-81L", dial: "블루", url: "https://citizenwatch.eu/en/p/nj0150-81l/" },
  { ref: "NJ0150-81Z", dial: "옐로", url: "https://citizenwatch.eu/en/p/nj0150-81z/" },
];

// Candidates go to editorial review only. Never assign either dial's price to the NJ015 family.
export function tsuyosaCandidate(item) {
  if (!/^(?:citizen|시티즌)$/i.test(item.brand?.trim())) return false;
  const ref = item.manufacturerRef?.trim().toUpperCase();
  const model = tsuyosaModels.find(row => row.ref === ref);
  if (!model) return false;
  const title = item.title?.toUpperCase() ?? "";
  const codes = title.match(/NJ\d+[\s-]*[A-Z0-9]+/g) ?? [];
  return codes.length === 1 && codes[0].replace(/[\s-]/g, "") === ref.replace("-", "");
}
