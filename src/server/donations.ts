import { api } from "../../convex/_generated/api";
import { convexMutation } from "./convex";

export interface DonationRecordInput {
  eventId: string;
  checkoutId?: string;
  reference?: string;
  userId: string;
  amountNgn: number;
  /** Amount actually paid, in `currency`. */
  paidAmount?: number;
  tierId?: string;
  currency: string;
  createdAt: number;
}

/** Insert-once bookkeeping for a confirmed Bachs collection. */
export async function recordDonation(
  input: DonationRecordInput,
): Promise<{ duplicate: boolean; badgeGranted: boolean }> {
  return convexMutation<{ duplicate: boolean; badgeGranted: boolean }>(
    api.donations.record,
    { ...input },
  );
}

export async function markDonationBadgeGranted(eventId: string): Promise<boolean> {
  return convexMutation<boolean>(api.donations.markGranted, { eventId });
}
