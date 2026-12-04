import { type CSSProperties, type ReactNode } from "react";

type SkeletonProps = {
  className?: string;
  style?: CSSProperties;
  /** announced label for screen readers */
  label?: string;
  /** render children invisibly to reserve exact space */
  children?: ReactNode;
};

/** A single shimmering placeholder block. */
export function Skeleton({ className = "", style, label, children }: SkeletonProps) {
  return (
    <span
      className={`koala-skeleton ${className}`}
      style={style}
      role="status"
      aria-label={label ?? "Loading"}
      aria-busy="true"
    >
      {children ? <span className="koala-skeleton__content" aria-hidden="true">{children}</span> : null}
    </span>
  );
}

export function SkeletonText({ lines = 1, className = "" }: { lines?: number; className?: string }) {
  return (
    <span className={`koala-skeleton-text ${className}`} role="status" aria-label="Loading" aria-busy="true">
      {Array.from({ length: lines }).map((_, i) => (
        <span
          key={i}
          className="koala-skeleton koala-skeleton--line"
          style={{ width: i === lines - 1 && lines > 1 ? "62%" : "100%" }}
        />
      ))}
    </span>
  );
}

export function SkeletonAvatar({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`koala-skeleton koala-skeleton--circle ${className}`}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
      aria-busy="true"
    />
  );
}

export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div className={`koala-skeleton-card ${className}`} role="status" aria-label="Loading" aria-busy="true">
      <SkeletonAvatar size={44} />
      <div className="koala-skeleton-card__body">
        <Skeleton className="koala-skeleton--title" />
        <SkeletonText lines={2} />
      </div>
      <Skeleton className="koala-skeleton--pill" />
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 4, className = "" }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={`koala-skeleton-table ${className}`} role="status" aria-label="Loading" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="koala-skeleton-table__row">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="koala-skeleton--cell" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`koala-skeleton-list ${className}`} role="status" aria-label="Loading" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <SkeletonCard key={r} />
      ))}
    </div>
  );
}

/** 15x15 Scrabble board skeleton. */
export function SkeletonBoard({ className = "" }: { className?: string }) {
  return (
    <div className={`koala-skeleton-board ${className}`} role="status" aria-label="Loading board" aria-busy="true">
      {Array.from({ length: 225 }).map((_, i) => (
        <span key={i} className="koala-skeleton koala-skeleton--square" />
      ))}
    </div>
  );
}

export function SkeletonPage() {
  return (
    <div className="koala-skeleton-page" role="status" aria-label="Loading" aria-busy="true">
      <Skeleton className="koala-skeleton--hero" />
      <SkeletonText lines={3} />
      <SkeletonList rows={4} />
    </div>
  );
}
