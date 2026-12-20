"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  PATRON_DRIVE_MAX_NGN,
  PATRON_DRIVE_MIN_NGN,
  PATRON_TIERS,
  SELECTABLE_PATRON_CURRENCIES,
  formatMoney,
  formatNaira,
  isPatronBadgeId,
  localAmountForNgn,
  ngnValueForLocalAmount,
  patronCurrency,
  patronTierById,
  patronTierForAmount,
  tierLocalAmount,
  type PatronTier,
} from "@/lib/patrons";
import { AuthModal } from "./AuthModal";
import { useAuth } from "./AuthProvider";
import { RoundFlag } from "./CountryFlag";
import { KoalaFooter } from "./KoalaFooter";
import { MarketingHeader } from "./blog/MarketingHeader";
import { ArrowTileIcon } from "./ScrabbleIcons";

type PendingAction =
  | { kind: "tier"; tierId: string; currency: string; payWith: "fiat" | "crypto" }
  | {
      kind: "custom";
      currency: string;
      payWith: "fiat" | "crypto";
      amountNgn?: number;
      amountLocal?: number;
    };

type PageState = "idle" | "success" | "cancelled";
type BadgeStatus = "checking" | "live" | "pending";

const FAQS: { q: string; a: string }[] = [
  {
    q: "Is this a subscription?",
    a: "No. Every tier is a one-time gift. You won't be charged again, and there's nothing to cancel.",
  },
  {
    q: "Does being a patron give me any gameplay advantage?",
    a: "No. Patron badges don't change your board, bots, ratings, features, or anything else in a game. They're a thank-you badge and nothing more.",
  },
  {
    q: "Is there a limit on how many patrons can join a tier?",
    a: "No. Every tier is unlimited. There's no cap, no countdown, and no \u201climited edition\u201d anything.",
  },
  {
    q: "Can I give an amount that isn't listed?",
    a: "Yes. Use the custom amount box above \u2014 any amount from \u20a62,000 (or the equivalent in your currency), and you'll get the highest tier your gift reaches.",
  },
  {
    q: "I'm not in Nigeria. Can I still become a patron?",
    a: "Yes. The tiers are priced in naira, but you don't have to pay in naira. Pick your currency above and Bachs checkout opens in it: mobile money in Ghana, Kenya, Tanzania, Uganda, Rwanda, Malawi, Zambia, Central Africa and West Africa; cards in NGN, USD, GBP, EUR, CAD or AUD; or crypto. Your badge is exactly the same either way.",
  },
  {
    q: "What if I want to upgrade later?",
    a: "Give again at a higher tier and the higher badge replaces the lower one on your profile. Your earlier gift still counts toward the drive.",
  },
  {
    q: "I paid but my badge hasn't appeared.",
    a: "Thank you \u2014 and sorry for the wait. Bachs confirms payments to us by webhook, which usually lands within seconds. Refresh your profile; if it's still missing after a few minutes, email hello@koalas.lol with the email you paid with and we'll fix it by hand.",
  },
  {
    q: "Can I give without creating an account?",
    a: "You'll need a free Koala account so we know whose profile gets the badge. Signing up takes under a minute and you can play right after.",
  },
  {
    q: "Will you publish a list of patrons?",
    a: "We're not publishing a patron list, a donor wall, or a running total. If you give, your badge is yours and appears wherever Koala shows your name; if you'd rather keep it off your profile, email hello@koalas.lol and we'll sort it out.",
  },
];

const GIFT_USES = [
  {
    title: "Servers & uptime",
    body: "Keeping games, clocks, live watching, and the lobby running around the clock.",
    accent: "#FFD200",
  },
  {
    title: "Dictionaries & word data",
    body: "CSW24 and NWL23 lexicons, plus the data behind Koach, Daily, and Forge.",
    accent: "#00C875",
  },
  {
    title: "Building Koala",
    body: "New bots like Pebble and Baloney, events like Santa's Twelve Doors, and the next round of fixes.",
    accent: "#0084FF",
  },
];

const PAYMENT_METHODS = [
  {
    title: "African mobile money",
    body: "Pay in your local currency from Ghana, Kenya, Tanzania, Uganda, Rwanda, Malawi, Zambia, Central Africa or West Africa.",
    chips: ["GHS", "KES", "TZS", "UGX", "RWF", "MWK", "ZMW", "XAF", "XOF"],
    accent: "#00C875",
  },
  {
    title: "Cards & transfers",
    body: "Nigerian cards, bank transfer and OPay, plus international Visa, Mastercard, Apple Pay and Google Pay in NGN, USD, GBP, EUR, CAD or AUD.",
    chips: ["NGN", "USD", "GBP", "EUR", "CAD", "AUD"],
    accent: "#FFD200",
  },
  {
    title: "Crypto",
    body: "USDT, USDC, ETH, SOL, BNB or CELO on the networks Bachs supports.",
    chips: ["USDT", "USDC", "ETH", "SOL", "BNB", "CELO"],
    accent: "#0084FF",
  },
];

function sanitizeAmountInput(raw: string, decimals: number): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (decimals <= 0) return cleaned.replace(/\./g, "").slice(0, 12);
  const [whole, ...rest] = cleaned.split(".");
  if (rest.length === 0) return whole.slice(0, 9);
  return `${whole.slice(0, 9)}.${rest.join("").slice(0, decimals)}`;
}

const inputClass =
  "w-full min-w-0 bg-transparent text-[15px] font-semibold tabular-nums text-[#111111] outline-none placeholder:text-[#a39a8b]";

export function DonatePageClient({ suggestedCurrency = "NGN" }: { suggestedCurrency?: string }) {
  const { user, authLoaded, setAuthUser, refreshAuth } = useAuth();

  const [pageState, setPageState] = useState<PageState>("idle");
  const [badgeStatus, setBadgeStatus] = useState<BadgeStatus>("checking");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState("");
  const [currencyCode, setCurrencyCode] = useState(() =>
    patronCurrency(suggestedCurrency) ? suggestedCurrency : "NGN",
  );
  const [payWithCrypto, setPayWithCrypto] = useState(false);
  const [lastTierId, setLastTierId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signup");
  const pendingRef = useRef<PendingAction | null>(null);

  const currency = patronCurrency(currencyCode) ?? SELECTABLE_PATRON_CURRENCIES[0];
  const isNgn = currency.code === "NGN";
  const minLocal = localAmountForNgn(PATRON_DRIVE_MIN_NGN, currency.code);
  const minLocalLabel = formatMoney(minLocal, currency.code);

  const successTier = lastTierId ? patronTierById(lastTierId) : undefined;
  const customAmountLocal = customAmount ? Number(customAmount) : NaN;
  const customAmountNgn = Number.isFinite(customAmountLocal)
    ? isNgn
      ? Math.round(customAmountLocal)
      : ngnValueForLocalAmount(customAmountLocal, currency.code)
    : NaN;
  const customTier =
    Number.isFinite(customAmountNgn) &&
    customAmountNgn >= PATRON_DRIVE_MIN_NGN &&
    customAmountNgn <= PATRON_DRIVE_MAX_NGN
      ? patronTierForAmount(customAmountNgn)
      : undefined;

  const handleCurrencyChange = (code: string) => {
    if (code === currency.code) return;
    setCurrencyCode(code);
    setCustomAmount("");
    setError(null);
  };

  // Region default may be a currency outside the short picker list (GBP, CAD,
  // AUD, EUR); keep it visible as the selected chip instead of hiding it.
  const pickerCurrencies = SELECTABLE_PATRON_CURRENCIES.some(
    (entry) => entry.code === currency.code,
  )
    ? SELECTABLE_PATRON_CURRENCIES
    : [currency, ...SELECTABLE_PATRON_CURRENCIES];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("checkout_id")) {
      setPageState("success");
      try {
        const savedTier = window.sessionStorage.getItem("koala-patron-tier");
        if (savedTier) setLastTierId(savedTier);
      } catch {
        // storage may be unavailable
      }
    } else if (params.get("cancelled") === "1") {
      setPageState("cancelled");
    }
  }, []);

  const userId = user?.id;
  const isGuest = Boolean(user?.isGuest);

  // After Bachs redirects back, poll our own auth endpoint until the webhook
  // has granted the patron badge (usually within a few seconds).
  useEffect(() => {
    if (pageState !== "success" || !authLoaded) return;
    if (!userId || isGuest) {
      setBadgeStatus("pending");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const check = async () => {
      if (stopped) return;
      attempts += 1;
      try {
        const res = await fetch("/api/auth/me?lite=1&players=0", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as {
          user?: { achievements?: { badgeId?: string }[] } | null;
        } | null;
        const achievements = Array.isArray(data?.user?.achievements)
          ? data!.user!.achievements!
          : [];
        if (achievements.some((entry) => isPatronBadgeId(entry.badgeId))) {
          if (!stopped) {
            setBadgeStatus("live");
            void refreshAuth({ includePlayers: false });
          }
          return;
        }
      } catch {
        // Retry below.
      }
      if (attempts >= 10) {
        if (!stopped) setBadgeStatus("pending");
        return;
      }
      timer = setTimeout(check, 2000);
    };

    void check();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [pageState, authLoaded, userId, isGuest, refreshAuth]);

  const beginCheckout = async (action: PendingAction) => {
    setError(null);
    const key = action.kind === "tier" ? `tier:${action.tierId}` : "custom";
    setBusyKey(key);
    try {
      const res = await fetch("/api/donate/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(action.kind === "tier"
            ? { tierId: action.tierId }
            : action.currency === "NGN"
              ? { amountNgn: action.amountNgn }
              : { amountLocal: action.amountLocal }),
          currency: action.currency,
          payWith: action.payWith,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        tierId?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "We couldn't start checkout. Please try again.");
      }
      try {
        if (data.tierId) window.sessionStorage.setItem("koala-patron-tier", data.tierId);
      } catch {
        // storage may be unavailable
      }
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusyKey(null);
    }
  };

  const requestAccountThen = (action: PendingAction) => {
    pendingRef.current = action;
    setAuthTab("signup");
    setAuthOpen(true);
  };

  const payWith = payWithCrypto ? "crypto" : "fiat";

  const handleTierClick = (tier: PatronTier) => {
    if (!authLoaded || busyKey) return;
    const action: PendingAction = { kind: "tier", tierId: tier.id, currency: currency.code, payWith };
    if (!user || user.isGuest) {
      requestAccountThen(action);
      return;
    }
    void beginCheckout(action);
  };

  const handleCustomSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busyKey || !authLoaded) return;
    setError(null);
    if (!customAmount || !Number.isFinite(customAmountLocal) || customAmountLocal <= 0) {
      setError(`Enter an amount in ${currency.name}.`);
      return;
    }
    if (!Number.isFinite(customAmountNgn) || customAmountNgn < PATRON_DRIVE_MIN_NGN) {
      setError(`The smallest gift that earns a patron badge is ${minLocalLabel}.`);
      return;
    }
    if (customAmountNgn > PATRON_DRIVE_MAX_NGN) {
      setError("That is a wonderfully large gift \u2014 email hello@koalas.lol and we'll sort it out.");
      return;
    }
    const action: PendingAction = isNgn
      ? { kind: "custom", currency: "NGN", payWith, amountNgn: Math.round(customAmountLocal) }
      : { kind: "custom", currency: currency.code, payWith, amountLocal: customAmountLocal };
    if (!user || user.isGuest) {
      requestAccountThen(action);
      return;
    }
    void beginCheckout(action);
  };

  const dismissCancelled = () => {
    setPageState("idle");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/donate");
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      <MarketingHeader active="donate" />

      <main>
        {pageState === "success" ? (
          <section className="mx-auto w-full max-w-[1160px] px-4 pt-6 sm:px-6 md:px-8">
            <div className="rounded-[28px] border border-[#F3D98A] bg-[#FFF8E3] p-5 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                {successTier ? (
                  <img
                    src={successTier.badgeArt}
                    alt=""
                    width={72}
                    height={72}
                    className="h-16 w-16 shrink-0 rounded-full sm:h-[72px] sm:w-[72px]"
                  />
                ) : null}
                <div className="min-w-0">
                  <h2
                    className="text-[clamp(1.55rem,3.4vw,2.1rem)] leading-[1.08] tracking-[-0.03em] text-[#111111]"
                    style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
                  >
                    Thank you for backing Koala.
                  </h2>
                  <p className="mt-3 max-w-[62ch] text-[14.5px] leading-[1.65] text-[#444444]">
                    {badgeStatus === "live" ? (
                      <>
                        Your Founding Patron badge is live on your account. It appears on your
                        profile, HUD, and everywhere Koala shows your name.
                      </>
                    ) : badgeStatus === "pending" ? (
                      <>
                        Bachs confirms payments to us by webhook, so your badge can take a few
                        minutes to appear. Refresh your profile to check.
                      </>
                    ) : (
                      <>
                        We&apos;re confirming the payment with Bachs and applying your Founding
                        Patron badge now &mdash; this usually takes a few seconds.
                      </>
                    )}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    {user && !user.isGuest ? (
                      <Link
                        href="/profile"
                        className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
                      >
                        <span>{badgeStatus === "live" ? "See it on your profile" : "Open your profile"}</span>
                        <ArrowTileIcon size={14} direction="right" />
                      </Link>
                    ) : null}
                    <Link
                      href="/play"
                      className="inline-flex items-center gap-2 rounded-full border border-[#E4DED1] bg-white px-5 py-2.5 text-[13px] font-bold text-[#111111] transition hover:border-[#111111] active:scale-[0.98]"
                    >
                      Play a game
                    </Link>
                    {badgeStatus === "checking" ? (
                      <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#8a5a00]">
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#F3D98A] border-t-[#8a5a00]" />
                        Checking your badge&hellip;
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-4 text-[12px] leading-relaxed text-[#7c7365]">
                    If the badge hasn&apos;t appeared after a few minutes, email{" "}
                    <a
                      href="mailto:hello@koalas.lol"
                      className="font-semibold text-[#111111] underline underline-offset-2"
                    >
                      hello@koalas.lol
                    </a>{" "}
                    with the email you paid with and we&apos;ll fix it by hand.
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {pageState === "cancelled" ? (
          <div className="mx-auto w-full max-w-[1160px] px-4 pt-6 sm:px-6 md:px-8">
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#EDE8DE] bg-[#FBFAF6] px-4 py-3 text-[13px] text-[#555555] sm:px-5"
            >
              <span>Checkout cancelled &mdash; you weren&apos;t charged. Ready when you are.</span>
              <button
                type="button"
                onClick={dismissCancelled}
                className="cursor-pointer text-[12px] font-bold text-[#111111] underline underline-offset-2"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        {/* Hero */}
        <section className="border-b border-[#F1EDE4] bg-[#FBF9F4]">
          <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-9 px-4 pt-10 pb-12 sm:px-6 md:grid-cols-12 md:gap-10 md:px-8 md:pt-14 md:pb-16">
            <div className="md:col-span-7">
              <h1
                className="text-balance text-[clamp(2.6rem,6.8vw,4.4rem)] leading-[0.97] tracking-[-0.035em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                Keep Koala free.
              </h1>

              <p className="mt-5 max-w-[44ch] text-pretty text-[17px] leading-[1.6] text-[#333333] sm:text-[18px]">
                Koala is a free Scrabble club for about 200 players, built by five people. A
                one-time gift keeps it ad-free and open to everyone, and puts a Founding Patron
                badge wherever your name appears.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
                <a
                  href="#tiers"
                  className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
                >
                  <span>Choose a tier</span>
                  <ArrowTileIcon size={15} direction="down" />
                </a>
                <span className="text-[12.5px] font-semibold text-[#6f675a]">
                  From {formatNaira(PATRON_DRIVE_MIN_NGN)} &middot; one-time &middot; no gameplay
                  advantage
                </span>
              </div>
            </div>

            <div className="md:col-span-5">
              <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[30px] border border-[#EDE8DE] bg-white p-3 shadow-[0_18px_50px_rgba(35,31,26,0.08)]">
                <img
                  src="/illustrations/koala-mascot.jpg"
                  alt="Koala mascot holding a tile rack spelling KOALA"
                  width={512}
                  height={512}
                  className="block w-full rounded-[22px]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Tiers */}
        <section
          id="tiers"
          className="mx-auto w-full max-w-[1160px] scroll-mt-24 px-4 py-12 sm:px-6 md:px-8 md:py-16"
        >
          <div className="max-w-[640px]">
            <h2
              className="text-balance text-[clamp(1.8rem,4vw,2.55rem)] leading-[1.05] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Pick a tier.
            </h2>
            <p className="mt-4 text-pretty text-[15px] leading-[1.65] text-[#555555] sm:text-[16px]">
              Every tier is unlimited and every gift is one-time. Your badge is added as soon as
              Bachs confirms the payment. Prices are set in naira; you can pay in your currency.
            </p>
          </div>

          <div
            className="mt-6 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Display currency"
          >
            <span className="mr-1 text-[12px] font-bold text-[#111111]">Currency</span>
            {pickerCurrencies.map((entry) => {
              const selected = entry.code === currency.code;
              return (
                <button
                  key={entry.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleCurrencyChange(entry.code)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[12px] font-bold tabular-nums transition active:scale-[0.98] ${
                    selected
                      ? "border-[#111111] bg-[#111111] text-white"
                      : "border-[#E4DED1] bg-white text-[#444444] hover:border-[#111111]"
                  }`}
                >
                  {entry.flagCountry ? (
                    <RoundFlag code={entry.flagCountry} label={entry.name} size={18} />
                  ) : (
                    <span
                      aria-hidden="true"
                      title={entry.name}
                      className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#FFF8E3] text-[6.5px] font-extrabold tracking-[0.02em] text-[#8a5a00] ring-1 ring-[#E8D9A8]"
                    >
                      CFA
                    </span>
                  )}
                  <span>{entry.code}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={payWithCrypto}
              onClick={() => setPayWithCrypto((value) => !value)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-bold transition active:scale-[0.98] ${
                payWithCrypto
                  ? "border-[#111111] bg-[#111111] text-white"
                  : "border-[#E4DED1] bg-white text-[#444444] hover:border-[#111111]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${payWithCrypto ? "bg-[#00C875]" : "bg-[#D8D0C1]"}`}
              />
              Crypto
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-[#7c7365]">
            {payWithCrypto
              ? "Checkout opens with crypto: USDT, USDC, ETH, SOL, BNB or CELO. The currency above only changes the price you see."
              : isNgn
                ? "Checkout opens in the currency you pick. Bachs converts it for us."
                : `Showing ${currency.name} prices. ${currency.methods}.`}
          </p>

          <p className="mt-5 text-[12.5px] text-[#7c7365]">
            {authLoaded && user && !user.isGuest ? (
              <>
                Signed in as{" "}
                <span className="font-bold text-[#111111]">@{user.handle}</span> &mdash; your badge
                goes on your profile.
              </>
            ) : authLoaded && user?.isGuest ? (
              <>Browsing as a guest. Create a free account to hold a Founding Patron badge.</>
            ) : authLoaded ? (
              <>You&apos;ll sign in or create a free account before checkout.</>
            ) : null}
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-[16px] border border-[#F3C4C4] bg-[#FFF5F5] px-4 py-3 text-[13.5px] font-semibold text-[#9B2C2C]"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-6 border-y border-[#EDE8DE]">
            {PATRON_TIERS.map((tier) => {
              const isBusy = busyKey === `tier:${tier.id}`;
              const tierLocal = tierLocalAmount(tier, currency.code);
              return (
                <div
                  key={tier.id}
                  className="flex items-center gap-3 border-b border-[#EDE8DE] py-3.5 last:border-b-0 sm:gap-4"
                >
                  <img
                    src={tier.badgeArt}
                    alt={`${tier.name} badge`}
                    width={48}
                    height={48}
                    loading="lazy"
                    className="h-11 w-11 shrink-0 rounded-full sm:h-12 sm:w-12"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h3
                        className="text-[16.5px] leading-tight tracking-[-0.015em] text-[#111111]"
                        style={{ fontVariationSettings: '"wght" 760, "ROND" 92' }}
                      >
                        {tier.name}
                      </h3>
                      <span className="text-[13.5px] font-bold tabular-nums text-[#8a5a00]">
                        {formatMoney(tierLocal, currency.code)}
                        {isNgn ? "+" : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-[1.5] text-[#555555]">
                      {tier.blurb}
                      {!isNgn ? (
                        <span className="whitespace-nowrap text-[#7c7365]">
                          {" "}
                          &middot; {tier.thresholdLabel} in naira
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTierClick(tier)}
                    disabled={Boolean(busyKey) || !authLoaded}
                    className="shrink-0 cursor-pointer rounded-full bg-[#111111] px-4 py-2 text-[12.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isBusy ? "Opening&hellip;" : "Give"}
                  </button>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[#E4DED1] bg-white px-4 py-2.5 transition focus-within:border-[#111111]">
              <label htmlFor="custom-amount" className="sr-only">
                Amount
              </label>
              <span className="shrink-0 text-[15px] font-bold text-[#8a5a00]">
                {currency.symbol}
              </span>
              <input
                id="custom-amount"
                type="text"
                inputMode={currency.decimals > 0 ? "decimal" : "numeric"}
                autoComplete="off"
                placeholder="Another amount"
                aria-describedby="custom-amount-hint"
                value={customAmount}
                onChange={(e) =>
                  setCustomAmount(sanitizeAmountInput(e.target.value, currency.decimals))
                }
                className={inputClass}
              />
              <span className="shrink-0 text-[11px] font-bold text-[#a39a8b]">{currency.code}</span>
            </div>
            <button
              type="submit"
              disabled={Boolean(busyKey) || !authLoaded}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FFD200] px-5 py-3 text-[13.5px] font-bold text-[#111111] transition hover:bg-[#FFDE4D] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busyKey === "custom" ? (
                <span>Opening checkout&hellip;</span>
              ) : (
                <>
                  <span>Give this amount</span>
                  <ArrowTileIcon size={14} direction="right" />
                </>
              )}
            </button>
          </form>
          <p id="custom-amount-hint" className="mt-2 text-[12px] font-semibold text-[#7c7365]">
            {customTier
              ? `That reaches the ${customTier.name} badge (${customTier.thresholdLabel}).`
              : customAmount && customAmountNgn < PATRON_DRIVE_MIN_NGN
                ? `Minimum is ${minLocalLabel}.`
                : `Any amount from ${minLocalLabel}. You get the highest tier your gift reaches.`}
          </p>

          <p className="mt-4 text-[12px] leading-relaxed text-[#7c7365]">
            Checkout is by Bachs, our payment partner; we never see your card details. Another
            way to give? Email{" "}
            <a
              href="mailto:hello@koalas.lol"
              className="font-semibold text-[#111111] underline underline-offset-2"
            >
              hello@koalas.lol
            </a>
            .
          </p>
        </section>

        {/* Ways to pay */}
        <section className="mx-auto w-full max-w-[1160px] px-4 pb-4 sm:px-6 md:px-8">
          <div className="rounded-[30px] border border-[#EDE8DE] bg-white p-5 sm:p-8 md:p-9">
            <h2
              className="text-balance text-[clamp(1.7rem,3.6vw,2.35rem)] leading-[1.07] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Pay the way you already pay.
            </h2>
            <p className="mt-4 max-w-[58ch] text-[15px] leading-[1.65] text-[#555555]">
              Koala isn&apos;t a naira-only thing. Mobile money in nine African currencies,
              cards, OPay, bank transfer and crypto all work through Bachs, which converts
              them for us.
            </p>

            <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-3">
              {PAYMENT_METHODS.map((method) => (
                <div key={method.title}>
                  <dt className="flex items-center gap-2 text-[14px] font-extrabold text-[#111111]">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: method.accent }}
                    />
                    {method.title}
                  </dt>
                  <dd className="mt-1.5 text-[13px] leading-[1.55] text-[#555555]">
                    {method.body}
                  </dd>
                  <dd className="mt-2 text-[11px] font-bold tracking-[0.04em] text-[#8a5a00]">
                    {method.chips.join(" \u00b7 ")}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 text-[12px] leading-relaxed text-[#7c7365]">
              One-time only, never a subscription. What checkout offers depends on Bachs and
              your region.
            </p>
          </div>
        </section>

        {/* Where the money goes */}
        <section className="mx-auto w-full max-w-[1160px] px-4 py-12 sm:px-6 md:px-8 md:py-16">
          <div className="grid gap-8 md:grid-cols-[0.9fr_1.1fr] md:gap-12">
            <div>
              <h2
                className="text-balance text-[clamp(1.8rem,4vw,2.55rem)] leading-[1.05] tracking-[-0.03em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
              >
                What the money pays for.
              </h2>
              <p className="mt-4 text-pretty text-[15px] leading-[1.65] text-[#555555] sm:text-[16px]">
                We&apos;re still putting together a clean public accounting of monthly costs, so
                we won&apos;t invent a number. What we can say: it&apos;s real money every month,
                it currently comes out of our pockets, and every gift goes into keeping Koala
                online and free.
              </p>
            </div>

            <ul className="divide-y divide-[#EDE8DE] border-y border-[#EDE8DE]">
              {GIFT_USES.map((item) => (
                <li key={item.title} className="flex gap-4 py-4">
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.accent }}
                  />
                  <div>
                    <h3 className="text-[15px] font-bold text-[#111111]">{item.title}</h3>
                    <p className="mt-1 text-[14px] leading-[1.6] text-[#555555]">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The promise */}
        <section className="mx-auto w-full max-w-[1160px] px-4 pb-4 sm:px-6 md:px-8">
          <div className="tournament-hero relative overflow-hidden rounded-[30px] px-6 py-9 sm:px-9 sm:py-11 md:px-12 md:py-14">
            <div className="tournament-hero-grid pointer-events-none absolute inset-0" />
            <div className="relative max-w-[56ch]">
              <h2
                className="text-balance text-[clamp(1.9rem,4.2vw,2.8rem)] leading-[1.03] tracking-[-0.03em] text-white"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 98' }}
              >
                No gameplay advantage. Ever.
              </h2>
              <p className="mt-4 text-pretty text-[15px] leading-[1.7] text-[#d6e4dd] sm:text-[16px]">
                Patron badges are a thank-you, not a power-up. Every player gets the same board,
                the same bots, the same rated ladder and the same features. Same clocks, no ads,
                no paywalled features &mdash; and every tier stays unlimited.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto w-full max-w-[900px] px-4 py-12 sm:px-6 md:px-8 md:py-16">
          <h2
            className="text-center text-balance text-[clamp(1.8rem,4vw,2.55rem)] leading-[1.05] tracking-[-0.03em] text-[#111111]"
            style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
          >
            Questions, answered plainly.
          </h2>
          <div className="mt-8 divide-y divide-[#EDE8DE] rounded-[26px] border border-[#EDE8DE] bg-white px-5 sm:px-7">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-bold text-[#111111] [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F7F5F0] text-[16px] leading-none text-[#8a5a00] transition group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2.5 pr-6 text-[14px] leading-[1.65] text-[#555555]">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto w-full max-w-[1160px] px-4 pb-14 sm:px-6 md:px-8">
          <div className="flex flex-col items-center gap-3 rounded-[30px] border border-[#F3D98A] bg-[#FFF8E3] px-6 py-9 text-center sm:py-10">
            <h2
              className="text-balance text-[clamp(1.7rem,3.6vw,2.35rem)] leading-[1.07] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Ready when you are.
            </h2>
            <p className="max-w-[52ch] text-[14.5px] leading-[1.65] text-[#555555]">
              One-time gifts from {formatNaira(PATRON_DRIVE_MIN_NGN)} or your local equivalent.
              If you can&apos;t give right now, playing a game and telling a friend helps just as
              much.
            </p>
            <a
              href="#tiers"
              className="mt-1 inline-flex items-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
            >
              <span>Choose a tier</span>
              <ArrowTileIcon size={15} direction="up" />
            </a>
            <p className="text-[12px] text-[#7c7365]">
              Questions?{" "}
              <a
                href="mailto:hello@koalas.lol"
                className="font-semibold text-[#111111] underline underline-offset-2"
              >
                hello@koalas.lol
              </a>
            </p>
          </div>
        </section>
      </main>

      <KoalaFooter />

      <AuthModal
        open={authOpen}
        initialTab={authTab}
        onClose={() => {
          setAuthOpen(false);
          pendingRef.current = null;
        }}
        onSuccess={(nextUser) => {
          setAuthUser(nextUser);
          setAuthOpen(false);
          const pending = pendingRef.current;
          pendingRef.current = null;
          if (pending) void beginCheckout(pending);
        }}
      />
    </div>
  );
}
