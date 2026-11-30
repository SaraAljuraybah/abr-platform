import { Bell, Handshake, Inbox, type LucideIcon, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { useActivitySummary, useUnreadCount } from '../api';

/**
 * Requests, connections and notifications at a glance on the dashboard (SCRUM-21, SCRUM-29).
 * A summary only: while loading or if it fails, the card stays out of the way (the pages it links
 * to have their own states).
 */
export function ActivityCard({
  userId,
  side,
  className,
}: {
  userId: string;
  side: 'received' | 'sent';
  className?: string;
}) {
  const { t } = useTranslation();
  const summary = useActivitySummary(userId, side);
  const unread = useUnreadCount(userId);
  if (!summary.data) return null;

  const rows: { icon: LucideIcon; to: string; label: string; count: number }[] = [
    {
      icon: side === 'received' ? Inbox : Send,
      to: '/app/requests',
      label: t(`connections.activity.${side}`, { count: summary.data.waiting }),
      count: summary.data.waiting,
    },
    {
      icon: Handshake,
      to: '/app/connections',
      label: t('connections.activity.connections', { count: summary.data.connections }),
      count: summary.data.connections,
    },
    {
      icon: Bell,
      to: '/app/notifications',
      label: t('connections.activity.unread', { count: unread.data ?? 0 }),
      count: unread.data ?? 0,
    },
  ];

  return (
    <section
      aria-labelledby="activity-title"
      className={cn('rounded-lg border border-border bg-card p-6 shadow-sm', className)}
    >
      <h2 id="activity-title" className="mb-4 text-lg font-bold text-brand">
        {t('connections.activity.title')}
      </h2>
      <ul className="flex flex-col gap-2">
        {rows.map(({ icon: Icon, to, label, count }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-accent"
            >
              <Icon
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-5 shrink-0 text-primary"
              />
              <span className="flex-1 text-foreground">{label}</span>
              {count > 0 && (
                <span
                  aria-hidden="true"
                  className="min-w-6 rounded-full bg-primary px-2 text-center text-xs leading-6 font-semibold text-primary-foreground tabular-nums"
                >
                  {count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {side === 'received' && summary.data.waiting > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">{t('connections.activity.answerHint')}</p>
      )}
    </section>
  );
}
