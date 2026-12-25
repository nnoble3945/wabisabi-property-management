'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import BrandWordmark from '@/components/BrandWordmark';
import { usePathname } from 'next/navigation';

export default function Sidebar({canManage=false}:{canManage?:boolean}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <aside className="sidebar" onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) {
        closeMenu();
        menuButton.current?.focus();
      }
    }}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="sidebar-header">
        <div className="brand">
          <Image className="brand-symbol" src="/icon.svg" width={38} height={38} alt="" unoptimized />
          <BrandWordmark />
        </div>
        <button ref={menuButton} className="sidebar-mobile-toggle" type="button"
          aria-controls="app-navigation" aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMenuOpen(!menuOpen)}>
          <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </div>
      <div className="sidebar-group">WORKSPACE</div>
      <nav id="app-navigation" className={'sidebar-nav' + (menuOpen ? ' is-open' : '')}
        aria-label="Primary navigation">
        <Link className={'sidebar-link' + (pathname === '/' ? ' active' : '')}
          href="/" aria-current={pathname === '/' ? 'page' : undefined} onClick={closeMenu}>
          <span className="sidebar-link-icon" aria-hidden="true">◫</span>
          <span>Portfolio Overview</span>
        </Link>
        <Link className={'sidebar-link' + (pathname.startsWith('/maintenance') ? ' active' : '')}
          href="/maintenance" aria-current={pathname.startsWith('/maintenance') ? 'page' : undefined} onClick={closeMenu}>
          <span className="sidebar-link-icon" aria-hidden="true">⌂</span>
          <span>Maintenance</span>
        </Link>
        <Link className={'sidebar-link' + (pathname === '/equipment' ? ' active' : '')}
          href="/equipment" aria-current={pathname === '/equipment' ? 'page' : undefined} onClick={closeMenu}>
          <span className="sidebar-link-icon" aria-hidden="true">⚒</span>
          <span>Equipment</span>
        </Link>
        <span className="sidebar-link disabled" aria-disabled="true">
          <span className="sidebar-link-icon" aria-hidden="true">↗</span><span>Financials <small>Planned</small></span>
        </span>
        <span className="sidebar-link disabled" aria-disabled="true">
          <span className="sidebar-link-icon" aria-hidden="true">▤</span><span>Documents <small>Planned</small></span>
        </span>
        {canManage && <Link className={'sidebar-link' + (pathname.startsWith('/settings/access') ? ' active' : '')}
          href="/settings/access" aria-current={pathname.startsWith('/settings/access') ? 'page' : undefined} onClick={closeMenu}>
          <span className="sidebar-link-icon" aria-hidden="true">⚙</span>
          <span>Users & access</span>
        </Link>}
        <Link className={'sidebar-link' + (pathname.startsWith('/account') ? ' active' : '')}
          href="/account" onClick={closeMenu}>
          <span className="sidebar-link-icon" aria-hidden="true">◉</span>
          <span>Account</span>
        </Link>
      </nav>
      <div className="sidebar-footer">PRIVATE PORTFOLIO<br/><span>Wabi Sabi Property Management</span></div>
    </aside>
  );
}
