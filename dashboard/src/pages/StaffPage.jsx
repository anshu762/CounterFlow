import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Spinner from '../components/ui/Spinner';
import StaffCreateModal from '../components/staff/StaffCreateModal';
import ResetPasswordModal from '../components/staff/ResetPasswordModal';
import { card } from '../components/history/styles';
import { primaryButton } from '../components/settings/styles';
import { useStaffList, useUpdateStaff } from '../hooks/useStaff';
import { describeError } from '../lib/errors';
import { useSession } from '../lib/session';
import { toast } from '../lib/toast';
import {
  formatLastLogin,
  nextRole,
  roleLabel,
  sortUsers,
  staffErrorMessage,
} from '../lib/staff';

const rowButton =
  'rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50';

const TONES = {
  self: 'bg-sky-500/15 text-sky-700',
  owner: 'bg-amber-500/15 text-amber-700',
  staff: 'bg-black/5',
  active: 'bg-emerald-500/15 text-emerald-700',
  inactive: 'bg-red-500/15 text-red-700',
};

function Badge({ tone, children }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone] ?? TONES.staff}`}>
      {children}
    </span>
  );
}

function confirmCopy(dialog) {
  const { type, user } = dialog;
  if (type === 'deactivate') {
    return {
      title: `Deactivate ${user.name}?`,
      message: `${user.name} will be signed out and will not be able to sign in until you reactivate the account.`,
      confirmLabel: 'Deactivate',
    };
  }
  if (nextRole(user) === 'owner') {
    return {
      title: `Make ${user.name} an owner?`,
      message: `${user.name} will be able to add and remove staff, reset passwords and change settings. They will need to sign in again.`,
      confirmLabel: 'Make owner',
    };
  }
  return {
    title: `Make ${user.name} staff?`,
    message: `${user.name} will no longer be able to manage staff accounts. They will need to sign in again.`,
    confirmLabel: 'Make staff',
  };
}

function StaffRow({ user, isSelf, busy, onReset, onRole, onDeactivate, onReactivate }) {
  return (
    <li
      className={`${card} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-semibold">{user.name}</span>
          {isSelf ? <Badge tone="self">You</Badge> : null}
          <Badge tone={user.role === 'owner' ? 'owner' : 'staff'}>{roleLabel(user.role)}</Badge>
          <Badge tone={user.isActive ? 'active' : 'inactive'}>
            {user.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>
        <p className="truncate text-sm opacity-70">{user.email}</p>
        <p className="text-xs opacity-60">{formatLastLogin(user.lastLoginAt)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {isSelf ? (
          <Link to="/account" className={rowButton}>
            Change my password
          </Link>
        ) : (
          <>
            <button type="button" className={rowButton} disabled={busy} onClick={onReset}>
              Reset password
            </button>
            {user.isActive ? (
              <>
                <button type="button" className={rowButton} disabled={busy} onClick={onRole}>
                  {nextRole(user) === 'owner' ? 'Make owner' : 'Make staff'}
                </button>
                <button type="button" className={rowButton} disabled={busy} onClick={onDeactivate}>
                  Deactivate
                </button>
              </>
            ) : (
              <button type="button" className={rowButton} disabled={busy} onClick={onReactivate}>
                {busy ? 'Working...' : 'Reactivate'}
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

export default function StaffPage() {
  const selfId = useSession((state) => state.user?.id);
  const list = useStaffList();
  const update = useUpdateStaff();
  const [dialog, setDialog] = useState(null);
  const [confirmError, setConfirmError] = useState('');

  const users = useMemo(() => sortUsers(list.data ?? []), [list.data]);
  const activeCount = users.filter((user) => user.isActive).length;

  function openDialog(next) {
    setConfirmError('');
    setDialog(next);
  }

  function closeDialog() {
    setDialog(null);
  }

  function confirmChange() {
    if (!dialog?.user || update.isPending) return;
    const { type, user } = dialog;
    const patch = type === 'deactivate' ? { isActive: false } : { role: nextRole(user) };
    update.mutate(
      { id: user.id, patch },
      {
        onSuccess: () => {
          toast.success(
            type === 'deactivate'
              ? `${user.name} was deactivated.`
              : `${user.name} is now ${roleLabel(patch.role).toLowerCase()}.`,
          );
          setDialog(null);
        },
        onError: (err) => setConfirmError(staffErrorMessage(describeError(err))),
      },
    );
  }

  function reactivate(user) {
    if (update.isPending) return;
    update.mutate(
      { id: user.id, patch: { isActive: true } },
      {
        onSuccess: () => toast.success(`${user.name} can sign in again.`),
        onError: (err) => toast.error(staffErrorMessage(describeError(err))),
      },
    );
  }

  let body;
  if (list.isPending) {
    body = (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  } else if (list.isError && !list.data) {
    body = (
      <ErrorState
        title="Could not load staff"
        message={describeError(list.error).message}
        onRetry={() => list.refetch()}
      />
    );
  } else {
    body = (
      <>
        <p className="mb-3 text-sm opacity-70">
          {users.length} {users.length === 1 ? 'account' : 'accounts'}, {activeCount} active
        </p>
        <ul className="space-y-3">
          {users.map((user) => (
            <StaffRow
              key={user.id}
              user={user}
              isSelf={user.id === selfId}
              busy={update.isPending && update.variables?.id === user.id}
              onReset={() => openDialog({ type: 'reset', user })}
              onRole={() => openDialog({ type: 'role', user })}
              onDeactivate={() => openDialog({ type: 'deactivate', user })}
              onReactivate={() => reactivate(user)}
            />
          ))}
        </ul>
      </>
    );
  }

  const copy = dialog?.type === 'deactivate' || dialog?.type === 'role' ? confirmCopy(dialog) : null;

  return (
    <div>
      <PageHeader
        title="Staff"
        subtitle="Add accounts, reset passwords, and switch access on or off."
        actions={
          <button
            type="button"
            className={`${primaryButton} inline-flex items-center gap-2`}
            onClick={() => openDialog({ type: 'create' })}
          >
            <UserPlus size={16} aria-hidden="true" />
            Add staff
          </button>
        }
      />
      {body}
      {dialog?.type === 'create' ? <StaffCreateModal onClose={closeDialog} /> : null}
      {dialog?.type === 'reset' ? (
        <ResetPasswordModal user={dialog.user} onClose={closeDialog} />
      ) : null}
      {copy ? (
        <ConfirmDialog
          title={copy.title}
          message={copy.message}
          confirmLabel={copy.confirmLabel}
          pending={update.isPending}
          error={confirmError}
          onConfirm={confirmChange}
          onCancel={closeDialog}
        />
      ) : null}
    </div>
  );
}