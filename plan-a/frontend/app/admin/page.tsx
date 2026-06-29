"use client"

import { useState, useEffect } from "react"
import { AdminLogin } from "@/components/admin-login"
import { AdminSidebar } from "@/components/admin-sidebar"
import { FirmwareManager } from "@/components/firmware-manager"
import { DeviceBookManager } from "@/components/device-book-manager"

export default function AdminPage() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null) // null = checking
  const [activeNav, setActiveNav] = useState("firmware")

  useEffect(() => {
    fetch("/api/v1/admin/check")
      .then(r => r.json())
      .then(d => setLoggedIn(d.loggedIn))
      .catch(() => setLoggedIn(false))
  }, [])

  const handleLogout = async () => {
    await fetch("/api/v1/admin/logout", { method: "POST" })
    setLoggedIn(false)
  }

  // Checking session…
  if (loggedIn === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-muted-foreground">验证中…</p>
      </div>
    )
  }

  // Not logged in
  if (!loggedIn) {
    return <AdminLogin onLogin={() => setLoggedIn(true)} />
  }

  // Logged in — show dashboard
  return (
    <div className="flex min-h-screen bg-background">
      <AdminSidebar active={activeNav} onNav={setActiveNav} onLogout={handleLogout} />
      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-3xl">
          {activeNav === "firmware" && <FirmwareManager />}
          {activeNav === "devices" && <DeviceBookManager />}
        </div>
      </main>
    </div>
  )
}
