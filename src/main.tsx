import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from '@/App'
import '@/index.css'
import { reloadForChunkError } from '@/lib/chunkReload'

/**
 * No context menu on images.
 *
 * A long press on a player portrait is a tap that went slightly long, not a
 * request to save the picture — but Android Chrome answers it with a "download
 * image / copy image" sheet, and a right-click does the same on desktop. CSS
 * can suppress Safari's callout and the drag ghost (see `index.css`) but has
 * no say over the menu, so it is cancelled here. Everything else — text,
 * links, the page itself — keeps its menu.
 */
document.addEventListener('contextmenu', (event) => {
  if (event.target instanceof HTMLImageElement) event.preventDefault()
})

/**
 * Vite announces a chunk it could not load — after a deploy removed it — with
 * this event, before the failed import reaches React. Reloading here picks up
 * the new build without the error screen ever showing; see `chunkReload.ts`.
 */
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForChunkError()) event.preventDefault()
})

/**
 * Dev only: the [time machine](./dev/timeMachine/index.ts) wraps the API
 * client before anything can send a request, so it is awaited before the
 * first render. The `import.meta.env.DEV` literal folds the whole branch — and
 * with it the dynamic import — out of a production build.
 */
async function prepare(): Promise<void> {
  if (import.meta.env.DEV) {
    const { installTimeMachine } = await import('@/dev/timeMachine')
    await installTimeMachine()
  }
}

void prepare().then(() => {
  const container = document.getElementById('root')
  if (container === null) {
    throw new Error('Root element #root is missing from index.html.')
  }

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
