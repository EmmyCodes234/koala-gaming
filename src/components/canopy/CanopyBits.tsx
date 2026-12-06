export function LeafIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 4.5C12.5 4.5 5.5 8 5.5 15c0 2 1.1 3.7 2.9 4.7 6.6-1.2 11.6-5.2 11.6-15.2Z"
        fill="currentColor"
        opacity="0.9"
      />
      <path
        d="M5 20c3-6.2 7.2-9.4 12-11.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

export function CrownIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="m4 8 3.2 2.8L12 5l4.8 5.8L20 8v9.5H4V8Z"
        fill="currentColor"
        opacity="0.9"
      />
      <path d="M5 20h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function StarBadgeIcon({
  size = 15,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="m12 3 2.6 5.4 6 .9-4.3 4.2 1 5.9-5.3-2.8-5.3 2.8 1-5.9L3.4 9.3l6-.9L12 3Z"
        fill="currentColor"
        opacity="0.9"
      />
    </svg>
  );
}
