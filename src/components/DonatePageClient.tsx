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
  | { kind: "tier"; tierId: string; currency: string }
  | { kind: "custom"; currency: string; amountNgn?: number; amountLocal?: number };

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

const PROMISES = [
  "Same board, same bots, same clocks",
  "Same rated ladder and tournaments",
  "No ads, no paywalled features",
  "Every tier is unlimited \u2014 no caps, no countdowns",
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
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signup");
  const pendingRef = useRef<PendingAction | null>(null);

  const currency = patronCurrency(currencyCode) ?? SELECTABLE_PATRON_CURRENCIES[0];
  const isNgn = currency.code === "NGN";
  const minLocal = localAmountForNgn(PATRON_DRIVE_MIN_NGN, currency.code);
  const minLocalLabel = formatMoney(minLocal, currency.code);

  const previewTier = patronTierById("quokka") ?? PATRON_TIERS[2];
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
        body: JSON.stringify(
          action.kind === "tier"
            ? { tierId: action.tierId, currency: action.currency }
            : action.currency === "NGN"
              ? { amountNgn: action.amountNgn, currency: "NGN" }
              : { amountLocal: action.amountLocal, currency: action.currency },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "We couldn't start checkout. Please try again.");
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

  const handleTierClick = (tier: PatronTier) => {
    if (!authLoaded || busyKey) return;
    const action: PendingAction = { kind: "tier", tierId: tier.id, currency: currency.code };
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
      ? { kind: "custom", currency: "NGN", amountNgn: Math.round(customAmountLocal) }
      : { kind: "custom", currency: currency.code, amountLocal: customAmountLocal };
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
                <img
                  src={previewTier.badgeArt}
                  alt=""
                  width={72}
                  height={72}
                  className="h-16 w-16 shrink-0 rounded-full sm:h-[72px] sm:w-[72px]"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
                    Payment received
                  </div>
                  <h2
                    className="mt-1.5 text-[clamp(1.55rem,3.4vw,2.1rem)] leading-[1.08] tracking-[-0.03em] text-[#111111]"
                    style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
                  >
                    Thank you &mdash; you&apos;re a Founding Patron.
                  </h2>
                  <p className="mt-3 max-w-[62ch] text-[14.5px] leading-[1.65] text-[#444444]">
                    {badgeStatus === "live" ? (
                      <>
                        Your gift went through and your Founding Patron badge is live on your
                        account. It will show up on your profile, HUD, and everywhere Koala shows
                        your name.
                      </>
                    ) : badgeStatus === "pending" ? (
                      <>
                        Your gift went through. Bachs confirms payments to us by webhook, so your
                        badge should appear within a few minutes. Refresh your profile to check.
                      </>
                    ) : (
                      <>
                        Your gift went through. We&apos;re confirming it with Bachs and applying your
                        Founding Patron badge now &mdash; this usually takes a few seconds.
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
        <section className="relative overflow-hidden border-b border-[#F1EDE4] bg-[#FBF9F4]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_85%_10%,rgba(255,210,0,0.22),transparent_60%),radial-gradient(50%_50%_at_5%_90%,rgba(0,200,117,0.08),transparent_60%)]" />
          <div className="relative mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-9 px-4 pt-8 pb-12 sm:px-6 md:grid-cols-12 md:gap-10 md:px-8 md:pt-12 md:pb-16">
            <div className="md:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#FFF8E3] px-3.5 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#8a5a00] ring-1 ring-[#F3E3B4]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FFD200]" />
                2026 Founding Patron Drive
              </span>

              <h1
                className="mt-5 text-balance text-[clamp(2.5rem,6.4vw,4.15rem)] leading-[0.97] tracking-[-0.035em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                Keep Koala free.
              </h1>

              <p className="mt-5 max-w-[46ch] text-pretty text-[16px] leading-[1.62] text-[#333333] sm:text-[18px]">
                Koala is free, ad-free, and built by five people. If you want it to stay that way,
                you can back it here &mdash; one-time, priced in naira, payable in your local
                currency, with a badge to say thanks.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#tiers"
                  className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
                >
                  <span>See the tiers</span>
                  <ArrowTileIcon size={15} direction="down" />
                </a>
                <span className="inline-flex items-center rounded-full bg-white px-4 py-2.5 text-[12px] font-semibold text-[#555555] ring-1 ring-[#EDE8DE]">
                  No subscription &middot; No gameplay advantage &middot; Every tier unlimited
                </span>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-[#6f675a]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00C875]" />
                  Secure checkout by Bachs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0084FF]" />
                  Mobile money across Africa, cards &amp; crypto
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FFD200]" />
                  Badge on your profile, HUD &amp; leaderboard
                </span>
              </div>
            </div>

            <div className="md:col-span-5">
              <div className="relative mx-auto w-full max-w-[340px]">
                <div className="overflow-hidden rounded-[30px] border border-[#EDE8DE] bg-white p-3 shadow-[0_18px_50px_rgba(35,31,26,0.08)]">
                  <img
                    src="/illustrations/koala-mascot.jpg"
                    alt="Koala mascot holding a tile rack spelling KOALA"
                    width={512}
                    height={512}
                    className="block w-full rounded-[22px]"
                  />
                </div>
                <div className="relative -mt-5 flex items-end justify-center gap-1.5 px-4">
                  {[PATRON_TIERS[0], previewTier, PATRON_TIERS[5]].map((tier, index) => (
                    <img
                      key={tier.id}
                      src={tier.badgeArt}
                      alt={`${tier.name} badge`}
                      width={index === 1 ? 72 : 58}
                      height={index === 1 ? 72 : 58}
                      className={`rounded-full bg-white ring-4 ring-white drop-shadow-[0_6px_14px_rgba(35,31,26,0.18)] ${
                        index === 1 ? "h-[72px] w-[72px]" : "h-[58px] w-[58px]"
                      }`}
                    />
                  ))}
                </div>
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
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
              Founding Patron tiers
            </span>
            <h2
              className="mt-2.5 text-balance text-[clamp(1.8rem,4vw,2.55rem)] leading-[1.05] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Pick a tier. Every one is unlimited.
            </h2>
            <p className="mt-4 text-pretty text-[15px] leading-[1.65] text-[#555555] sm:text-[16px]">
              Six tiers, single-word names, no caps and no countdowns. Each gift is one-time; your
              badge is added as soon as Bachs confirms the payment. Prices are anchored in naira
              and you can pay in your own currency at checkout.
            </p>
          </div>

          <div className="mt-6 rounded-[22px] border border-[#EDE8DE] bg-[#FBFAF6] p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div className="text-[13px] font-bold text-[#111111]">Show prices in</div>
              <div className="text-[11.5px] font-semibold text-[#7c7365]">
                Naira sets the tiers. Pay in your local currency at checkout.
              </div>
            </div>
            <div
              className="mt-3 flex flex-wrap gap-2"
              role="group"
              aria-label="Display currency"
            >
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
                    <span>{entry.chip}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#7c7365]">
              {isNgn
                ? "Paying from elsewhere in Africa or abroad? Pick your currency above and Bachs checkout will open in it automatically."
                : `Showing ${currency.name} prices. ${currency.methods}. Bachs opens checkout in ${currency.code}.`}
            </p>
          </div>

          <div className="mt-5">
            {authLoaded && user && !user.isGuest ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E8E1D3] bg-[#FBFAF6] px-3.5 py-1.5 text-[12px] text-[#555555]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00C875]" />
                Signed in as{" "}
                <span className="font-bold text-[#111111]">@{user.handle}</span> &mdash; your badge
                goes on your profile.
              </div>
            ) : authLoaded && user?.isGuest ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E8E1D3] bg-[#FBFAF6] px-3.5 py-1.5 text-[12px] text-[#555555]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FFD200]" />
                You&apos;re browsing as a guest. Create a free account to hold a Founding Patron
                badge.
              </div>
            ) : authLoaded ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E8E1D3] bg-[#FBFAF6] px-3.5 py-1.5 text-[12px] text-[#555555]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FFD200]" />
                You&apos;ll sign in or create a free account before checkout, so your badge goes to
                the right profile.
              </div>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-[16px] border border-[#F3C4C4] bg-[#FFF5F5] px-4 py-3 text-[13.5px] font-semibold text-[#9B2C2C]"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PATRON_TIERS.map((tier) => {
              const isBusy = busyKey === `tier:${tier.id}`;
              const tierLocal = tierLocalAmount(tier, currency.code);
              return (
                <article
                  key={tier.id}
                  className="flex flex-col rounded-[26px] border border-[#EDE8DE] bg-white p-5 shadow-[0_10px_30px_rgba(35,31,26,0.04)] transition hover:-translate-y-0.5 hover:border-[#F0DCA4] hover:shadow-[0_18px_40px_rgba(35,31,26,0.08)]"
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={tier.badgeArt}
                      alt={`${tier.name} badge`}
                      width={64}
                      height={64}
                      loading="lazy"
                      className="h-16 w-16 shrink-0 rounded-full"
                    />
                    <div className="min-w-0">
                      <h3
                        className="text-[19px] leading-tight tracking-[-0.015em] text-[#111111]"
                        style={{ fontVariationSettings: '"wght" 760, "ROND" 92' }}
                      >
                        {tier.name}
                      </h3>
                      {isNgn ? (
                        <div className="mt-1 text-[14px] font-bold tabular-nums text-[#8a5a00]">
                          {tier.thresholdLabel}
                        </div>
                      ) : (
                        <>
                          <div className="mt-1 text-[15px] font-extrabold tabular-nums text-[#8a5a00]">
                            {formatMoney(tierLocal, currency.code)}
                          </div>
                          <div className="mt-0.5 text-[11.5px] font-semibold tabular-nums text-[#7c7365]">
                            {tier.thresholdLabel} in naira
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="mt-4 flex-1 text-[14px] leading-[1.6] text-[#555555]">
                    {tier.blurb}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleTierClick(tier)}
                    disabled={Boolean(busyKey) || !authLoaded}
                    className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#111111] px-4 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isBusy ? (
                      <span>Opening checkout&hellip;</span>
                    ) : (
                      <>
                        <span>Give {formatMoney(tierLocal, currency.code)}</span>
                        <ArrowTileIcon size={14} direction="right" />
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="mt-5 grid grid-cols-1 gap-4 rounded-[26px] border border-[#EDE8DE] bg-[#FBFAF6] p-5 sm:grid-cols-[1fr_auto] sm:items-end sm:p-6"
          >
            <div>
              <label
                htmlFor="custom-amount"
                className="text-[14px] font-bold text-[#111111]"
              >
                Or give another amount
              </label>
              <p className="mt-1 text-[13px] leading-relaxed text-[#666666]">
                Any amount from {minLocalLabel}
                {isNgn ? "" : ` (${formatNaira(PATRON_DRIVE_MIN_NGN)})`}. You&apos;ll get the highest
                tier your gift reaches.
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-full border border-[#E4DED1] bg-white px-4 py-2.5 transition focus-within:border-[#111111]">
                <span className="shrink-0 text-[15px] font-bold text-[#8a5a00]">
                  {currency.symbol}
                </span>
                <input
                  id="custom-amount"
                  type="text"
                  inputMode={currency.decimals > 0 ? "decimal" : "numeric"}
                  autoComplete="off"
                  placeholder={isNgn ? "Enter amount" : `Enter amount in ${currency.code}`}
                  aria-describedby="custom-amount-hint"
                  value={customAmount}
                  onChange={(e) =>
                    setCustomAmount(sanitizeAmountInput(e.target.value, currency.decimals))
                  }
                  className={inputClass}
                />
                <span className="shrink-0 text-[11px] font-bold text-[#a39a8b]">
                  {currency.code}
                </span>
              </div>
              <p id="custom-amount-hint" className="mt-2 text-[12px] font-semibold text-[#7c7365]">
                {customTier
                  ? `That reaches the ${customTier.name} badge (${customTier.thresholdLabel}).`
                  : customAmount && customAmountNgn < PATRON_DRIVE_MIN_NGN
                    ? `Minimum is ${minLocalLabel}.`
                    : `Every gift is one-time and goes straight to keeping Koala online.`}
              </p>
            </div>
            <button
              type="submit"
              disabled={Boolean(busyKey) || !authLoaded}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FFD200] px-5 py-3 text-[13.5px] font-bold text-[#111111] transition hover:bg-[#FFDE4D] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {busyKey === "custom" ? (
                <span>Opening checkout&hellip;</span>
              ) : (
                <>
                  <span>Continue to checkout</span>
                  <ArrowTileIcon size={14} direction="right" />
                </>
              )}
            </button>
          </form>

          <p className="mt-4 text-[12px] leading-relaxed text-[#7c7365]">
            Prices are anchored in naira (&#8358;) through Bachs, our payment partner. At checkout
            you can pay in your local currency &mdash; mobile money across Africa, card, or crypto
            &mdash; and Bachs handles the conversion. We never see your card details. Need another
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
            <div className="max-w-[640px]">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
                Ways to pay
              </span>
              <h2
                className="mt-2.5 text-balance text-[clamp(1.7rem,3.6vw,2.35rem)] leading-[1.07] tracking-[-0.03em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
              >
                Pay the way you already pay.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.65] text-[#555555]">
                Koala isn&apos;t a naira-only thing. Through Bachs, patrons across Africa and
                abroad can give in their own currency &mdash; the badge and the thanks are exactly
                the same.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {PAYMENT_METHODS.map((method) => (
                <div
                  key={method.title}
                  className="flex flex-col rounded-[24px] border border-[#EDE8DE] bg-[#FBFAF6] p-5"
                >
                  <span
                    className="block h-1.5 w-10 rounded-full"
                    style={{ backgroundColor: method.accent }}
                  />
                  <h3
                    className="mt-4 text-[17px] leading-tight tracking-[-0.015em] text-[#111111]"
                    style={{ fontVariationSettings: '"wght" 740, "ROND" 92' }}
                  >
                    {method.title}
                  </h3>
                  <p className="mt-2 flex-1 text-[14px] leading-[1.6] text-[#555555]">
                    {method.body}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {method.chips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold tracking-[0.04em] text-[#6f675a] ring-1 ring-[#EDE8DE]"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-4 text-[12px] leading-relaxed text-[#7c7365]">
              One-time only &mdash; never a subscription. Exact currencies and methods shown at
              checkout depend on Bachs and your region.
            </p>
          </div>
        </section>

        {/* What you get */}
        <section className="mx-auto w-full max-w-[1160px] px-4 pb-4 sm:px-6 md:px-8">
          <div className="grid items-center gap-8 rounded-[30px] border border-[#EDE8DE] bg-[#FBFAF6] p-6 sm:p-9 md:grid-cols-2 md:p-10">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
                What you get
              </span>
              <h2
                className="mt-2.5 text-balance text-[clamp(1.7rem,3.6vw,2.35rem)] leading-[1.07] tracking-[-0.03em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
              >
                A badge that shows up everywhere your name does.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.65] text-[#555555]">
                Every patron gets a Founding Patron badge for their tier. It appears on your
                profile, HUD, player lists, chats, standings, tables, leaderboard, and the players
                drawer &mdash; and it stays there.
              </p>
              <p className="mt-3 text-[14px] leading-[1.65] text-[#666666]">
                That&apos;s the whole perk. No extra features, no better bots, no rated advantage.
              </p>
            </div>

            <div className="rounded-[22px] border border-[#F3D98A] bg-[#FFF8E3] p-4 sm:p-5">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
                Badge preview
              </div>
              <div className="mt-3 flex items-center gap-3.5 rounded-[14px] border border-[#F0DCA4] bg-white px-3.5 py-3.5">
                <img
                  src={previewTier.badgeArt}
                  alt=""
                  width={56}
                  height={56}
                  loading="lazy"
                  className="h-14 w-14 shrink-0 rounded-full"
                />
                <div className="min-w-0">
                  <div className="text-[16px] leading-tight font-extrabold text-[#111111]">
                    {previewTier.name}
                  </div>
                  <div className="mt-0.5 text-[12.5px] leading-snug text-[#555555]">
                    {previewTier.description}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-[#7c7365]">
                Example shown. Your badge matches the highest tier your gift reaches.
              </p>
            </div>
          </div>
        </section>

        {/* Where the money goes */}
        <section className="mx-auto w-full max-w-[1160px] px-4 py-12 sm:px-6 md:px-8 md:py-16">
          <div className="max-w-[640px]">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
              Where your gift goes
            </span>
            <h2
              className="mt-2.5 text-balance text-[clamp(1.8rem,4vw,2.55rem)] leading-[1.05] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Real bills, not a pitch deck.
            </h2>
            <p className="mt-4 text-pretty text-[15px] leading-[1.65] text-[#555555] sm:text-[16px]">
              We&apos;re a small team and we&apos;d rather be honest than polished: we&apos;re still
              putting together a clean public accounting of monthly costs. Until then, every gift
              goes straight into keeping Koala online and free.
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {GIFT_USES.map((item) => (
              <div
                key={item.title}
                className="rounded-[24px] border border-[#EDE8DE] bg-white p-5"
              >
                <span
                  className="block h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: item.accent }}
                />
                <h3
                  className="mt-4 text-[17px] leading-tight tracking-[-0.015em] text-[#111111]"
                  style={{ fontVariationSettings: '"wght" 740, "ROND" 92' }}
                >
                  {item.title}
                </h3>
                <p className="mt-2 text-[14px] leading-[1.6] text-[#555555]">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* The promise */}
        <section className="mx-auto w-full max-w-[1160px] px-4 pb-4 sm:px-6 md:px-8">
          <div className="tournament-hero relative overflow-hidden rounded-[30px] px-6 py-8 sm:px-9 sm:py-10 md:px-12 md:py-12">
            <div className="tournament-hero-grid pointer-events-none absolute inset-0" />
            <div className="relative grid gap-7 md:grid-cols-[1.1fr_0.9fr] md:items-center">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFD200]">
                  The promise
                </span>
                <h2
                  className="mt-3 text-balance text-[clamp(1.9rem,4.2vw,2.8rem)] leading-[1.03] tracking-[-0.03em] text-white"
                  style={{ fontVariationSettings: '"wght" 780, "ROND" 98' }}
                >
                  No gameplay advantage. Ever.
                </h2>
                <p className="mt-4 max-w-[48ch] text-pretty text-[15px] leading-[1.7] text-[#d6e4dd] sm:text-[16px]">
                  Patron badges are a thank-you, not a power-up. Every player gets the same board,
                  the same bots, the same rated ladder, and the same features. Koala stays free and
                  ad-free for everyone &mdash; patrons just help pay for it.
                </p>
              </div>
              <ul className="grid gap-2.5">
                {PROMISES.map((promise) => (
                  <li
                    key={promise}
                    className="flex items-center gap-3 rounded-[14px] border border-white/10 bg-white/[0.06] px-4 py-3 text-[13.5px] font-semibold text-white"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFD200] text-[#12352b]">
                      <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
                        <path
                          d="M3.2 8.4l3 3 6.6-6.8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span>{promise}</span>
                  </li>
                ))}
              </ul>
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
          <div className="flex flex-col items-center gap-4 rounded-[30px] border border-[#F3D98A] bg-[#FFF8E3] px-6 py-9 text-center sm:py-10">
            <img
              src={PATRON_TIERS[0].badgeArt}
              alt=""
              width={56}
              height={56}
              loading="lazy"
              className="h-14 w-14 rounded-full"
            />
            <h2
              className="text-balance text-[clamp(1.7rem,3.6vw,2.35rem)] leading-[1.07] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              Ready when you are.
            </h2>
            <p className="max-w-[52ch] text-[14.5px] leading-[1.65] text-[#555555]">
              One-time gift, any tier from {formatNaira(PATRON_DRIVE_MIN_NGN)} or your local
              equivalent, secure checkout by Bachs &mdash; mobile money, card, or crypto. If you
              can&apos;t give right now, playing a game and telling a friend helps just as much.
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
