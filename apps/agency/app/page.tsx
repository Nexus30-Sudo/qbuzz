import { Badge, Card, FocusLayout } from '@qbuzz/ui';

const PLANNED = [
  'Manage client businesses from one place, with explicitly delegated access only',
  'Share campaign and experience templates across clients',
  'White-label: your brand, domains and e-mail sender (after domain verification)',
  'Aggregated usage, billing and exports per client',
];

/** Agency and Reseller Portal (module M19) is scheduled for Phase 4 (release R4). */
export default function AgencyHome() {
  return (
    <FocusLayout footer="Agencies can work with clients through the business dashboard until then.">
      <Card className="p-6 shadow-lg sm:p-8">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-ink">Agency portal</h1>
          <Badge tone="info">Phase 4</Badge>
        </div>
        <p className="mt-2 text-sm text-ink-muted">
          This portal is planned and not available yet. It will let agencies and resellers:
        </p>
        <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-sm text-ink">
          {PLANNED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    </FocusLayout>
  );
}
