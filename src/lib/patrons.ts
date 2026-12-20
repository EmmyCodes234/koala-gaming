/**
 * Founding Patron Drive — one catalog shared by the donate page, the
 * achievements list, the Bachs checkout route and the webhook fulfilment.
 *
 * Rules that live here so they cannot drift:
 * - Tier names are one word plus "Tier".
 * - Thresholds are naira-first and uncapped (no scarcity, no counters).
 * - Patrons get a badge and our thanks. Nothing that changes the game.
 * - Gifts can be paid in naira or in the local currencies Bachs collects
 *   across Africa (mobile money), plus international cards and crypto.
 */

export type PatronRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export type PatronSymbol = "leaf" | "compass" | "star" | "tile" | "crown" | "bolt";

export interface PatronTier {
  id: string;
  badgeId: string;
  /** Single-word animal name, e.g. "Joey". */
  animal: string;
  /** Display heading: single word + "Tier", e.g. "Joey Tier". */
  name: string;
  amountNgn: number;
  thresholdLabel: string;
  rarity: PatronRarity;
  symbol: PatronSymbol;
  priority: number;
  badgeArt: string;
  /** Shown on the patron's profile banner and badge tooltip. */
  description: string;
  /** One-sentence explanation on the donate page. */
  blurb: string;
}

export const PATRON_DRIVE_NAME = "Koala's 2026 Founding Patron Drive";

/** Achievement event id used since the first manual patron grants. */
export const PATRON_DRIVE_EVENT_ID = "founding-patron-drive";

export const PATRON_DRIVE_MIN_NGN = 2_000;
export const PATRON_DRIVE_MAX_NGN = 10_000_000;

/** Format whole naira with thousands separators: 25000 -> "₦25,000". */
export function formatNaira(amountNgn: number): string {
  const whole = Math.round(amountNgn);
  const sign = whole < 0 ? "-" : "";
  const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}₦${digits}`;
}

function tier(
  input: Omit<PatronTier, "thresholdLabel" | "description" | "badgeArt" | "name">,
): PatronTier {
  const thresholdLabel = `${formatNaira(input.amountNgn)}+`;
  return {
    ...input,
    name: `${input.animal} Tier`,
    thresholdLabel,
    description: `Gave ${thresholdLabel} during ${PATRON_DRIVE_NAME}.`,
    badgeArt: `/badges/patron-${input.id}.png`,
  };
}

/** Ascending by threshold. Keep this order for display and tier lookup. */
export const PATRON_TIERS: PatronTier[] = [
  tier({
    id: "joey",
    badgeId: "patron_joey",
    animal: "Joey",
    amountNgn: 2_000,
    rarity: "common",
    symbol: "leaf",
    priority: 580,
    blurb: "A small, steady gift that helps keep the lights on and the board free.",
  }),
  tier({
    id: "bilby",
    badgeId: "patron_bilby",
    animal: "Bilby",
    amountNgn: 10_000,
    rarity: "uncommon",
    symbol: "compass",
    priority: 620,
    blurb: "Covers a real slice of what it takes to keep Koala running every month.",
  }),
  tier({
    id: "quokka",
    badgeId: "patron_quokka",
    animal: "Quokka",
    amountNgn: 25_000,
    rarity: "rare",
    symbol: "star",
    priority: 660,
    blurb: "Backs the boring, essential parts: servers, dictionaries, and uptime.",
  }),
  tier({
    id: "wombat",
    badgeId: "patron_wombat",
    animal: "Wombat",
    amountNgn: 50_000,
    rarity: "epic",
    symbol: "tile",
    priority: 700,
    blurb: "Puts meaningful weight behind a free, ad-free Scrabble club.",
  }),
  tier({
    id: "guardian",
    badgeId: "patron_guardian",
    animal: "Guardian",
    amountNgn: 150_000,
    rarity: "legendary",
    symbol: "crown",
    priority: 830,
    blurb: "A serious commitment to keeping Koala independent and open to everyone.",
  }),
  tier({
    id: "sponsor",
    badgeId: "patron_sponsor",
    animal: "Sponsor",
    amountNgn: 500_000,
    rarity: "legendary",
    symbol: "bolt",
    priority: 850,
    blurb: "Underwrites Koala's running costs so every player can keep playing for free.",
  }),
];

const BY_ID = new Map(PATRON_TIERS.map((entry) => [entry.id, entry]));
const BY_BADGE_ID = new Map(PATRON_TIERS.map((entry) => [entry.badgeId, entry]));

export function patronTierById(id: string | null | undefined): PatronTier | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function patronTierByBadgeId(badgeId: string | null | undefined): PatronTier | undefined {
  return badgeId ? BY_BADGE_ID.get(badgeId) : undefined;
}

/** Highest tier whose threshold the gift reaches, or undefined below Joey. */
export function patronTierForAmount(amountNgn: number): PatronTier | undefined {
  if (!Number.isFinite(amountNgn)) return undefined;
  let matched: PatronTier | undefined;
  for (const entry of PATRON_TIERS) {
    if (amountNgn >= entry.amountNgn) matched = entry;
  }
  return matched;
}

export function isPatronBadgeId(badgeId: string | null | undefined): boolean {
  return Boolean(patronTierByBadgeId(badgeId));
}

// ---------------------------------------------------------------------------
// Currencies — every fiat currency Bachs can price a checkout in, plus the
// stablecoins and crypto rails it offers alongside them. `ngnPerUnit` is a
// deliberately conservative fixed rate for the drive (rates checked
// 2026-12-20, rounded down), so a local price never converts to less than the
// naira threshold it is meant to match.
// ---------------------------------------------------------------------------

export type PatronCurrencyGroup = "default" | "africa" | "international";

export interface PatronCurrency {
  code: string;
  name: string;
  region: string;
  symbol: string;
  /** Conservative fixed NGN value of one unit of this currency. */
  ngnPerUnit: number;
  /** Round local prices up to this step so the naira threshold is always met. */
  roundTo: number;
  decimals: number;
  /** What Bachs offers for this currency. */
  methods: string;
  /** Short label for the donate-page currency chips. */
  chip: string;
  /**
   * ISO country code for the round flag shown in the currency picker. Omitted
   * for the CFA franc zones, which span many countries and get a CFA badge.
   */
  flagCountry?: string;
  group: PatronCurrencyGroup;
}

export const PATRON_CURRENCIES: PatronCurrency[] = [
  {
    code: "NGN",
    name: "Nigerian Naira",
    region: "Nigeria",
    symbol: "₦",
    ngnPerUnit: 1,
    roundTo: 1,
    decimals: 0,
    methods: "Card, bank transfer, or OPay",
    chip: "₦ NGN",
    flagCountry: "NG",
    group: "default",
  },
  {
    code: "GHS",
    name: "Ghanaian Cedi",
    region: "Ghana",
    symbol: "GH₵",
    ngnPerUnit: 115,
    roundTo: 5,
    decimals: 0,
    methods: "Mobile money — MTN MoMo, Telecel, AirtelTigo",
    chip: "GH₵ GHS",
    flagCountry: "GH",
    group: "africa",
  },
  {
    code: "KES",
    name: "Kenyan Shilling",
    region: "Kenya",
    symbol: "KSh",
    ngnPerUnit: 10.6,
    roundTo: 50,
    decimals: 0,
    methods: "Mobile money — M-Pesa, Airtel Money, T-Kash",
    chip: "KSh KES",
    flagCountry: "KE",
    group: "africa",
  },
  {
    code: "TZS",
    name: "Tanzanian Shilling",
    region: "Tanzania",
    symbol: "TSh",
    ngnPerUnit: 0.5,
    roundTo: 500,
    decimals: 0,
    methods: "Mobile money — M-Pesa, Tigo Pesa, Airtel Money",
    chip: "TSh TZS",
    flagCountry: "TZ",
    group: "africa",
  },
  {
    code: "UGX",
    name: "Ugandan Shilling",
    region: "Uganda",
    symbol: "USh",
    ngnPerUnit: 0.325,
    roundTo: 500,
    decimals: 0,
    methods: "Mobile money — MTN MoMo, Airtel Money",
    chip: "USh UGX",
    flagCountry: "UG",
    group: "africa",
  },
  {
    code: "RWF",
    name: "Rwandan Franc",
    region: "Rwanda",
    symbol: "FRw",
    ngnPerUnit: 0.9,
    roundTo: 100,
    decimals: 0,
    methods: "Mobile money — MTN MoMo, Airtel Money",
    chip: "FRw RWF",
    flagCountry: "RW",
    group: "africa",
  },
  {
    code: "MWK",
    name: "Malawian Kwacha",
    region: "Malawi",
    symbol: "MK",
    ngnPerUnit: 0.79,
    roundTo: 100,
    decimals: 0,
    methods: "Mobile money — TNM Mpamba, Airtel Money",
    chip: "MK MWK",
    flagCountry: "MW",
    group: "africa",
  },
  {
    code: "ZMW",
    name: "Zambian Kwacha",
    region: "Zambia",
    symbol: "ZK",
    ngnPerUnit: 63,
    roundTo: 5,
    decimals: 0,
    methods: "Mobile money — MTN MoMo, Airtel Money, Zamtel",
    chip: "ZK ZMW",
    flagCountry: "ZM",
    group: "africa",
  },
  {
    code: "XAF",
    name: "Central African CFA Franc",
    region: "Central Africa (CEMAC)",
    symbol: "FCFA",
    ngnPerUnit: 2.2,
    roundTo: 100,
    decimals: 0,
    methods: "Mobile money — MTN MoMo, Orange Money",
    chip: "FCFA XAF",
    group: "africa",
  },
  {
    code: "XOF",
    name: "West African CFA Franc",
    region: "West Africa (UEMOA)",
    symbol: "CFA",
    ngnPerUnit: 2.2,
    roundTo: 100,
    decimals: 0,
    methods: "Mobile money — Orange Money, MTN MoMo, Moov Money, Wave",
    chip: "CFA XOF",
    group: "africa",
  },
  {
    code: "USD",
    name: "US Dollar",
    region: "International",
    symbol: "$",
    ngnPerUnit: 1390,
    roundTo: 0.1,
    decimals: 2,
    methods: "Card (Visa, Mastercard, Apple Pay, Google Pay) and crypto",
    chip: "$ USD",
    flagCountry: "US",
    group: "international",
  },
  {
    code: "GBP",
    name: "British Pound",
    region: "United Kingdom",
    symbol: "£",
    ngnPerUnit: 1720,
    roundTo: 0.1,
    decimals: 2,
    methods: "Card",
    chip: "£ GBP",
    flagCountry: "GB",
    group: "international",
  },
  {
    code: "EUR",
    name: "Euro",
    region: "Eurozone",
    symbol: "€",
    ngnPerUnit: 1445,
    roundTo: 0.1,
    decimals: 2,
    methods: "Card",
    chip: "€ EUR",
    flagCountry: "EU",
    group: "international",
  },
  {
    code: "CAD",
    name: "Canadian Dollar",
    region: "Canada",
    symbol: "C$",
    ngnPerUnit: 965,
    roundTo: 0.1,
    decimals: 2,
    methods: "Card",
    chip: "C$ CAD",
    flagCountry: "CA",
    group: "international",
  },
  {
    code: "AUD",
    name: "Australian Dollar",
    region: "Australia",
    symbol: "A$",
    ngnPerUnit: 894,
    roundTo: 0.1,
    decimals: 2,
    methods: "Card",
    chip: "A$ AUD",
    flagCountry: "AU",
    group: "international",
  },
];

const CURRENCY_BY_CODE = new Map(PATRON_CURRENCIES.map((entry) => [entry.code, entry]));

export function patronCurrency(code: string | null | undefined): PatronCurrency | undefined {
  return code ? CURRENCY_BY_CODE.get(code.trim().toUpperCase()) : undefined;
}

/**
 * ISO country code -> the currency Bachs can actually collect there. Countries
 * outside this map fall back to USD (international card), never naira, so a
 * donor in Liberia (US dollars) or anywhere else isn't shown a naira price.
 */
const COUNTRY_CURRENCY: Record<string, string> = {
  NG: "NGN",
  GH: "GHS",
  KE: "KES",
  TZ: "TZS",
  UG: "UGX",
  RW: "RWF",
  MW: "MWK",
  ZM: "ZMW",
  // CEMAC (Central African CFA)
  CM: "XAF",
  GA: "XAF",
  CG: "XAF",
  TD: "XAF",
  CF: "XAF",
  GQ: "XAF",
  // UEMOA (West African CFA)
  SN: "XOF",
  CI: "XOF",
  ML: "XOF",
  BF: "XOF",
  BJ: "XOF",
  TG: "XOF",
  NE: "XOF",
  GW: "XOF",
  US: "USD",
  LR: "USD",
  GB: "GBP",
  CA: "CAD",
  AU: "AUD",
  // Eurozone
  DE: "EUR",
  FR: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  BE: "EUR",
  IE: "EUR",
  PT: "EUR",
  AT: "EUR",
  FI: "EUR",
  GR: "EUR",
  LU: "EUR",
  CY: "EUR",
  MT: "EUR",
  EE: "EUR",
  LV: "EUR",
  LT: "EUR",
  SK: "EUR",
  SI: "EUR",
  HR: "EUR",
};

/**
 * Currency to preselect for a visitor, from their country (Cloudflare's
 * `cf-ipcountry` header). Unknown countries get USD rather than naira.
 */
export function suggestedCurrencyForCountry(countryCode: string | null | undefined): string {
  const country = (countryCode ?? "").trim().toUpperCase();
  if (!country) return "NGN";
  const mapped = COUNTRY_CURRENCY[country];
  if (mapped) return mapped;
  // Cloudflare sends "XX" for unknown and "T1" for Tor; keep the canonical
  // naira default there rather than guessing a dollar price.
  if (/^[A-Z]{2}$/.test(country) && country !== "XX") return "USD";
  return "NGN";
}

/**
 * Bachs corridors to offer for a fiat currency, passed as
 * `payment_method_types`. Returns null when we must not restrict: Bachs
 * refuses a restriction containing only `USD_CARD`, and with crypto in the
 * list it opens crypto first, so card currencies are left to Bachs.
 */
export function paymentMethodTypesForCurrency(currencyCode: string): string[] | null {
  const code = currencyCode.trim().toUpperCase();
  switch (code) {
    case "NGN":
      return ["NGN_CARD", "NGN_BANK_TRANSFER", "NGN_OPAY"];
    case "USD":
    case "GBP":
    case "EUR":
    case "CAD":
    case "AUD":
      return null;
    case "GHS":
      return ["MOMO_GHS"];
    case "KES":
      return ["MOMO_KES"];
    case "TZS":
      return ["MOMO_TZS"];
    case "UGX":
      return ["MOMO_UGX"];
    case "RWF":
      return ["MOMO_RWF"];
    case "MWK":
      return ["MOMO_MWK"];
    case "ZMW":
      return ["MOMO_ZMW"];
    case "XAF":
      return ["MOMO_XAF"];
    case "XOF":
      return ["MOMO_XOF"];
    default:
      return null;
  }
}

/** Currencies offered directly in the donate-page selector. */
export const SELECTABLE_PATRON_CURRENCIES: PatronCurrency[] = PATRON_CURRENCIES.filter(
  (entry) => entry.group !== "international" || entry.code === "USD",
);

/** Round a number to a fixed number of decimal places. */
function roundToDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Local price for a naira amount, rounded up to a friendly step. */
export function localAmountForNgn(amountNgn: number, currencyCode: string): number {
  const currency = patronCurrency(currencyCode);
  if (!currency) return Math.round(amountNgn);
  if (currency.code === "NGN") return Math.round(amountNgn);
  const raw = amountNgn / currency.ngnPerUnit;
  const step = currency.roundTo;
  const units = Math.ceil(raw / step - 1e-9);
  return roundToDecimals(units * step, currency.decimals);
}

/** Conservative NGN value of an amount paid in a local currency. */
export function ngnEquivalentForLocal(amountLocal: number, currencyCode: string): number {
  const currency = patronCurrency(currencyCode);
  if (!currency) return NaN;
  return amountLocal * currency.ngnPerUnit;
}

/** Conservative NGN value of a local-currency amount entered by the donor. */
export function ngnValueForLocalAmount(amountLocal: number, currencyCode: string): number {
  const currency = patronCurrency(currencyCode);
  if (!currency) return NaN;
  return Math.round(amountLocal * currency.ngnPerUnit);
}

/** Price of a tier in the given currency. */
export function tierLocalAmount(tier: PatronTier, currencyCode: string): number {
  return localAmountForNgn(tier.amountNgn, currencyCode);
}

/** Highest tier a local-currency gift reaches, or undefined below Joey. */
export function patronTierForLocalAmount(
  amountLocal: number,
  currencyCode: string,
): PatronTier | undefined {
  if (!Number.isFinite(amountLocal)) return undefined;
  let matched: PatronTier | undefined;
  for (const entry of PATRON_TIERS) {
    if (amountLocal + 1e-9 >= tierLocalAmount(entry, currencyCode)) matched = entry;
  }
  return matched;
}

/**
 * Locked local prices passed to Bachs as `pricing.currency_options`, for every
 * currency except the checkout's primary one, so the hosted currency picker
 * shows the same rounded prices as the donate page.
 */
export function currencyOptionsForNgn(
  amountNgn: number,
  primaryCurrency: string = "NGN",
): Record<string, string> {
  const primary = primaryCurrency.trim().toUpperCase();
  const options: Record<string, string> = {};
  for (const currency of PATRON_CURRENCIES) {
    if (currency.code === primary) continue;
    options[currency.code] =
      currency.code === "NGN"
        ? amountNgn.toFixed(2)
        : localAmountForNgn(amountNgn, currency.code).toFixed(2);
  }
  return options;
}

/** Format an amount in a currency: 25000 NGN -> "₦25,000", 220 GHS -> "GH₵ 220". */
export function formatMoney(amount: number, currencyCode: string): string {
  const currency = patronCurrency(currencyCode) ?? PATRON_CURRENCIES[0];
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixed = safe.toFixed(currency.decimals);
  const [wholeRaw, frac] = fixed.split(".");
  const whole = wholeRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const number = frac ? `${whole}.${frac}` : whole;
  const separator = currency.symbol.length > 1 ? " " : "";
  return `${currency.symbol}${separator}${number}`;
}

// ---------------------------------------------------------------------------
// Webhook payment resolution. The checkout session carries server-set
// metadata (`amountNgn`, `tierId`) because Bachs may convert a naira price
// into another currency at its own live rate. We still recompute from the
// paid amount whenever we can, and only lean on metadata when the paid
// amount is consistent with it (or for volatile crypto outside our table).
// ---------------------------------------------------------------------------

export interface PatronPaymentInput {
  currency: string;
  paidAmount: number;
  metaAmountNgn?: number | null;
  metaTierId?: string | null;
}

export interface PatronPaymentResolution {
  /** Canonical NGN value of the gift, used for bookkeeping and the tier lookup. */
  ngnValue: number;
  tierId?: string;
  /** True when the NGN value came from server-set checkout metadata. */
  fromMetadata: boolean;
}

/** How much below the metadata NGN value a converted payment may land. */
const METADATA_TRUST_RATIO = 0.85;

export function resolvePatronPayment(input: PatronPaymentInput): PatronPaymentResolution | null {
  const currencyCode = String(input.currency ?? "").trim().toUpperCase();
  const paid = Number(input.paidAmount);
  if (!currencyCode || !Number.isFinite(paid) || paid <= 0) return null;

  const metaRaw = Number(input.metaAmountNgn);
  const metaNgn = Number.isFinite(metaRaw) ? Math.round(metaRaw) : NaN;
  const metaTier = patronTierForAmount(metaNgn);
  const metaTierOk =
    Number.isFinite(metaNgn) &&
    metaNgn >= PATRON_DRIVE_MIN_NGN &&
    metaNgn <= PATRON_DRIVE_MAX_NGN &&
    Boolean(metaTier) &&
    (!input.metaTierId || patronTierById(input.metaTierId)?.id === metaTier?.id);

  const fromMeta = (): PatronPaymentResolution => ({
    ngnValue: metaNgn,
    tierId: metaTier!.id,
    fromMetadata: true,
  });

  // Naira is the canonical currency: always trust what was actually paid.
  if (currencyCode === "NGN") {
    const ngnValue = Math.round(paid);
    return {
      ngnValue,
      tierId: patronTierForAmount(ngnValue)?.id,
      fromMetadata: false,
    };
  }

  // Stablecoins settle 1:1 with the US dollar.
  const isStablecoin = /^(USDT|USDC)_/.test(currencyCode);
  const currency = patronCurrency(isStablecoin ? "USD" : currencyCode);
  if (currency) {
    const paidNgn = Math.round(paid * currency.ngnPerUnit);
    if (metaTierOk && paidNgn >= metaNgn * METADATA_TRUST_RATIO) {
      return fromMeta();
    }
    return {
      ngnValue: paidNgn,
      tierId: patronTierForAmount(paidNgn)?.id,
      fromMetadata: false,
    };
  }

  // Volatile crypto (and anything outside the rate table) relies on the
  // server-set metadata from the checkout session, signed by Bachs.
  if (metaTierOk) return fromMeta();
  return null;
}
