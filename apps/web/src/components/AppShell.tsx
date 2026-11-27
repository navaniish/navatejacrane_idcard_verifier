"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  UserPlus,
  UsersRound,
  Zap,
} from "lucide-react";
import type { AuthUser } from "@navateja/api-contract";

interface AppShellProps {
  user: AuthUser;
  children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { href: "/drivers", label: "Driver QR Cards", icon: UsersRound, show: true },
    { href: "/designer", label: "Card Studio", icon: QrCode, show: true },
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { href: "/audit-logs", label: "Audit Log", icon: FileCheck2, show: true },
    { href: "/settings", label: "Settings", icon: Settings, show: true },
  ];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", background: "#FFFFFF" }}>
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="brand-accent-bar" aria-hidden="true" />
        <div className="container header-inner">
          <Link href="/drivers" className="brand-link" aria-label="NAVATEJA CRANES QR Portal">
            <img
              src="/brand/navateja-horizontal-cutout@3x.png"
              alt="NavaTeja Cranes"
              className="brand-logo-cutout"
            />
            <span className="brand-badge-pill">
              <Zap size={11} color="#0B4A6F" aria-hidden="true" />
              QR PORTAL
            </span>
          </Link>

          <nav aria-label="Primary" className="header-nav-wrap">
            <ul className="nav-links desktop-nav">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href === "/drivers" && pathname.startsWith("/drivers/") && pathname !== "/drivers/new");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="nav-link"
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link
              href="/drivers/new"
              className="btn topbar-generate-btn"
            >
              <QrCode size={15} aria-hidden="true" />
              <span>Generate Driver QR</span>
            </Link>

            <button
              type="button"
              className="btn btn-secondary btn-sm mobile-menu-btn"
              popoverTarget="mobile-nav-menu"
              popoverTargetAction="toggle"
              aria-controls="mobile-nav-menu"
              aria-label="Toggle navigation menu"
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <div id="mobile-nav-menu" className="mobile-popover-menu" popover="auto">
              <div
                style={{
                  padding: "0.5rem 0.65rem 0.75rem",
                  marginBottom: "0.5rem",
                  borderBottom: "1px solid #E5E7EB",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.25rem",
                }}
              >
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1F2937" }}>
                  {user.fullName}
                </span>
                <span style={{ fontSize: "0.78rem", color: "#4B5563" }}>{user.email}</span>
                <span
                  style={{
                    alignSelf: "flex-start",
                    marginTop: "0.2rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    background: "#EFF6FF",
                    border: "1px solid #BFDBFE",
                    borderRadius: "9999px",
                    padding: "0.15rem 0.55rem",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: "#0B4A6F",
                  }}
                >
                  <ShieldCheck size={12} aria-hidden="true" />
                  <span>{user.role}</span>
                </span>
              </div>

              <ul>
                <li style={{ marginBottom: "0.4rem" }}>
                  <Link
                    href="/drivers/new"
                    className="btn btn-primary"
                    style={{
                      width: "100%",
                      justifyContent: "center",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <QrCode size={16} aria-hidden="true" />
                    <span>Generate Driver QR</span>
                  </Link>
                </li>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href === "/drivers" && pathname.startsWith("/drivers/") && pathname !== "/drivers/new");
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="nav-link"
                        style={{ width: "100%" }}
                        aria-current={active ? "page" : undefined}
                      >
                        <Icon size={16} aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div style={{ marginTop: "0.65rem", paddingTop: "0.65rem", borderTop: "1px solid #E5E7EB" }}>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-secondary"
                  style={{ width: "100%" }}
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>

            <div className="desktop-account-controls">
              <span
                title={user.email}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.3rem",
                  background: "#F9FAFB",
                  border: "1px solid #E5E7EB",
                  borderRadius: "9999px",
                  padding: "0.25rem 0.65rem",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "#1F2937",
                }}
              >
                <ShieldCheck size={14} color="#0B4A6F" aria-hidden="true" />
                <span>{user.role}</span>
              </span>

              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-secondary btn-sm"
                aria-label="Sign out"
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="container" style={{ flex: 1, paddingBlock: "1.25rem" }}>
        {children}
      </main>

      <footer
        style={{
          borderTop: "1px solid #E5E7EB",
          background: "#FFFFFF",
          paddingBlock: "1rem",
          paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
          fontSize: "0.8rem",
          color: "#4B5563",
        }}
      >
        <div
          className="container"
          style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem" }}
        >
          <span>NAVATEJA CRANES &bull; EV Car Driver ID Verification System</span>
          <span>Work Location: SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)</span>
        </div>
      </footer>
    </div>
  );
}
