import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import type { ManagerHistoryQuery } from '@/api/hooks/useManagerPerformance'
import type { RankedManager } from '@/api/models'
import { Drawer } from '@/components/ui/Drawer'
import { cn } from '@/lib/cn'
import { money, moneyDelta, placement, points } from '@/lib/format'
import type { SquadTotals, TradingSummary } from '@/lib/managerTrading'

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
 *    and `mvgl` — and never read from the standings' `tv`, which is the value
 *    at the last matchday's kick-off and was shown as *Teamwert* until
 *    2026-12-28, days out of date.
 *  - **Transfers** is the manager's whole transfer log through
 *    [`useManagerTrading`](../../api/hooks/useManagerTrading.ts).
 *  - **Saison** is the standings row plus the
 *    [performance history](../../api/hooks/useManagerPerformance.ts)'s `ap`
 *    and `mdw`.
 *
 * **Gesamtgewinn** is the closed deals plus the open ones: what was made on
 * players since sold, and what the players still held are up by. Starting-squad
 * players count in neither half until they are sold — and then not at all,
 * because nothing was paid for them; see
 * [`tradingSummary`](../../lib/managerTrading.ts).
 *
 * The two fetched sections are requested by the [page](../../pages/ManagerDetailPage.tsx)
 * only while the drawer is open.
 */
export function ManagerInsightsDrawer({
  open,
  onOpenChange,
  manager,
  isDuelMode,
  isViewer,
  leagueId,
  squad,
  trading,
  history,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  manager: RankedManager
  isDuelMode: boolean
  isViewer: boolean
  leagueId: string
  /** `undefined` while the squad loads or if it failed. */
  squad: SquadTotals | undefined
  trading: Pick<UseQueryResult<TradingSummary>, 'data' | 'isError'>
  history: ManagerHistoryQuery
}) {
  const season = history.data?.current
  const played = season?.matchdays ?? []
  const best =
    played.length === 0
      ? undefined
      : played.reduce((top, entry) => (entry.points > top.points ? entry : top))

  const deals = trading.data
  const total =
    deals === undefined || squad === undefined
      ? undefined
      : deals.realizedProfit + (squad.profitSincePurchase ?? 0)

  /** `…` while a figure is on its way, `–` once it is known not to come. */
  const pending = (isError: boolean) => (isError ? '–' : '…')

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
            hint={
              deals === undefined
                ? undefined
                : `${String(deals.purchases)} Käufe · ${String(deals.sales)} Verkäufe`
            }
            value={
              deals === undefined
                ? pending(trading.isError)
                : points(deals.transfers)
            }
          />
          <Row
            label="Transfergewinn"
            hint={
              deals === undefined
                ? undefined
                : `${String(deals.closedDeals)} abgeschlossene Deals`
            }
            value={
              deals === undefined
                ? pending(trading.isError)
                : moneyDelta(deals.realizedProfit)
            }
            sign={deals?.realizedProfit}
          />
          <Row
            label="Gesamtgewinn"
            hint="verkauft + im Kader"
            value={
              total === undefined ? pending(trading.isError) : moneyDelta(total)
            }
            sign={total}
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
            hint={
              season === undefined
                ? undefined
                : `${String(played.length)} Spieltage`
            }
            value={
              season === undefined
                ? pending(history.isError)
                : points(season.averagePoints)
            }
          />
          <Row
            label="Spieltagssiege"
            value={
              season === undefined
                ? pending(history.isError)
                : points(season.matchdayWins)
            }
          />
          <Row
            label="Bester Spieltag"
            hint={
              best === undefined ? undefined : `${placement(best.day)} Spieltag`
            }
            value={
              season === undefined
                ? pending(history.isError)
                : points(best?.points)
            }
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
