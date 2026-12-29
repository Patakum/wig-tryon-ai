import BackButton from '@/src/components/BackButton';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {
  listPendingCreditRequests,
  listRecentResolvedCreditRequests,
} from '@/src/services/credits';
import CreditRequestRow from './CreditRequestRow';

export default async function AdminCreditsPage() {
  const [pending, resolved] = await Promise.all([
    listPendingCreditRequests(),
    listRecentResolvedCreditRequests(),
  ]);

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex justify-end">
        <BackButton href="/admin" />
      </div>
      <h1 className="text-2xl font-semibold">Credit Requests</h1>
      <p className="text-sm text-muted-foreground">
        Each generation costs a signed-in user one credit. Admins are unlimited.
        Grant the requested amount, more, or less.
      </p>

      {pending.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pending requests.</p>
      ) : (
        pending.map((request) => (
          <CreditRequestRow
            key={request.id}
            request={{
              id: request.id,
              name: request.user.name,
              email: request.user.email,
              balance: request.user.credits,
              requested: request.requested,
              message: request.message,
            }}
          />
        ))
      )}

      {resolved.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recently handled</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {resolved.map((request) => (
              <p key={request.id}>
                {request.user.name} ({request.user.email}) asked for{' '}
                {request.requested} —{' '}
                {request.status === 'approved'
                  ? `granted ${request.grantedAmount}`
                  : 'rejected'}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
