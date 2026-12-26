import type { InvitationStatus, TenantRole } from '@qbuzz/contracts';
import type { Tone } from '@qbuzz/ui';

export const ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  marketer: 'Marketer',
  analyst: 'Analyst',
  finance: 'Finance',
  branch_manager: 'Branch manager',
  cashier: 'Cashier',
};

export const ROLE_HINTS: Record<TenantRole, string> = {
  owner: 'Full access, including team and billing',
  admin: 'Runs the business account, except team and billing',
  marketer: 'Builds campaigns and experiences (publishing needs approval)',
  analyst: 'Reads reports and exports aggregated data',
  finance: 'Reconciles rewards and redemptions',
  branch_manager: 'Runs assigned branches and approves voids',
  cashier: 'Redeems rewards at assigned branches (staff app)',
};

export const INVITATION_TONES: Record<InvitationStatus, Tone> = {
  pending: 'brand',
  accepted: 'success',
  revoked: 'neutral',
  expired: 'warning',
};

const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
