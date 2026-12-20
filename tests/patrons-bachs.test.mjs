import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

async function bundle(entry) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-patrons-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, entry)],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}-${Math.random()}`);
}

const patrons = await bundle("src/lib/patrons.ts");
const achievements = await bundle("src/lib/achievements.ts");
const bachs = await bundle("src/server/bachs.ts");

test("patron tiers: six naira-first tiers, single-word names, ascending and uncapped", () => {
  const tiers = patrons.PATRON_TIERS;
  assert.equal(tiers.length, 6);
  assert.deepEqual(
    tiers.map((t) => t.amountNgn),
    [2000, 10000, 25000, 50000, 150000, 500000],
  );
  for (const tier of tiers) {
    assert.match(tier.name, /^[A-Za-z]+ Tier$/, `${tier.id} name is single-word + Tier`);
    assert.equal(tier.name, `${tier.animal} Tier`);
    assert.equal(tier.thresholdLabel, `${patrons.formatNaira(tier.amountNgn)}+`);
    assert.ok(!("cap" in tier) && !("limit" in tier) && !("spots" in tier));
    assert.ok(tier.description.includes("Founding Patron Drive"));
    assert.equal(tier.badgeArt, `/badges/patron-${tier.id}.png`);
  }
});

test("patronTierForAmount maps gifts to the highest reached tier", () => {
  assert.equal(patrons.patronTierForAmount(0), undefined);
  assert.equal(patrons.patronTierForAmount(1999), undefined);
  assert.equal(patrons.patronTierForAmount(2000).id, "joey");
  assert.equal(patrons.patronTierForAmount(9999).id, "joey");
  assert.equal(patrons.patronTierForAmount(10000).id, "bilby");
  assert.equal(patrons.patronTierForAmount(24999).id, "bilby");
  assert.equal(patrons.patronTierForAmount(25000).id, "quokka");
  assert.equal(patrons.patronTierForAmount(50000).id, "wombat");
  assert.equal(patrons.patronTierForAmount(150000).id, "guardian");
  assert.equal(patrons.patronTierForAmount(500000).id, "sponsor");
  assert.equal(patrons.patronTierForAmount(9_000_000).id, "sponsor");
  assert.equal(patrons.patronTierForAmount(NaN), undefined);
});

test("formatNaira formats whole naira with separators", () => {
  assert.equal(patrons.formatNaira(2000), "\u20a62,000");
  assert.equal(patrons.formatNaira(150000), "\u20a6150,000");
  assert.equal(patrons.formatNaira(500000), "\u20a6500,000");
});

test("achievements catalog derives patron badges from the shared catalog", () => {
  for (const tier of patrons.PATRON_TIERS) {
    const def = achievements.BADGES[tier.badgeId];
    assert.ok(def, `missing badge ${tier.badgeId}`);
    assert.equal(def.name, tier.name);
    assert.equal(def.description, tier.description);
    assert.equal(def.thresholdLabel, tier.thresholdLabel);
    assert.equal(def.rarity, tier.rarity);
    assert.equal(def.family, "patrons");
    assert.equal(def.priority, tier.priority);
    assert.ok(patrons.isPatronBadgeId(tier.badgeId));
  }
  assert.ok(!patrons.isPatronBadgeId("founding_player"));
});

test("verifyBachsSignatureV2 accepts a valid t=...,v1=... header", () => {
  const secret = "whsec_test_secret";
  const body = JSON.stringify({ id: "evt_1", type: "collection.succeeded" });
  const ts = 1_800_000_000;
  const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const header = `t=${ts},v1=${sig}`;
  assert.equal(bachs.verifyBachsSignatureV2(header, body, secret, ts + 10), true);
  assert.equal(bachs.verifyBachsSignatureV2(header, body, secret, ts + 301), false);
  assert.equal(bachs.verifyBachsSignatureV2(header, body, "wrong_secret", ts), false);
  assert.equal(bachs.verifyBachsSignatureV2(header, body + " ", secret, ts), false);
  assert.equal(bachs.verifyBachsSignatureV2("", body, secret, ts), false);
  assert.equal(bachs.verifyBachsSignatureV2("t=abc,v1=zz", body, secret, ts), false);
});

test("verifyBachsSignatureV2 accepts any v1 during secret rotation", () => {
  const secret = "whsec_rotated";
  const body = '{"id":"evt_2"}';
  const ts = 1_800_000_100;
  const good = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const stale = crypto.createHmac("sha256", "old_secret").update(`${ts}.${body}`).digest("hex");
  assert.equal(
    bachs.verifyBachsSignatureV2(`t=${ts},v1=${stale},v1=${good}`, body, secret, ts + 5),
    true,
  );
});

test("verifyBachsLegacySignature and verifyBachsWebhook fallback", () => {
  const secret = "whsec_legacy";
  const body = '{"id":"evt_3"}';
  const ts = 1_800_000_200;
  const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  assert.equal(bachs.verifyBachsLegacySignature(sig, String(ts), body, secret, ts + 5), true);
  assert.equal(bachs.verifyBachsLegacySignature(sig, String(ts), body, secret, ts + 400), false);
  assert.equal(
    bachs.verifyBachsWebhook({ signature: sig, timestamp: String(ts) }, body, secret, ts + 5),
    true,
  );
  const v2 = `t=${ts},v1=${sig}`;
  assert.equal(
    bachs.verifyBachsWebhook({ signatureV2: v2, signature: sig, timestamp: String(ts) }, body, secret, ts + 5),
    true,
  );
  assert.equal(bachs.verifyBachsWebhook({}, body, secret, ts + 5), false);
});

test("multi-currency catalog covers African mobile money, international cards and crypto-friendly USD", () => {
  const codes = patrons.PATRON_CURRENCIES.map((c) => c.code);
  for (const code of [
    "NGN",
    "GHS",
    "KES",
    "TZS",
    "UGX",
    "RWF",
    "MWK",
    "ZMW",
    "XAF",
    "XOF",
    "USD",
    "GBP",
    "EUR",
    "CAD",
    "AUD",
  ]) {
    assert.ok(codes.includes(code), `missing currency ${code}`);
  }
  const selectable = patrons.SELECTABLE_PATRON_CURRENCIES.map((c) => c.code);
  for (const code of ["NGN", "GHS", "KES", "TZS", "UGX", "RWF", "MWK", "ZMW", "XAF", "XOF", "USD"]) {
    assert.ok(selectable.includes(code), `currency picker missing ${code}`);
  }
  for (const tier of patrons.PATRON_TIERS) {
    for (const currency of patrons.PATRON_CURRENCIES) {
      const local = patrons.tierLocalAmount(tier, currency.code);
      assert.ok(Number.isFinite(local) && local > 0, `${currency.code} price for ${tier.id}`);
      if (currency.code !== "NGN") {
        const ngn = local * currency.ngnPerUnit;
        assert.ok(
          ngn + 1e-6 >= tier.amountNgn,
          `${currency.code} price ${local} for ${tier.id} converts to ${ngn}, below ${tier.amountNgn}`,
        );
      }
    }
  }
  for (const currency of patrons.PATRON_CURRENCIES) {
    if (currency.flagCountry !== undefined) {
      assert.match(currency.flagCountry, /^[A-Z]{2}$/, `${currency.code} flag code`);
    }
  }
  // The CFA franc zones span many countries, so they get a CFA badge, not one flag.
  assert.equal(patrons.patronCurrency("XAF").flagCountry, undefined);
  assert.equal(patrons.patronCurrency("XOF").flagCountry, undefined);

  for (const code of ["GHS", "KES", "TZS", "UGX", "RWF", "MWK", "ZMW", "XAF", "XOF"]) {
    assert.deepEqual(patrons.paymentMethodTypesForCurrency(code), [`MOMO_${code}`]);
  }
  assert.equal(patrons.paymentMethodTypesForCurrency("USD"), null);
  assert.equal(patrons.paymentMethodTypesForCurrency("eur"), null);
  assert.deepEqual(patrons.paymentMethodTypesForCurrency("NGN"), [
    "NGN_CARD",
    "NGN_BANK_TRANSFER",
    "NGN_OPAY",
  ]);

  // Region-based default currency: Liberia pays in US dollars, never naira.
  assert.equal(patrons.suggestedCurrencyForCountry("LR"), "USD");
  assert.equal(patrons.suggestedCurrencyForCountry("ng"), "NGN");
  assert.equal(patrons.suggestedCurrencyForCountry("GH"), "GHS");
  assert.equal(patrons.suggestedCurrencyForCountry("KE"), "KES");
  assert.equal(patrons.suggestedCurrencyForCountry("TZ"), "TZS");
  assert.equal(patrons.suggestedCurrencyForCountry("UG"), "UGX");
  assert.equal(patrons.suggestedCurrencyForCountry("RW"), "RWF");
  assert.equal(patrons.suggestedCurrencyForCountry("MW"), "MWK");
  assert.equal(patrons.suggestedCurrencyForCountry("ZM"), "ZMW");
  assert.equal(patrons.suggestedCurrencyForCountry("CM"), "XAF");
  assert.equal(patrons.suggestedCurrencyForCountry("SN"), "XOF");
  assert.equal(patrons.suggestedCurrencyForCountry("US"), "USD");
  assert.equal(patrons.suggestedCurrencyForCountry("GB"), "GBP");
  assert.equal(patrons.suggestedCurrencyForCountry("DE"), "EUR");
  assert.equal(patrons.suggestedCurrencyForCountry("CA"), "CAD");
  assert.equal(patrons.suggestedCurrencyForCountry("AU"), "AUD");
  // Unmapped countries get USD, not naira; unknown/missing codes keep NGN.
  assert.equal(patrons.suggestedCurrencyForCountry("IN"), "USD");
  assert.equal(patrons.suggestedCurrencyForCountry("ZW"), "USD");
  assert.equal(patrons.suggestedCurrencyForCountry("XX"), "NGN");
  assert.equal(patrons.suggestedCurrencyForCountry("T1"), "NGN");
  assert.equal(patrons.suggestedCurrencyForCountry(""), "NGN");
  assert.equal(patrons.suggestedCurrencyForCountry(null), "NGN");
  assert.equal(patrons.localAmountForNgn(25_000, "GHS"), 220);
  assert.equal(patrons.localAmountForNgn(25_000, "KES"), 2400);
  assert.equal(patrons.localAmountForNgn(25_000, "USD"), 18);
  assert.equal(patrons.localAmountForNgn(2_000, "GHS"), 20);
  assert.equal(patrons.formatMoney(220, "GHS"), "GH\u20b5 220");
  assert.equal(patrons.formatMoney(18, "USD"), "$18.00");
  assert.equal(patrons.formatMoney(2000, "NGN"), "\u20a62,000");
  assert.equal(patrons.formatMoney(1000, "XOF"), "CFA 1,000");
  assert.equal(patrons.ngnValueForLocalAmount(21, "GHS"), 2415);
});

test("patronTierForLocalAmount maps rounded local prices to the right tier", () => {
  assert.equal(patrons.patronTierForLocalAmount(19, "GHS"), undefined);
  assert.equal(patrons.patronTierForLocalAmount(20, "GHS").id, "joey");
  assert.equal(patrons.patronTierForLocalAmount(90, "GHS").id, "bilby");
  assert.equal(patrons.patronTierForLocalAmount(220, "GHS").id, "quokka");
  assert.equal(patrons.patronTierForLocalAmount(18, "USD").id, "quokka");
  assert.equal(patrons.patronTierForLocalAmount(2400, "KES").id, "quokka");
});

test("resolvePatronPayment trusts actual naira and locked/metadata-backed local payments", () => {
  // Naira is canonical: what was paid wins over stale metadata.
  const ngn = patrons.resolvePatronPayment({
    currency: "NGN",
    paidAmount: 2000,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.deepEqual(ngn, { ngnValue: 2000, tierId: "joey", fromMetadata: false });

  // Locked GHS currency option for Quokka (220 GHS) settles as the NGN threshold.
  const ghs = patrons.resolvePatronPayment({
    currency: "GHS",
    paidAmount: 220,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.deepEqual(ghs, { ngnValue: 25000, tierId: "quokka", fromMetadata: true });

  // Adaptive Pricing conversion slightly below our conservative rate still counts.
  const converted = patrons.resolvePatronPayment({
    currency: "KES",
    paidAmount: 2300,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.equal(converted.fromMetadata, true);
  assert.equal(converted.tierId, "quokka");

  // A tiny underpayment cannot borrow the metadata tier; it maps from what was paid.
  const under = patrons.resolvePatronPayment({
    currency: "GHS",
    paidAmount: 100,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.equal(under.fromMetadata, false);
  assert.equal(under.ngnValue, 11500);
  assert.equal(under.tierId, "bilby");

  // Stablecoins convert 1:1 with USD; volatile crypto relies on signed metadata.
  const usdt = patrons.resolvePatronPayment({
    currency: "USDT_TRC20",
    paidAmount: 20,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.equal(usdt.tierId, "quokka");
  const eth = patrons.resolvePatronPayment({
    currency: "ETH_ETH",
    paidAmount: 0.01,
    metaAmountNgn: 25000,
    metaTierId: "quokka",
  });
  assert.equal(eth.fromMetadata, true);
  assert.equal(eth.tierId, "quokka");
  assert.equal(
    patrons.resolvePatronPayment({ currency: "ETH_ETH", paidAmount: 0.01 }),
    null,
  );

  assert.equal(patrons.resolvePatronPayment({ currency: "", paidAmount: 10 }), null);
  assert.equal(patrons.resolvePatronPayment({ currency: "GHS", paidAmount: 0 }), null);
  assert.equal(patrons.resolvePatronPayment({ currency: "GHS", paidAmount: NaN }), null);
});

test("buildBachsCheckoutPayload prices in the donor's currency with locked options", () => {
  const base = {
    amountNgn: 25_000,
    userId: "u1",
    handle: "koala",
    tierId: "quokka",
    reference: "patron_ref",
    successUrl: "https://koalas.lol/donate",
    cancelUrl: "https://koalas.lol/donate?cancelled=1",
  };
  const ngn = bachs.buildBachsCheckoutPayload(base);
  const pricing = ngn.pricing;
  assert.equal(pricing.currency, "NGN");
  assert.equal(pricing.amount, "25000.00");
  assert.equal(pricing.currency_options.GHS, "220.00");
  assert.equal(pricing.currency_options.KES, "2400.00");
  assert.equal(pricing.currency_options.USD, "18.00");
  assert.equal(pricing.currency_options.GBP, "14.60");
  assert.equal(pricing.currency_options.XOF, "11400.00");
  assert.ok(!("NGN" in pricing.currency_options), "primary currency is not repeated");
  assert.equal(ngn.billing_currency, undefined);
  assert.equal(ngn.metadata.amountNgn, "25000");
  assert.deepEqual(ngn.payment_method_types, ["NGN_CARD", "NGN_BANK_TRANSFER", "NGN_OPAY"]);

  // A local currency becomes the session's price currency so its mobile money
  // corridor is payable, while the naira anchor stays in the options/metadata.
  const ghs = bachs.buildBachsCheckoutPayload({ ...base, billingCurrency: "GHS" });
  assert.equal(ghs.pricing.currency, "GHS");
  assert.equal(ghs.pricing.amount, "220.00");
  assert.equal(ghs.pricing.currency_options.NGN, "25000.00");
  assert.equal(ghs.pricing.currency_options.USD, "18.00");
  assert.ok(!("GHS" in ghs.pricing.currency_options));
  assert.equal(ghs.billing_currency, undefined);
  assert.deepEqual(ghs.payment_method_types, ["MOMO_GHS"]);

  // A USD gift is priced in USD; Bachs decides which card/crypto methods show
  // (a USD_CARD-only restriction is refused by Bachs, and adding crypto makes
  // crypto the default, so we never restrict card currencies).
  const usd = bachs.buildBachsCheckoutPayload({ ...base, billingCurrency: "USD" });
  assert.equal(usd.pricing.currency, "USD");
  assert.equal(usd.pricing.amount, "18.00");
  assert.equal(usd.pricing.currency_options.NGN, "25000.00");
  assert.equal(usd.payment_method_types, undefined);

  // Crypto is only offered when the donor deliberately chooses it.
  const cryptoCheckout = bachs.buildBachsCheckoutPayload({
    ...base,
    billingCurrency: "USD",
    payWith: "crypto",
  });
  assert.deepEqual(cryptoCheckout.payment_method_types, ["CRYPTO"]);
  assert.equal(cryptoCheckout.pricing.currency, "NGN");

  // Custom local amount keeps the exact typed amount for the selected currency.
  const custom = bachs.buildBachsCheckoutPayload({
    ...base,
    amountNgn: 2415,
    tierId: "joey",
    billingCurrency: "GHS",
    exactLocalAmount: 21,
  });
  assert.equal(custom.pricing.currency, "GHS");
  assert.equal(custom.pricing.amount, "21.00");
  assert.equal(custom.pricing.currency_options.NGN, "2415.00");

  // Naira selection stays on the naira price.
  const explicitNgn = bachs.buildBachsCheckoutPayload({ ...base, billingCurrency: "NGN" });
  assert.equal(explicitNgn.pricing.currency, "NGN");
  assert.equal(explicitNgn.pricing.amount, "25000.00");

  // Unknown billing currency is ignored rather than sent to Bachs.
  const bogus = bachs.buildBachsCheckoutPayload({ ...base, billingCurrency: "XYZ" });
  assert.equal(bogus.pricing.currency, "NGN");
});
