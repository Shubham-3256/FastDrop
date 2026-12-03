import { useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Settings2,
  Sun,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useFastDropStore, type NavTab } from "../store/useFastDropStore";
import { BrandSymbol, BrandWordmark } from "./ui/BrandMark";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof ArrowUpRight }[] = [
  { id: "send", label: "Send", icon: ArrowUpRight },
  { id: "receive", label: "Receive", icon: ArrowDownLeft },
  { id: "history", label: "History", icon: History },
  { id: "settings", label: "Settings", icon: Settings2 },
];

export function NavShell({
  children,
  transferBar,
}: {
  children: ReactNode;
  transferBar?: ReactNode;
}) {
  const activeTab = useFastDropStore((s) => s.activeTab);
  const setActiveTab = useFastDropStore((s) => s.setActiveTab);
  const resolvedTheme = useFastDropStore((s) => s.resolvedTheme);
  const settings = useFastDropStore((s) => s.settings);
  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);

  const [railExpanded, setRailExpanded] = useState(false);

  const isOnline = Boolean(deviceInfo?.primaryIp);

  const handleToggleTheme = () => {
    if (!settings) return;
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    void updateSettings({ ...settings, theme: nextTheme });
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--text-primary)] md:flex-row">
      {/* Desktop Left Navigation Rail (>= 768px) */}
      <aside
        aria-label="Primary Navigation"
        className={`hidden shrink-0 flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-200 md:flex ${
          railExpanded ? "w-[196px] px-3 py-4" : "w-[74px] px-2.5 py-4"
        }`}
      >
        <div className="flex flex-col gap-6">
          <div
            className={`flex items-center ${
              railExpanded ? "justify-between px-1.5" : "justify-center"
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab("send")}
              aria-label="fastdrop home"
              className="rounded-[9px] p-0.5 transition-transform duration-100 active:scale-[0.97]"
            >
              <BrandSymbol size={32} />
            </button>
            {railExpanded && (
              <span className="text-[13px] font-medium text-[var(--text-muted)]">v3.0</span>
            )}
          </div>

          <nav className="relative flex flex-col gap-1.5">
            <span
              aria-hidden="true"
              className="fd-nav-indicator-desktop"
              style={{
                transform: `translateY(${Math.max(0, NAV_ITEMS.findIndex((i) => i.id === activeTab)) * 54}px)`,
              }}
            />
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  title={item.label}
                  className={`group relative flex h-[48px] items-center rounded-[10px] transition-colors duration-150 ${
                    railExpanded
                      ? "justify-start gap-3 px-3"
                      : "flex-col justify-center gap-1 px-1 py-1.5"
                  } ${
                    isActive
                      ? "text-[#0A0A0A]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`relative z-10 h-5 w-5 shrink-0 transition-transform duration-150 group-active:scale-[0.93] ${
                      !isActive ? "group-hover:translate-x-[2px]" : ""
                    }`}
                    strokeWidth={1.75}
                  />
                  <span
                    className={`relative z-10 font-medium leading-none ${
                      railExpanded ? "text-[14px]" : "text-[11px]"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            className={`flex min-h-[42px] items-center rounded-[9px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] active:scale-[0.97] ${
              railExpanded ? "justify-between px-3" : "justify-center"
            }`}
          >
            {railExpanded && (
              <span className="text-[13px]">
                {resolvedTheme === "dark" ? "Dark" : "Light"}
              </span>
            )}
            {resolvedTheme === "dark" ? (
              <Moon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <Sun className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            aria-label={railExpanded ? "Collapse sidebar" : "Expand sidebar"}
            title={railExpanded ? "Collapse sidebar" : "Expand sidebar"}
            className={`hidden min-h-[38px] items-center rounded-[9px] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] lg:flex ${
              railExpanded ? "justify-between px-3" : "justify-center"
            }`}
          >
            {railExpanded && <span className="text-[12px]">Compact</span>}
            {railExpanded ? (
              <PanelLeftClose className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <PanelLeft className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Minimal Sticky Top Header */}
        <header className="safe-top shrink-0 border-b border-[var(--border)] bg-[var(--bg)] px-4 pb-3 md:flex md:h-16 md:items-center md:justify-between md:px-8 md:py-0">
          <div className="flex items-center justify-between gap-3 md:w-full">
            <div className="flex min-w-0 shrink-0 items-center gap-2.5 whitespace-nowrap">
              <BrandWordmark size="sm" />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[12px] text-[var(--text-secondary)] sm:h-auto sm:w-auto sm:max-w-[260px] sm:gap-2 sm:px-3 sm:py-1.5"
                title={deviceInfo?.alias ?? "Device"}
                aria-label={deviceInfo?.alias ?? "Device status"}
              >
                {isOnline ? (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                    aria-hidden="true"
                  />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
                )}
                <span className="hidden truncate font-medium text-[var(--text-primary)] sm:inline">
                  {deviceInfo?.alias ?? "This device"}
                </span>
                {isOnline && (
                  <Wifi className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] sm:inline" strokeWidth={1.75} />
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] active:scale-[0.97] md:hidden"
              >
                {resolvedTheme === "dark" ? (
                  <Moon className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Sun className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Independently Scrollable Workspace */}
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div className="mx-auto w-full max-w-4xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12">
            {transferBar}
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="safe-bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] px-2 pt-1.5 md:hidden"
      >
        <span
          aria-hidden="true"
          className="fd-nav-indicator-mobile"
          style={{
            transform: `translateX(${Math.max(0, NAV_ITEMS.findIndex((i) => i.id === activeTab)) * 100}%)`,
          }}
        >
          <span className="fd-nav-indicator-mobile-pill block" />
        </span>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`group relative flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[10px] py-1 text-[12px] font-medium transition-colors duration-150 ${
                isActive
                  ? "text-[#0A0A0A]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Icon
                className="relative z-10 h-5 w-5 transition-transform duration-150 group-active:scale-[0.93]"
                strokeWidth={1.75}
              />
              <span className="relative z-10 leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
