import { Check, Copy } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/Button'
import { buildBookmarklet } from '@/lib/tokenLogin/bookmarklet'
import { buildOpenUrl } from '@/lib/tokenLogin/link'

type Copied = 'idle' | 'copied' | 'selected'

type Device = 'computer' | 'android' | 'iphone'

const DEVICES: { id: Device; label: string }[] = [
  { id: 'computer', label: 'Computer' },
  { id: 'android', label: 'Android' },
  { id: 'iphone', label: 'iPhone' },
]

/**
 * How to sign in with a Kickbase account that has Apple or Google sign-in and
 * so no password: a bookmarklet, run on play.kickbase.com, carries the token
 * over. Static — no request, no state but "copied" and the device switch.
 * See docs/pages/token-login.md.
 *
 * The code is shown to copy, never as an `<a href="javascript:…">`: React
 * refuses such URLs, and a link to drag to the bookmarks bar does not exist on
 * a phone anyway.
 */
export function TokenLoginPage() {
  const bookmarklet = useMemo(
    () =>
      buildBookmarklet(
        buildOpenUrl({
          origin: window.location.origin,
          base: import.meta.env.BASE_URL,
        }),
      ),
    [],
  )
  const codeRef = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState<Copied>('idle')
  const [device, setDevice] = useState<Device>('computer')

  const selectCode = () => {
    const code = codeRef.current
    const selection = window.getSelection()
    if (code === null || selection === null) return
    selection.selectAllChildren(code)
  }

  const copy = async () => {
    try {
      // Missing outside a secure context, and on some old browsers.
      if (typeof navigator.clipboard?.writeText !== 'function') {
        throw new Error('no clipboard')
      }
      await navigator.clipboard.writeText(bookmarklet)
      setCopied('copied')
    } catch {
      selectCode()
      setCopied('selected')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-ink">
            lit<span className="text-accent">base</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted">Über Kickbase anmelden</p>
        </div>

        <p className="text-sm leading-relaxed text-muted">
          Für Kickbase-Konten mit Apple- oder Google-Anmeldung: Sie haben kein
          Passwort für die normale Anmeldung. Ein Lesezeichen holt deine
          Anmeldung stattdessen von play.kickbase.com.
        </p>

        <Section title="Der Code">
          <div
            className="no-scrollbar touch-pan-x touch-pinch-zoom overflow-x-auto overscroll-x-contain rounded-xl border border-line bg-surface px-3 py-2.5"
            onClick={selectCode}
          >
            <code
              ref={codeRef}
              data-testid="bookmarklet"
              className="font-mono text-xs whitespace-nowrap text-ink select-all"
            >
              {bookmarklet}
            </code>
          </div>
          <Button
            variant="secondary"
            fullWidth
            className="mt-2"
            leadingIcon={
              copied === 'copied' ? <Check size={16} /> : <Copy size={16} />
            }
            onClick={() => {
              void copy()
            }}
          >
            {copied === 'copied' ? 'Kopiert' : 'Kopieren'}
          </Button>
          {copied === 'selected' && (
            <p role="status" className="mt-2 text-xs text-warning">
              Text markiert — bitte kopieren.
            </p>
          )}
        </Section>

        <Section title="Einmal: das Lesezeichen anlegen">
          <div
            role="tablist"
            aria-label="Gerät"
            className="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1"
          >
            {DEVICES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={device === id}
                onClick={() => {
                  setDevice(id)
                }}
                className={
                  device === id
                    ? 'h-9 rounded-lg bg-surface-2 text-sm font-semibold text-ink'
                    : 'h-9 rounded-lg text-sm text-muted hover:text-ink'
                }
              >
                {label}
              </button>
            ))}
          </div>
          <Steps>
            {device === 'computer' && (
              <>
                <li>Ein beliebiges Lesezeichen anlegen.</li>
                <li>
                  Das Lesezeichen bearbeiten und <Name /> nennen.
                </li>
                <li>Die Adresse durch den kopierten Code ersetzen.</li>
              </>
            )}
            {device === 'android' && (
              <>
                <li>
                  In Chrome eine beliebige Seite als Lesezeichen speichern.
                </li>
                <li>
                  <em>Lesezeichen</em> öffnen, das neue bearbeiten und <Name />{' '}
                  nennen.
                </li>
                <li>Als URL den kopierten Code einfügen.</li>
              </>
            )}
            {device === 'iphone' && (
              <>
                <li>
                  In Safari eine beliebige Seite als Lesezeichen hinzufügen.
                </li>
                <li>
                  In der Lesezeichenliste auf <em>Bearbeiten</em> tippen, das
                  neue öffnen und <Name /> nennen.
                </li>
                <li>Als Adresse den kopierten Code einfügen.</li>
              </>
            )}
          </Steps>
        </Section>

        <Section title="Jedes Mal: anmelden">
          <Steps>
            <li>
              <a
                href="https://play.kickbase.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                play.kickbase.com
              </a>{' '}
              öffnen und dort anmelden.
            </li>
            <li>
              Das Lesezeichen{' '}
              <strong className="text-ink">auf dieser Seite</strong> starten:{' '}
              {device === 'computer' && <>anklicken.</>}
              {device === 'android' && (
                <>
                  <Name /> in die Adressleiste tippen und den
                  Lesezeichen-Vorschlag antippen. Aus der Lesezeichenliste
                  geöffnet, läuft es nicht auf der aktuellen Seite.
                </>
              )}
              {device === 'iphone' && <>in der Lesezeichenliste antippen.</>}
            </li>
            <li>litbase öffnet sich, angemeldet.</li>
          </Steps>
        </Section>

        <Section title="Gut zu wissen">
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
            <li>
              Die Anmeldung hält etwa 7 Tage, so lange wie Kickbases Token.
              Danach das Lesezeichen noch einmal starten — litbase speichert so
              kein Passwort und kann die Anmeldung nicht verlängern.
            </li>
            <li>
              Das Token ist für diese Tage der Schlüssel zu deinem Konto: Den
              Link, den das Lesezeichen öffnet, nicht weitergeben. Der Code
              selbst funktioniert nur auf play.kickbase.com.
            </li>
          </ul>
        </Section>

        <p className="mt-8 text-center text-sm text-muted">
          <Link
            to="/login"
            className="font-semibold text-accent underline-offset-4 hover:underline"
          >
            Zurück zur Anmeldung
          </Link>
        </p>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-2.5 text-sm font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
      {children}
    </ol>
  )
}

/** The bookmark's name, which the Android step types into the address bar. */
function Name() {
  return (
    <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs text-ink">
      litbase
    </code>
  )
}
