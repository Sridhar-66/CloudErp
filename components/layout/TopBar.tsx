'use client'

import { useUser } from '@/lib/hooks/useUser'

export default function TopBar() {
  const { user, role } = useUser()

  const roleLabel = role
    ? role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())
    : 'Portal'

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="topbar-title">Academic & Administrative System</span>
      </div>
      <div className="topbar-right">
        {role && (
          <span className="role-pill">
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary)' }} />
            {roleLabel}
          </span>
        )}
      </div>
    </header>
  )
}
