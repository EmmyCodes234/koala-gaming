import fs from "fs";
import path from "path";
import { KwgLexicon } from "@/lib/ackee/kwg";
import { KlvLexicon } from "@/lib/ackee/klv";
import { Evaluator } from "@/lib/ackee/eval";
import type { DictionaryName } from "@/lib/gameFormat";

export type { DictionaryName };

interface AckeePoolCache {
  kwg: Partial<Record<DictionaryName, KwgLexicon>>;
  klv: Partial<Record<DictionaryName, KlvLexicon>>;
}

const globalForAckee = globalThis as unknown as { __koalaAckeePool?: AckeePoolCache };

function getCache(): AckeePoolCache {
  if (!globalForAckee.__koalaAckeePool) {
    globalForAckee.__koalaAckeePool = { kwg: {}, klv: {} };
  }
  return globalForAckee.__koalaAckeePool;
}

export function getKwgLexicon(dict: DictionaryName = "CSW24"): KwgLexicon {
  const cache = getCache();
  if (cache.kwg[dict]) return cache.kwg[dict]!;

  const filePath = path.join(process.cwd(), "data", "ackee", `${dict}.kwg`);
  const bytes = fs.readFileSync(filePath);
  const kwg = new KwgLexicon(dict).loadFromBytes(bytes);
  cache.kwg[dict] = kwg;
  return kwg;
}

export function getKlvLexicon(dict: DictionaryName = "CSW24"): KlvLexicon {
  const cache = getCache();
  if (cache.klv[dict]) return cache.klv[dict]!;

  const filePath = path.join(process.cwd(), "data", "ackee", `${dict}.klv2`);
  const bytes = fs.readFileSync(filePath);
  const klv = new KlvLexicon(dict).loadFromBytes(bytes);
  cache.klv[dict] = klv;
  return klv;
}

export function getAckeeEvaluator(
  dict: DictionaryName = "CSW24",
  withKlv = true,
): Evaluator {
  if (!withKlv) return new Evaluator(null);
  return new Evaluator(getKlvLexicon(dict));
}
