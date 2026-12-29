import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import type { ManagerDashboard } from '@/api/hooks/useManagerDashboard'
import type { RankedManager } from '@/api/models'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import type { BudgetEstimate } from '@/lib/budgetEstimate'
import { cn } from '@/lib/cn'
import { useDemoFlag } from '@/lib/demoFlag'
import { date, money, moneyDelta, placement, points } from '@/lib/format'
import { debtAllowance } from '@/lib/offerRules'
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
  squad,
  dashboard,
  budget,
  onEstimateBudget,
  actualBudget,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  manager: RankedManager
  isDuelMode: boolean
  /** `undefined` while the squad loads or if it failed. */
  squad: SquadTotals | undefined
  dashboard: Pick<UseQueryResult<ManagerDashboard>, 'data' | 'isError'>
  budget: Pick<
    UseQueryResult<BudgetEstimate>,
    'data' | 'isError' | 'isFetching'
  >
  onEstimateBudget: () => void
  actualBudget: number | undefined
}) {
  const season = dashboard.data
  const isDemo = useDemoFlag()
  /** `…` while a figure is on its way, `–` once it is known not to come. */
  const pending = dashboard.isError ? '–' : '…'

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={manager.name}
      side="right"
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

        {isDemo && (
          <BudgetSection
            squadValue={squad?.value}
            budget={budget}
            onEstimate={onEstimateBudget}
            actualBudget={actualBudget}
          />
        )}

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

function BudgetSection({
  squadValue,
  budget,
  onEstimate,
  actualBudget,
}: {
  squadValue: number | undefined
  budget: Pick<
    UseQueryResult<BudgetEstimate>,
    'data' | 'isError' | 'isFetching'
  >
  onEstimate: () => void
  actualBudget: number | undefined
}) {
  const estimate = budget.data
  // A budget in the red comes off the basis before the 33 % — the viewer's
  // real one where it is known, the estimate otherwise.
  const credit = debtAllowance(
    squadValue,
    actualBudget ?? estimate?.budget ?? 0,
  )

  return (
    <Section title="Budget">
      {actualBudget !== undefined && (
        <Row
          label="Budget"
          hint="dein Kontostand"
          value={money(actualBudget)}
          sign={actualBudget < 0 ? -1 : undefined}
        />
      )}
      {estimate !== undefined && (
        <>
          <Row
            label="Budget, geschätzt"
            hint={`seit ${date(estimate.since)}`}
            value={`≈ ${signed(estimate.budget)}`}
            sign={estimate.budget < 0 ? -1 : undefined}
          />
          <Row sub label="Startbudget" value={money(estimate.startingBudget)} />
          <Row
            sub
            label="Transfers"
            hint={`${String(estimate.transferCount)} seither`}
            value={moneyDelta(estimate.transfers)}
          />
          <Row
            sub
            label="Punkteprämie"
            hint={`${String(estimate.paidMatchdays)} Spieltage · 1.000 € je Punkt`}
            value={moneyDelta(estimate.points)}
          />
          <Row
            sub
            label="Login-Bonus"
            hint={`${String(estimate.bonusDays)} Tage, täglich angenommen`}
            value={moneyDelta(estimate.loginBonus)}
          />
          <Row
            sub
            label="Erfolge"
            hint="abgeleitet, ohne MVP & Co."
            value={moneyDelta(estimate.achievements)}
          />
        </>
      )}
      <Row
        label="Kreditrahmen"
        hint="33 % vom Marktwert"
        value={credit === undefined ? '…' : money(credit)}
      />
      {estimate !== undefined && credit !== undefined && (
        <Row
          label="Für Gebote verfügbar"
          hint="Budget + Kreditrahmen"
          value={`≈ ${signed(Math.max(0, estimate.budget + credit))}`}
        />
      )}
      {estimate === undefined && (
        <div className="flex flex-col gap-1.5 px-3 py-2.5">
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            isLoading={budget.isFetching}
            onClick={onEstimate}
          >
            {budget.isError ? 'Noch einmal versuchen' : 'Budget schätzen'}
          </Button>
          <p className="text-[0.6875rem] text-faint">
            {budget.isError
              ? 'Die Schätzung ist nicht durchgekommen.'
              : 'Rechnet Startbudget, Transfers, Punkte, Login-Bonus und Erfolge seit dem letzten Reset nach.'}
          </p>
        </div>
      )}
    </Section>
  )
}

function signed(value: number): string {
  return value < 0 ? `−${money(Math.abs(value))}` : money(value)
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
  sub = false,
}: {
  label: string
  hint?: string
  value: string
  /** A gain or a loss: colours the value by which. */
  sign?: number
  sub?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 px-3',
        sub ? 'py-1.5 pl-6' : 'py-2.5',
      )}
    >
      <dt className="min-w-0">
        <span
          className={cn(
            'block truncate text-sm',
            sub ? 'text-muted' : 'text-ink',
          )}
        >
          {label}
        </span>
        {hint !== undefined && (
          <span className="nums block truncate text-[0.6875rem] text-faint">
            {hint}
          </span>
        )}
      </dt>
      <dd
        className={cn(
          'nums shrink-0 text-sm',
          sub ? 'font-normal' : 'font-semibold',
          sign === undefined || sign === 0
            ? sub
              ? 'text-muted'
              : 'text-ink'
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
