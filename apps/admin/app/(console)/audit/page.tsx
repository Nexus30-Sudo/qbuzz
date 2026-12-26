'use client';

import type { PlatformAuditEvent } from '@qbuzz/contracts';
import { Alert, Card, EmptyState, PageHeader, Skeleton } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export default function AuditPage() {
  const { api } = useSession();
  const events = useResource('platform-audit', () =>
    api.get<Page<PlatformAuditEvent>>('/v1/admin/audit-events?limit=100'),
  );

  return (
    <>
      <PageHeader title="Audit log" description="Append-only record of platform staff actions." />
      {events.loading && events.data === undefined ? (
        <Skeleton className="h-48" />
      ) : events.error !== undefined ? (
        <Alert tone="danger" title="Could not load the audit log">
          {events.error.message}
        </Alert>
      ) : (events.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No events yet" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Platform audit events, newest first</caption>
            <thead className="border-b border-line text-ink-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  When
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Action
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Target
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Trace id
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {events.data?.items.map((event) => (
                <tr key={event.id}>
                  <td className="whitespace-nowrap px-5 py-3 text-ink-muted">
                    {new Date(event.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-ink">
                    {event.action}
                  </td>
                  <td className="px-5 py-3 text-ink-muted">
                    {event.targetType === null
                      ? '—'
                      : `${event.targetType} ${event.targetId?.slice(0, 8) ?? ''}`}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-ink-subtle">
                    {event.traceId?.slice(0, 13) ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
