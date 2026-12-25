import type { ReactNode } from 'react'

/** The one page title of the site: same size, same left edge, same spacing on every page inside `.page-shell`. */
export function PageHeader({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-title-1 text-fg">{title}</h1>
        {description && <p className="mt-2 text-sm leading-6 text-fg-secondary sm:text-base">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  )
}
