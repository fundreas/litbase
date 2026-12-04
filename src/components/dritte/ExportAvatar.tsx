import {
  ExportImagesContext,
  type ExportImages,
} from '@/components/dritte/exportImages'
import { cn } from '@/lib/cn'
import { initials as toInitials } from '@/lib/format'

/**
 * The two components of the
 * [export's own face handling](./exportImages.ts) — the provider that hands
 * the prefetched images down, and the avatar that draws one.
 */

export function ExportImagesProvider({
  images,
  children,
}: {
  images: ExportImages
  children: React.ReactNode
}) {
  return (
    <ExportImagesContext.Provider value={images}>
      {children}
    </ExportImagesContext.Provider>
  )
}

/**
 * A face in the exported card: the fetched image, or its initials. No network,
 * no `error` handler, no delay — whichever of the two it is was decided before
 * this rendered.
 */
export function ExportAvatar({
  src,
  name,
  size,
  square,
  images,
}: {
  src?: string
  name?: string
  size: number
  square: boolean
  images: ExportImages
}) {
  const data = src === undefined ? undefined : images.get(src)

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden align-middle',
        'bg-surface-2',
        square ? 'rounded-lg' : 'rounded-full',
      )}
      style={{ width: size, height: size }}
    >
      {data === undefined ? (
        <span
          className="leading-none font-semibold text-muted"
          style={{ fontSize: Math.max(10, Math.round(size * 0.38)) }}
        >
          {toInitials(name)}
        </span>
      ) : (
        <img
          src={data}
          alt=""
          width={size}
          height={size}
          className="h-full w-full object-cover"
        />
      )}
    </span>
  )
}
