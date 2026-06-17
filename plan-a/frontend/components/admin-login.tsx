// plan-a/frontend/components/admin-login.tsx
"use client"

import { useState } from "react"

interface AdminLoginProps {
  onLogin: () => void
}

export function AdminLogin({ onLogin }: AdminLoginProps) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) return
    setLoading(true)
    setError("")
    try {
      const resp = await fetch("/api/v1/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      if (resp.ok) {
        onLogin()
      } else {
        const body = await resp.json().catch(() => ({ error: "登录失败" }))
        setError(body.error || "登录失败")
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4 text-foreground">
            <rect x="24" y="16" width="16" height="4" fill="currentColor"/>
            <rect x="24" y="20" width="4" height="4" fill="currentColor"/>
            <rect x="36" y="20" width="4" height="4" fill="currentColor"/>
            <rect x="20" y="24" width="4" height="4" fill="currentColor"/>
            <rect x="40" y="24" width="4" height="4" fill="currentColor"/>
            <rect x="16" y="28" width="32" height="4" fill="currentColor"/>
            <rect x="16" y="32" width="4" height="8" fill="currentColor"/>
            <rect x="44" y="32" width="4" height="8" fill="currentColor"/>
            <rect x="20" y="40" width="24" height="4" fill="currentColor"/>
            <rect x="28" y="44" width="8" height="4" fill="currentColor"/>
          </svg>
          <h1 className="text-xl font-semibold text-foreground mb-1">管理后台</h1>
          <p className="text-sm text-muted-foreground">请输入管理员密码</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-sm p-6">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="管理员密码"
            autoFocus
            className="w-full px-4 py-3 text-sm bg-background border border-border rounded-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-4"
          />
          {error && (
            <p className="text-sm text-destructive mb-4">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading || !password}
            className="w-full py-3 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors disabled:opacity-50 pixel-button"
          >
            {loading ? "验证中…" : "登录"}
          </button>
        </form>
      </div>
    </div>
  )
}
