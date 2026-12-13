import type { ReactNode } from 'react'

interface SectionCoverProps {
  id: string
  title: string
  motif: 'arch' | 'mountain' | 'leaf'
  children: ReactNode
}

export function SectionCover({
  id,
  title,
  motif,
  children,
}: SectionCoverProps) {
  return (
    <header className="folio-cover section-cover" data-motif={motif}>
      <h1 id={id}>{title}</h1>
      <div className="section-subtitle">{children}</div>
    </header>
  )
}
