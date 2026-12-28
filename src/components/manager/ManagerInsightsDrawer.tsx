import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import type { ManagerDashboard } from '@/api/hooks/useManagerDashboard'
import type { RankedManager } from '@/api/models'
import { Drawer } from '@/components/ui/Drawer'
import { cn } from '@/lib/cn'
import { money, moneyDelta, placement, points } from '@/lib/format'
import type { SquadTotals } from '@/lib/managerSquadTotals'

/**
 * **The manager in figures** — a drawer off the [header](./ManagerHeader.tsx),
 * where there used to be a whole *Details* tab.
 *
 * That tab restated the standings row and listed the matchdays the
 * Duelle/Leistung tab lists anyway. What a reader actually asks about a rival
 * is money and form, in a dozen figures, and a dozen figures are a panel over
 * whichever tab is showing rather than a place to navigate to.
 *
 * ## Where each figure comes from
 *
 *  - **Kader** is summed from `/managers/{id}/squad` — today's `mv`, `tfhmvt`
 *    and `mvgl` — and never read from the standings' `tv`, which was shown as
 *    *Teamwert* until 2026-12-28 and is not the squad's value.
 *  - **Transfers** and the season's average and matchday wins are
 *    [`/dashboard`](../../api/hooks/useManagerDashboard.ts): Kickbase's own
 *    sums for the running season, in one request.
 *  - **Platz** and the points are the standings row the page already holds.
 *
 * So the drawer costs **one request**, asked for by the
 * [page](../../pages/ManagerDetailPage.tsx) only while it is open.
 */
export function ManagerInsightsDrawer({
  open,
  onOpenChange,
  manager,
  isDuelMode,
  isViewer,
  leagueId,
  squad,
  dashboard,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  manager: RankedManager
  isDuelMode: boolean
  isViewer: boolean
  leagueId: string
  /** `undefined` while the squad loads or if it failed. */
  squad: SquadTotals | undefined
  dashboard: Pick<UseQueryResult<ManagerDashboard>, 'data' | 'isError'>
}) {
  const season = dashboard.data
  /** `…` while a figure is on its way, `–` once it is known not to come. */
  const pending = dashboard.isError ? '–' : '…'

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={manager.name}
      side="right"
      footer={
        /* The one thing a manager's own page cannot do, and the page it
           belongs on. Only for the viewer: everybody else's squad is
           read-only by construction. */
        isViewer ? (
          <Link
            to={`/leagues/${leagueId}/squad/lineup`}
            className="mb-3 flex items-center gap-2 rounded-card border border-line bg-surface px-3 py-2.5 text-sm font-medium text-accent transition-colors hover:bg-surface-2"
          >
            <ArrowRight size={15} aria-hidden="true" />
            Eigene Aufstellung bearbeiten
          </Link>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        <Section title="Kader">
          <Row
            label="Marktwert"
            hint={
              squad === undefined
                ? undefined
                : `${String(squad.players)} Spieler`
            }
            value={squad === undefined ? '…' : money(squad.value)}
          />
          <Row
            label="24 h"
            value={squad === undefined ? '…' : moneyDelta(squad.changeDay)}
            sign={squad?.changeDay}
          />
          <Row
            label="Gewinn seit Kauf"
            hint="Spieler im Kader"
            value={
              squad === undefined ? '…' : moneyDelta(squad.profitSincePurchase)
            }
            sign={squad?.profitSincePurchase}
          />
        </Section>

        <Section title="Transfers">
          <Row
            label="Transfers"
            hint="diese Saison"
            value={season === undefined ? pending : points(season.transfers)}
          />
          <Row
            label="Transfergewinn"
            hint="diese Saison"
            value={
              season === undefined ? pending : moneyDelta(season.transferProfit)
            }
            sign={season?.transferProfit}
          />
        </Section>

        <Section title="Saison">
          <Row
            label="Platz"
            value={placement(
              isDuelMode ? manager.duelPlacement : manager.seasonPlacement,
            )}
          />
          {isDuelMode && (
            <Row label="Duellpunkte" value={points(manager.duelPoints)} />
          )}
          <Row
            label="Punkte"
            hint={
              isDuelMode
                ? `${placement(manager.seasonPlacement)} Platz`
                : undefined
            }
            value={points(manager.seasonPoints)}
          />
          <Row
            label="Ø pro Spieltag"
            value={
              season === undefined ? pending : points(season.averagePoints)
            }
          />
          <Row
            label="Spieltagssiege"
            value={season === undefined ? pending : points(season.matchdayWins)}
          />
        </Section>
      </div>
    </Drawer>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 pb-1.5 text-[0.6875rem] tracking-wide text-faint uppercase">
        {title}
      </h2>
      <dl className="divide-y divide-line rounded-card border border-line bg-surface">
        {children}
      </dl>
    </section>
  )
}

function Row({
  label,
  hint,
  value,
  sign,
}: {
  label: string
  hint?: string
  value: string
  /** A gain or a loss: colours the value by which. */
  sign?: number
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <dt className="min-w-0">
        <span className="block truncate text-sm text-ink">{label}</span>
        {hint !== undefined && (
          <span className="nums block truncate text-[0.6875rem] text-faint">
            {hint}
          </span>
        )}
      </dt>
      <dd
        className={cn(
          'nums shrink-0 text-sm font-semibold',
          sign === undefined || sign === 0
            ? 'text-ink'
            : sign > 0
              ? 'text-positive'
              : 'text-negative',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
