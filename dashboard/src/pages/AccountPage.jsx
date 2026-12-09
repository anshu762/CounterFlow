import PageHeader from '../components/ui/PageHeader';
import ChangePasswordForm from '../components/account/ChangePasswordForm';
import { card } from '../components/history/styles';
import { useSession } from '../lib/session';
import { roleLabel } from '../lib/staff';

export default function AccountPage() {
  const user = useSession((state) => state.user);

  return (
    <div>
      <PageHeader title="Account" subtitle="Your sign-in details and password." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <section className={`${card} p-5 lg:col-span-1`}>
          <h2 className="text-base font-semibold">Signed in as</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="opacity-60">Name</dt>
              <dd className="font-medium">{user?.name ?? '-'}</dd>
            </div>
            <div>
              <dt className="opacity-60">Email</dt>
              <dd className="break-all font-medium">{user?.email ?? '-'}</dd>
            </div>
            <div>
              <dt className="opacity-60">Role</dt>
              <dd className="font-medium">{roleLabel(user?.role)}</dd>
            </div>
          </dl>
        </section>
        <section className={`${card} p-5 lg:col-span-2`}>
          <h2 className="text-base font-semibold">Change password</h2>
          <p className="mb-4 mt-1 text-sm opacity-70">
            You stay signed in here. Every other device is signed out.
          </p>
          <ChangePasswordForm />
        </section>
      </div>
    </div>
  );
}