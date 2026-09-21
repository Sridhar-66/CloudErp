'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useUser } from '@/lib/hooks/useUser'
import type { Role } from '@/lib/types/database.types'

interface NavItem {
  label: string
  href: string
  icon: string
  roles: Role[]
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard',    href: '/dashboard',   icon: '📊', roles: ['super_admin', 'principal', 'faculty', 'student'] },
  { label: 'Admissions',   href: '/admissions',  icon: '📋', roles: ['principal', 'super_admin'] },
  { label: 'Fees',         href: '/fees',        icon: '💳', roles: ['principal', 'super_admin', 'student'] },
  { label: 'Attendance',   href: '/attendance',  icon: '📅', roles: ['principal', 'faculty', 'student'] },
  { label: 'Exams',        href: '/exams',       icon: '📝', roles: ['principal', 'faculty', 'student'] },
  { label: 'Timetable',   href: '/timetable',   icon: '⏰', roles: ['principal', 'faculty', 'student'] },
  { label: 'Library',     href: '/library',     icon: '📚', roles: ['principal', 'super_admin', 'student'] },
  { label: 'Hostel',       href: '/hostel',      icon: '🏢', roles: ['principal', 'super_admin', 'student'] },
  { label: 'Transport',   href: '/transport',   icon: '🚌', roles: ['principal', 'super_admin', 'student'] },
  { label: 'HR & Payroll', href: '/hr-payroll', icon: '💼', roles: ['principal', 'super_admin', 'faculty'] },
  { label: 'Placements',  href: '/placements',  icon: '🎯', roles: ['principal', 'super_admin', 'student'] },
  { label: 'Notices',     href: '/notices',     icon: '📢', roles: ['principal', 'faculty', 'student'] },
  { label: 'Users',        href: '/users',       icon: '👥', roles: ['super_admin'] },
]

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'IT Administrator',
  principal: 'Principal',
  faculty: 'Faculty',
  student: 'Student',
}

export default function Sidebar() {
  const pathname = usePathname()
  const { user, profile, role, signOut } = useUser()

  const visibleItems = role
    ? NAV_ITEMS.filter(item => item.roles.includes(role))
    : []

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'U'

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-icon">🎓</div>
        <div className="sidebar-brand-text">
          <span className="sidebar-brand-wordmark">College ERP</span>
          <span className="sidebar-brand-sub">Academic Cloud</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="sidebar-nav-section-label">Main Navigation</div>
        {visibleItems.map(item => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-nav-item${isActive ? ' active' : ''}`}
            >
              <span className="sidebar-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user-card">
          <div className="sidebar-avatar">{userInitial}</div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name" title={user?.email ?? ''}>
              {user?.email?.split('@')[0] ?? 'User'}
            </div>
            <div className="sidebar-user-role">
              {role ? ROLE_LABELS[role] : 'Guest'}
            </div>
          </div>
        </div>
        <button
          id="sidebar-logout"
          className="btn btn-secondary btn-sm"
          onClick={signOut}
          style={{
            width: '100%',
            justifyContent: 'center',
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
            borderColor: 'rgba(255, 255, 255, 0.15)',
            color: '#e2e8f0',
          }}
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
