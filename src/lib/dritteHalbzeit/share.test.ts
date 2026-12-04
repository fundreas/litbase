import { describe, expect, it } from 'vitest'

import {
  chooseShareMethod,
  exportImageUrl,
  freezePage,
  pageImageSources,
  shareFileName,
  shareToast,
} from '@/lib/dritteHalbzeit/share'
import type { RankPage, StatPage } from '@/lib/dritteHalbzeit/types'
import { resolveCdnExportBaseUrl } from '@/lib/env'

const CDN = 'https://kickbase.b-cdn.net'
const EXPORT = 'https://proxy.example/kb-cdn'

function statPage(partial: Partial<StatPage> = {}): StatPage {
  return {
    id: 'anpfiff',
    shape: 'stat',
    title: 'Held und Depp',
    tone: 'grass',
    scope: 'me',
    group: 'opening',
    priority: 0,
    figure: { value: 182, format: 'points', animate: true },
    lines: [],
    ...partial,
  }
}

describe('shareFileName', () => {
  it('names the feature, the league, the matchday and the page', () => {
    expect(
      shareFileName({
        day: 11,
        leagueName: 'Sunday League',
        pageTitle: 'Held und Depp',
      }),
    ).toBe('dritte-halbzeit-sunday-league-11-spieltag-held-und-depp.png')
  })

  it('spells umlauts out rather than dropping them', () => {
    expect(
      shareFileName({
        day: 3,
        leagueName: 'Münster Straße',
        pageTitle: 'Lückenbüßer',
      }),
    ).toBe('dritte-halbzeit-muenster-strasse-3-spieltag-lueckenbuesser.png')
  })

  it('leaves the league out when there is none, and collapses punctuation', () => {
    expect(shareFileName({ day: 7, pageTitle: 'Was wäre, wenn …?' })).toBe(
      'dritte-halbzeit-7-spieltag-was-waere-wenn.png',
    )
  })
})

describe('exportImageUrl', () => {
  const bases = { cdnBaseUrl: CDN, cdnExportBaseUrl: EXPORT }

  it('rewrites an absolute CDN URL onto the proxy', () => {
    expect(exportImageUrl(`${CDN}/content/file/abc.png`, bases)).toBe(
      `${EXPORT}/content/file/abc.png`,
    )
  })

  it('resolves a CDN-relative path against the proxy', () => {
    expect(exportImageUrl('content/file/abc.png', bases)).toBe(
      `${EXPORT}/content/file/abc.png`,
    )
  })

  it('does not double the slash on a leading one', () => {
    expect(exportImageUrl('/user/42.jpeg', bases)).toBe(
      `${EXPORT}/user/42.jpeg`,
    )
  })

  it('leaves an absolute URL that is not the CDN alone', () => {
    expect(exportImageUrl('https://example.com/me.png', bases)).toBe(
      'https://example.com/me.png',
    )
  })

  it('is a no-op when the export base is the CDN itself', () => {
    expect(
      exportImageUrl('content/file/abc.png', {
        cdnBaseUrl: CDN,
        cdnExportBaseUrl: CDN,
      }),
    ).toBe(`${CDN}/content/file/abc.png`)
  })
})

describe('resolveCdnExportBaseUrl', () => {
  it('derives the sibling prefix from an API proxy URL', () => {
    expect(
      resolveCdnExportBaseUrl({
        apiBaseUrl: 'https://proxy.example/kb-api',
        cdnBaseUrl: CDN,
      }),
    ).toBe('https://proxy.example/kb-cdn')
  })

  it('derives it for the local proxy container too', () => {
    expect(
      resolveCdnExportBaseUrl({
        apiBaseUrl: 'http://localhost:3018/kb-api',
        cdnBaseUrl: CDN,
      }),
    ).toBe('http://localhost:3018/kb-cdn')
  })

  it('falls back to the CDN when the API is not behind the proxy', () => {
    expect(
      resolveCdnExportBaseUrl({
        apiBaseUrl: 'https://api.kickbase.com',
        cdnBaseUrl: CDN,
      }),
    ).toBe(CDN)
  })

  it('prefers an explicit value, trimmed', () => {
    expect(
      resolveCdnExportBaseUrl({
        explicit: 'https://images.example/kb-cdn/',
        apiBaseUrl: 'https://proxy.example/kb-api',
        cdnBaseUrl: CDN,
      }),
    ).toBe('https://images.example/kb-cdn')
  })

  it('treats an empty variable as unset', () => {
    expect(
      resolveCdnExportBaseUrl({
        explicit: '',
        apiBaseUrl: 'https://proxy.example/kb-api',
        cdnBaseUrl: CDN,
      }),
    ).toBe('https://proxy.example/kb-cdn')
  })
})

describe('pageImageSources', () => {
  it('collects a stat page’s one face', () => {
    expect(
      pageImageSources(
        statPage({ face: { name: 'Musiala', image: 'content/file/a.png' } }),
      ),
    ).toEqual(['content/file/a.png'])
  })

  it('names a repeated crest once', () => {
    const page: RankPage = {
      id: 'verein',
      shape: 'rank',
      title: 'Vereinsbrille',
      tone: 'night',
      scope: 'league',
      group: 'lineup',
      priority: 0,
      rows: [
        { id: '1', face: { name: 'A', image: 'crest.png' }, value: '3' },
        { id: '2', face: { name: 'B', image: 'crest.png' }, value: '2' },
        { id: '3', face: { name: 'C', image: 'other.png' }, value: '1' },
        { id: '4', face: { name: 'D' }, value: '0' },
      ],
    }
    expect(pageImageSources(page)).toEqual(['crest.png', 'other.png'])
  })

  it('is empty for a page with no faces', () => {
    expect(pageImageSources(statPage())).toEqual([])
  })
})

describe('freezePage', () => {
  it('turns a counting figure into a settled one', () => {
    const frozen = freezePage(statPage())
    expect(frozen.shape).toBe('stat')
    expect((frozen as StatPage).figure).toEqual({
      value: 182,
      format: 'points',
      animate: false,
    })
  })

  it('leaves a page with nothing to freeze identical', () => {
    const page = statPage({ figure: { value: 1, format: 'plain' } })
    expect(freezePage(page)).toBe(page)
  })
})

describe('chooseShareMethod', () => {
  it('prefers the native sheet', () => {
    expect(chooseShareMethod({ canShareFiles: true, canCopyImage: true })).toBe(
      'share',
    )
  })

  it('falls back to the clipboard', () => {
    expect(
      chooseShareMethod({ canShareFiles: false, canCopyImage: true }),
    ).toBe('clipboard')
  })

  it('falls back to a download when nothing else is open', () => {
    expect(
      chooseShareMethod({ canShareFiles: false, canCopyImage: false }),
    ).toBe('download')
  })
})

describe('shareToast', () => {
  it('says nothing about a share sheet, opened or cancelled', () => {
    expect(shareToast('shared')).toBeUndefined()
    expect(shareToast('cancelled')).toBeUndefined()
  })

  it('names the invisible outcomes', () => {
    expect(shareToast('copied')).toBe('Bild in die Zwischenablage kopiert')
    expect(shareToast('downloaded')).toBe('Bild gespeichert')
    expect(shareToast('failed')).toBe('Bild konnte nicht erstellt werden')
  })
})
