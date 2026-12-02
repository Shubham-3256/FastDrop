import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useFastDropStore, type NavTab } from "../store/useFastDropStore";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof ArrowUpFromLine }[] = [
  { id: "send", label: "Send", icon: ArrowUpFromLine },
  { id: "receive", label: "Receive", icon: ArrowDownToLine },
  { id: "history", label: "History", icon: Clock },
  { id: "settings", label: "Settings", icon: Settings },
];

export function NavShell({ children }: { children: React.ReactNode }) {
  const activeTab = useFastDropStore((s) => s.activeTab);
  const setActiveTab = useFastDropStore((s) => s.setActiveTab);
  const resolvedTheme = useFastDropStore((s) => s.resolvedTheme);
  const settings = useFastDropStore((s) => s.settings);
  const updateSettings = useFastDropStore((s) => s.updateSettings);
  const deviceInfo = useFastDropStore((s) => s.deviceInfo);

  const handleToggleTheme = () => {
    if (!settings) return;
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    void updateSettings({ ...settings, theme: nextTheme });
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--background)] text-[var(--text-primary)] md:flex-row">
      {/* Desktop Left Sidebar (>= 768px) */}
      <aside
        aria-label="Primary Navigation"
        className="hidden w-[220px] shrink-0 flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-4 md:flex"
      >
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]">
                FastDrop
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                v2.0 Local P2P
              </div>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          {deviceInfo && (
            <div className="rounded-xl bg-[var(--surface-elevated)] px-3 py-2.5">
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {deviceInfo.alias}
              </div>
              <div className="truncate text-[11px] text-[var(--text-secondary)]">
                {deviceInfo.primaryIp
                  ? `${deviceInfo.primaryIp}:${deviceInfo.transferPort}`
                  : "Offline / Local"}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
          >
            <span>{resolvedTheme === "dark" ? "Dark Mode" : "Light Mode"}</span>
            {resolvedTheme === "dark" ? (
              <Moon className="h-4 w-4 text-[var(--accent)]" />
            ) : (
              <Sun className="h-4 w-4 text-[var(--warning)]" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Compact Top Header (< 768px) */}
        <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                FastDrop
              </div>
              <div className="truncate text-[11px] text-[var(--text-secondary)]">
                {deviceInfo?.alias ?? "Initializing..."}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle theme"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
          >
            {resolvedTheme === "dark" ? (
              <Moon className="h-4 w-4 text-[var(--accent)]" />
            ) : (
              <Sun className="h-4 w-4 text-[var(--warning)]" />
            )}
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-8 md:py-7">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="safe-bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 pt-1.5 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors ${
                isActive
                  ? "text-[var(--primary)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

