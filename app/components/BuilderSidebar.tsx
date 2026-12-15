"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MAIN_NAV } from '@/lib/nav-config';

interface BuilderSidebarProps {
  onProjectsClick: () => void;
  projectCount: number;
  projectsOpen: boolean;
}

export default function BuilderSidebar({
  onProjectsClick,
  projectCount,
  projectsOpen,
}: BuilderSidebarProps) {
  const pathname = usePathname();
  const items = MAIN_NAV.filter(
    (n) =>
      n.href !== '/dashboard' && n.href !== '/dashboard/settings' && n.href !== '/projects'
  );

  const itemClass = (active: boolean) =>
    `w-[58px] py-1.5 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-all ${
      active
        ? 'bg-[var(--copper-primary)]/15 text-[var(--copper-melt)] ring-1 ring-[var(--copper-primary)]/35'
        : 'text-nisk-muted hover:text-[var(--foreground)] hover:bg-[var(--surface-elevated)]'
    }`;

  return (
    <aside
      aria-label="Workspace navigation"
      className="w-[68px] shrink-0 flex flex-col items-center py-3 gap-1 border-r border-[var(--copper-primary)]/20 bg-nisk-card"
    >
      {items.map((item) => {
        const active =
          item.href === '/builder' ? pathname === '/builder' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.label}
            aria-current={active ? 'page' : undefined}
            className={itemClass(active)}
          >
            <span className="text-lg leading-none" aria-hidden>
              {item.icon}
            </span>
            <span className="text-[10px] leading-tight font-medium">{item.label}</span>
          </Link>
        );
      })}

      <div className="w-8 border-t border-nisk my-2" />

      <button
        type="button"
        onClick={onProjectsClick}
        title="Projects"
        aria-pressed={projectsOpen}
        className={`relative ${itemClass(projectsOpen)}`}
      >
        <span className="text-lg leading-none" aria-hidden>
          📁
        </span>
        <span className="text-[10px] leading-tight font-medium">Projects</span>
        {projectCount > 0 && (
          <span className="absolute top-0 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--copper-primary)] text-[#fff7ea] text-[9px] font-bold flex items-center justify-center">
            {projectCount > 9 ? '9+' : projectCount}
          </span>
        )}
      </button>

      <div className="flex-1" />

      <Link
        href="/dashboard/settings"
        title="Settings"
        aria-current={pathname.startsWith('/dashboard/settings') ? 'page' : undefined}
        className={itemClass(pathname.startsWith('/dashboard/settings'))}
      >
        <span className="text-lg leading-none" aria-hidden>
          ⚙️
        </span>
        <span className="text-[10px] leading-tight font-medium">Settings</span>
      </Link>
    </aside>
  );
}
