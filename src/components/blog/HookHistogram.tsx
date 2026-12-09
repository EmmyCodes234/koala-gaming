const BUCKETS = [
  { label: "0", value: 5335 },
  { label: "1", value: 4747 },
  { label: "2", value: 1761 },
  { label: "3", value: 683 },
  { label: "4–5", value: 360 },
  { label: "6–7", value: 68 },
  { label: "8–9", value: 39 },
  { label: "10+", value: 25 },
];

const MAX = Math.max(...BUCKETS.map((b) => b.value));

export function HookHistogram() {
  return (
    <div className="rounded-[24px] border border-[#EDE8DE] bg-[#FBFAF6] px-5 pb-4 pt-6 sm:px-7">
      <div className="flex items-baseline justify-between">
        <div className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#7c7365]">
          How many hooks a word has
        </div>
        <div className="text-[12px] font-semibold text-[#a39a8b]">13,018 words</div>
      </div>

      <div
        role="img"
        aria-label="Distribution of hooks across 13,018 five-letter CSW24 words: 5,335 have none, 4,747 have one, 1,761 have two, 683 have three, 360 have four to five, 68 have six to seven, 39 have eight to nine, and 25 have ten or more."
        className="mt-6 flex h-[190px] items-end gap-1.5 sm:gap-3"
      >
        {BUCKETS.map((bucket, index) => {
          const pct = Math.max(3, Math.round((bucket.value / MAX) * 100));
          const isFirst = index === 0;
          return (
            <div key={bucket.label} aria-hidden="true" className="flex h-full flex-1 flex-col justify-end">
              <div className="mb-1.5 text-center text-[11px] font-bold tabular-nums text-[#7c7365] sm:text-[12px]">
                {bucket.value.toLocaleString("en-GB")}
              </div>
              <div
                className="w-full rounded-t-[6px]"
                style={{
                  height: `${pct}%`,
                  backgroundColor: isFirst ? "#111111" : "#FFD200",
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex gap-1.5 border-t border-[#E7E1D4] pt-2 sm:gap-3" aria-hidden="true">
        {BUCKETS.map((bucket) => (
          <div
            key={bucket.label}
            className="flex-1 text-center text-[11px] font-semibold tabular-nums text-[#8b8377] sm:text-[12px]"
          >
            {bucket.label}
          </div>
        ))}
      </div>
    </div>
  );
}
