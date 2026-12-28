import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ValueChart, type ValueRange } from '@/components/ui/ValueChart'

function colourOf(values: number[], range?: ValueRange): string | undefined {
  const html = renderToStaticMarkup(
    <ValueChart
      title="Test"
      isEmbedded
      range={range}
      points={values.map((value, index) => ({ value, label: String(index) }))}
    />,
  )
  return /stroke="var\(--color-(positive|negative)\)"/.exec(html)?.[1]
}

describe('ValueChart', () => {
  it('is red when it ends lower than it began, whatever happened between', () => {
    expect(colourOf([152, 293, 147])).toBe('negative')
    expect(colourOf([152, 120, 160])).toBe('positive')
  })

  it('counts a smaller number as a climb when first place is at the top', () => {
    const table = { top: 1, bottom: 10, grid: [] }
    expect(colourOf([7, 2], table)).toBe('positive')
    expect(colourOf([2, 7], table)).toBe('negative')
  })
})
