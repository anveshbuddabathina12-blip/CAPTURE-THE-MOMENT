import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  Camera,
  History,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type { LoginEventType, LoginHistoryRecord, PortalType } from '../types';

interface LoginHistoryPanelProps {
  records: LoginHistoryRecord[];
  loading: boolean;
  onRefresh: () => void;
  onDeleteByDate?: (payload: {
    fromDate: string;
    toDate: string;
    portal?: PortalType;
  }) => Promise<{ deletedCount: number; fromDate: string; toDate: string }>;
  showUserColumn?: boolean;
  currentUserId?: string;
  heading?: string;
  description?: string;
}

const EVENT_LABELS: Record<LoginEventType, string> = {
  login: 'Sign In',
  register: 'Account Created',
  oauth: 'Social Sign In',
  portal_switch: 'Portal Switch',
  logout: 'Sign Out',
  failed_login: 'Failed Attempt',
};

const METHOD_LABELS: Record<LoginHistoryRecord['method'], string> = {
  password: 'Password',
  google: 'Google',
  facebook: 'Facebook',
  github: 'GitHub',
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getLocalDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayLocalIso(): string {
  return getLocalDateKey(new Date().toISOString());
}

export function LoginHistoryPanel({
  records,
  loading,
  onRefresh,
  onDeleteByDate,
  showUserColumn = false,
  currentUserId,
  heading = 'Login History',
  description = 'Track every sign-in, social login, failed attempt, and sign-out across both the Client and Photographer portals.',
}: LoginHistoryPanelProps) {
  const [portalFilter, setPortalFilter] = useState<'all' | PortalType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');

  // Custom date deletion state
  const today = getTodayLocalIso();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [deletePortal, setDeletePortal] = useState<'all' | PortalType>('all');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const filtered = useMemo(() => {
    return records.filter((item) => {
      if (scopeFilter === 'mine' && currentUserId && item.userId !== currentUserId) return false;
      if (portalFilter !== 'all' && item.portal !== portalFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [records, portalFilter, statusFilter, scopeFilter, currentUserId]);

  const counts = useMemo(() => {
    return {
      total: records.length,
      client: records.filter((r) => r.portal === 'client').length,
      photographer: records.filter((r) => r.portal === 'photographer').length,
      failed: records.filter((r) => r.status === 'failed').length,
    };
  }, [records]);

  const effectiveToDate = toDate || fromDate;
  const dateRangeValid = Boolean(fromDate && effectiveToDate && fromDate <= effectiveToDate);

  const matchingDeleteCount = useMemo(() => {
    if (!dateRangeValid) return 0;
    return records.filter((item) => {
      if (deletePortal !== 'all' && item.portal !== deletePortal) return false;
      const dayKey = getLocalDateKey(item.timestamp);
      return dayKey >= fromDate && dayKey <= effectiveToDate;
    }).length;
  }, [records, fromDate, effectiveToDate, deletePortal, dateRangeValid]);

  const handleRequestDelete = () => {
    setDeleteMessage('');
    setDeleteError('');
    if (!dateRangeValid) {
      setDeleteError('From Date must be on or before To Date.');
      return;
    }
    setConfirmingDelete(true);
  };

  const handleConfirmDelete = async () => {
    if (!onDeleteByDate || !dateRangeValid || deleting) return;
    setDeleting(true);
    setDeleteMessage('');
    setDeleteError('');
    try {
      const res = await onDeleteByDate({
        fromDate,
        toDate: effectiveToDate,
        portal: deletePortal === 'all' ? undefined : deletePortal,
      });
      setConfirmingDelete(false);
      const rangeLabel =
        res.fromDate === res.toDate ? res.fromDate : `${res.fromDate} to ${res.toDate}`;
      setDeleteMessage(
        res.deletedCount > 0
          ? `Deleted ${res.deletedCount} login history record${res.deletedCount === 1 ? '' : 's'} from ${rangeLabel}.`
          : `No login history records were found between ${rangeLabel}.`
      );
    } catch (err) {
      setConfirmingDelete(false);
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete login history records.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">{heading}</h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] max-w-2xl">{description}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#1C1C21] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh Log
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E4E7] dark:border-[#27272A] py-5 gap-6">
        <div>
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Recorded Events</p>
          <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Client Portal</p>
          <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
            {counts.client}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Photographer Portal</p>
          <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
            {counts.photographer}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Failed Attempts</p>
          <p
            className={`font-mono text-2xl font-medium mt-1 tabular-nums ${
              counts.failed > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-[#0D0D0F] dark:text-[#F4F4F5]'
            }`}
          >
            {counts.failed}
          </p>
        </div>
      </div>

      {/* Custom Date Deletion Panel (Admin Only) */}
      {onDeleteByDate && (
        <div className="border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
              <Calendar className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Delete History by Custom Date</span>
            </div>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Choose a single date (set From and To to the same day) or a custom range to permanently remove matching login history entries.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor="lh-from-date" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                From Date
              </label>
              <input
                id="lh-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setConfirmingDelete(false);
                  setDeleteMessage('');
                  setDeleteError('');
                }}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lh-to-date" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                To Date
              </label>
              <input
                id="lh-to-date"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setConfirmingDelete(false);
                  setDeleteMessage('');
                  setDeleteError('');
                }}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lh-del-portal" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Portal Scope
              </label>
              <select
                id="lh-del-portal"
                value={deletePortal}
                onChange={(e) => {
                  setDeletePortal(e.target.value as 'all' | PortalType);
                  setConfirmingDelete(false);
                }}
                className="w-full px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5]"
              >
                <option value="all">All Portals</option>
                <option value="client">Client Only</option>
                <option value="photographer">Photographer Only</option>
              </select>
            </div>

            <div>
              {!confirmingDelete ? (
                <button
                  type="button"
                  disabled={!dateRangeValid || deleting}
                  onClick={handleRequestDelete}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-[#141417] border border-red-300 dark:border-red-900/70 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Delete ({matchingDeleteCount})
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDelete}
                    className="flex-1 px-3 py-2 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {deleting ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-2 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] border border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#141417] rounded-md hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {confirmingDelete && dateRangeValid && (
            <p className="text-xs text-red-700 dark:text-red-300">
              Confirm permanent deletion of{' '}
              <span className="font-mono font-semibold">{matchingDeleteCount}</span> matching record
              {matchingDeleteCount === 1 ? '' : 's'} from{' '}
              <span className="font-mono">{fromDate}</span>
              {effectiveToDate !== fromDate && (
                <>
                  {' '}to <span className="font-mono">{effectiveToDate}</span>
                </>
              )}
              {deletePortal !== 'all' ? ` (${deletePortal} portal)` : ''}?
            </p>
          )}

          {!dateRangeValid && (
            <p className="text-xs text-red-700 dark:text-red-300">
              Please ensure From Date is on or before To Date.
            </p>
          )}
          {deleteMessage && (
            <p
              role="status"
              className="text-xs text-[#1E40AF] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/50 border border-[#BFDBFE] dark:border-[#1E40AF]/60 rounded-md px-3 py-2"
            >
              {deleteMessage}
            </p>
          )}
          {deleteError && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-md px-3 py-2"
            >
              {deleteError}
            </p>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {showUserColumn && currentUserId && (
            <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg">
              {(['all', 'mine'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setScopeFilter(scope)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    scopeFilter === scope
                      ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                  }`}
                >
                  {scope === 'all' ? 'All Users' : 'My Sign-Ins'}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg">
            {(['all', 'client', 'photographer'] as const).map((portal) => (
              <button
                key={portal}
                type="button"
                onClick={() => setPortalFilter(portal)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  portalFilter === portal
                    ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                }`}
              >
                {portal === 'all'
                  ? 'All Portals'
                  : portal === 'client'
                    ? 'Client'
                    : 'Photographer'}
              </button>
            ))}
          </div>
        </div>

        <select
          aria-label="Filter login history by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'failed')}
          className="px-3 py-1.5 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
        >
          <option value="all">All Statuses</option>
          <option value="success">Success Only</option>
          <option value="failed">Failed Only</option>
        </select>
      </div>

      {/* Table */}
      {loading && records.length === 0 ? (
        <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center text-sm text-[#71717A] dark:text-[#8B8B96]">
          Loading login history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-2">
          <History className="w-6 h-6 mx-auto text-[#71717A] dark:text-[#8B8B96]" aria-hidden="true" />
          <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">
            No login events match this filter
          </p>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Every sign-in, failed attempt, and logout is recorded automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#E4E4E7] dark:border-[#27272A] rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4">Date &amp; Time</th>
                {showUserColumn && <th className="py-3 px-4">Account</th>}
                <th className="py-3 px-4">Portal</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Device &amp; IP</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {filtered.map((entry) => (
                <tr key={entry.id} className="bg-white dark:bg-[#141417]">
                  <td className="py-3.5 px-4 font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] whitespace-nowrap tabular-nums">
                    {formatTimestamp(entry.timestamp)}
                  </td>
                  {showUserColumn && (
                    <td className="py-3.5 px-4 min-w-[160px]">
                      <p className="text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                        {entry.fullName}
                      </p>
                      <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96] truncate">
                        {entry.email}
                      </p>
                    </td>
                  )}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        entry.portal === 'photographer'
                          ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                          : 'text-[#0D0D0F] dark:text-[#E4E4E7]'
                      }`}
                    >
                      {entry.portal === 'photographer' ? (
                        <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {entry.portal === 'photographer' ? 'Photographer' : 'Client'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#0D0D0F] dark:text-[#F4F4F5] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      {entry.eventType === 'portal_switch' && (
                        <ArrowRightLeft className="w-3 h-3 text-[#71717A] dark:text-[#8B8B96]" aria-hidden="true" />
                      )}
                      {EVENT_LABELS[entry.eventType] || entry.eventType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                    {METHOD_LABELS[entry.method] || entry.method}
                  </td>
                  <td className="py-3.5 px-4 min-w-[160px]">
                    <p className="text-xs text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                      {entry.deviceSummary}
                    </p>
                    <p className="font-mono text-[11px] text-[#71717A] dark:text-[#8B8B96] truncate">
                      {entry.ipAddress}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        entry.status === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {entry.status === 'success' ? (
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {entry.status === 'success' ? 'Success' : 'Failed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
