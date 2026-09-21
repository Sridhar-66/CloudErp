import React from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  icon?: string
  accent?: 'blue' | 'indigo' | 'emerald' | 'orange' | 'rose' | 'teal' | 'sky' | 'violet' | 'amber' | 'fuchsia' | 'cyan' | 'yellow' | 'slate'
  action?: React.ReactNode
}

const ACCENT_STYLES: Record<string, { bg: string; text: string }> = {
  blue:    { bg: 'var(--chip-blue-bg)',    text: 'var(--chip-blue-text)' },
  indigo:  { bg: 'var(--chip-indigo-bg)',  text: 'var(--chip-indigo-text)' },
  emerald: { bg: 'var(--chip-emerald-bg)', text: 'var(--chip-emerald-text)' },
  orange:  { bg: 'var(--chip-orange-bg)',  text: 'var(--chip-orange-text)' },
  rose:    { bg: 'var(--chip-rose-bg)',    text: 'var(--chip-rose-text)' },
  teal:    { bg: 'var(--chip-teal-bg)',    text: 'var(--chip-teal-text)' },
  sky:     { bg: 'var(--chip-sky-bg)',     text: 'var(--chip-sky-text)' },
  violet:  { bg: 'var(--chip-violet-bg)',  text: 'var(--chip-violet-text)' },
  amber:   { bg: 'var(--chip-amber-bg)',   text: 'var(--chip-amber-text)' },
  fuchsia: { bg: 'var(--chip-fuchsia-bg)', text: 'var(--chip-fuchsia-text)' },
  cyan:    { bg: 'var(--chip-cyan-bg)',    text: 'var(--chip-cyan-text)' },
  yellow:  { bg: 'var(--chip-yellow-bg)',  text: 'var(--chip-yellow-text)' },
  slate:   { bg: 'var(--chip-slate-bg)',   text: 'var(--chip-slate-text)' },
}

export default function PageHeader({ title, subtitle, icon, accent = 'blue', action }: PageHeaderProps) {
  const accentStyle = ACCENT_STYLES[accent] || ACCENT_STYLES.blue

  return (
    <div className="page-header">
      <div className="page-header-inner">
        <div className="page-header-main">
          {icon && (
            <div
              className="page-header-chip"
              style={{ background: accentStyle.bg, color: accentStyle.text }}
            >
              {icon}
            </div>
          )}
          <div>
            <h1 className="page-title">{title}</h1>
            {subtitle && <p className="page-subtitle">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="page-header-actions">{action}</div>}
      </div>
    </div>
  )
}
