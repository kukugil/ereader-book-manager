"use client"

interface NavItem {
  label: string
  icon: string
  active: boolean
  disabled?: boolean
}

interface AdminSidebarProps {
  active: string
  onNav: (key: string) => void
  onLogout: () => void
}

export function AdminSidebar({ active, onNav, onLogout }: AdminSidebarProps) {
  const items: NavItem[] = [
    { label: "固件管理", icon: "📦", active: active === "firmware" },
    { label: "设备列表", icon: "📋", active: active === "devices", disabled: true },
  ]

  return (
    <aside className="w-56 flex-shrink-0 border-r border-border bg-card min-h-screen flex flex-col">
      <div className="px-5 py-5 border-b border-border">
        <h2 className="text-sm font-semibold text-foreground tracking-wide">管理后台</h2>
        <p className="text-[11px] text-muted-foreground mt-0.5">E-Reader Admin</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => (
          <button
            key={item.label}
            onClick={() => !item.disabled && onNav(item.label === "固件管理" ? "firmware" : "devices")}
            disabled={item.disabled}
            className={`w-full text-left px-4 py-2.5 text-sm rounded-sm transition-colors flex items-center gap-3
              ${item.active
                ? "bg-primary/10 text-primary font-medium"
                : item.disabled
                  ? "text-muted-foreground/50 cursor-not-allowed"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              }`}
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
            {item.disabled && (
              <span className="ml-auto text-[10px] text-muted-foreground/50">即将推出</span>
            )}
          </button>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-border">
        <button
          onClick={onLogout}
          className="w-full text-left px-4 py-2.5 text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/5 rounded-sm transition-colors"
        >
          ← 退出登录
        </button>
      </div>
    </aside>
  )
}
