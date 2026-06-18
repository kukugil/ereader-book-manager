"use client"

import { useState, useEffect } from "react"
import { Toaster } from "sonner"
import { Header } from "@/components/header"
import { UploadTab } from "@/components/upload-tab"
import { BookListTab } from "@/components/book-list-tab"
import { SetupGuide } from "@/components/setup-guide"
import { FirmwareUpdate } from "@/components/firmware-update"
import { SNProvider, useSN } from "@/hooks/sn-context"
import { I18nProvider, useT } from "@/lib/i18n"

function HomeContent() {
  const { isNewSN, deviceSN, isValidSN, snExists, dismissNewSN } = useSN()
  const [activeTab, setActiveTab] = useState<"upload" | "list">("upload")
  const [refreshKey, setRefreshKey] = useState(0)
  const [isIntl, setIsIntl] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [isFirmwareAction, setIsFirmwareAction] = useState(false)
  const t = useT()

  const [firmwareAvailable, setFirmwareAvailable] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const h = window.location.hostname
    setIsIntl(h === "43.135.183.44" || h.startsWith("us."))
    const params = new URLSearchParams(window.location.search)
    if (params.get("action") === "firmware") {
      setIsFirmwareAction(true)
    }
  }, [])

  // Check for available firmware only when device confirmed to exist
  useEffect(() => {
    if (!deviceSN || !isValidSN || !snExists) { setFirmwareAvailable(false); return }
    fetch(`/api/v1/devices/${encodeURIComponent(deviceSN)}/firmware`)
      .then(r => r.ok ? r.json() : null)
      .then(d => setFirmwareAvailable(!!d?.latest))
      .catch(() => setFirmwareAvailable(false))
  }, [deviceSN, isValidSN, snExists, refreshKey])

  // Firmware update QR scan — highest priority
  if (isFirmwareAction && deviceSN) {
    return (
      <main className="min-h-screen bg-background flex items-start justify-center px-4 py-8 sm:px-10 sm:py-20">
        <FirmwareUpdate sn={deviceSN} />
      </main>
    )
  }

  // Show setup guide for first-time QR scan or when help button clicked
  if (showGuide || (isNewSN && deviceSN)) {
    return (
      <main className="min-h-screen bg-background flex items-start justify-center px-4 py-8 sm:px-10 sm:py-20">
        <SetupGuide
          sn={deviceSN || ""}
          onComplete={() => { dismissNewSN(); setShowGuide(false) }}
        />
      </main>
    )
  }

  return (
    <>
      <Toaster
        position="bottom-center"
        gap={8}
        style={{ bottom: '40vh' }}
        toastOptions={{
          style: {
            background: 'var(--card)',
            color: 'var(--foreground)',
            border: '1px solid var(--border)',
            borderRadius: 0,
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '14px',
            padding: '14px 18px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          },
          duration: 2000,
        }}
      />
    <main className="min-h-screen bg-background">
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 py-3 sm:py-8 scanlines">
        <Header onShowGuide={() => setShowGuide(true)} />

        <div className="flex gap-0 mb-4 sm:mb-8 border-b-2 border-border">
          <button onClick={() => setActiveTab("upload")}
            className={`flex-1 px-3 sm:px-6 py-3 sm:py-2.5 text-sm sm:text-base font-medium tracking-wide transition-all touch-manipulation
              ${activeTab === "upload" ? "bg-primary text-primary-foreground pixel-button" : "bg-secondary text-muted-foreground hover:text-foreground active:bg-secondary/70"}`}>
            {t("uploadTab")}
          </button>
          <button onClick={() => setActiveTab("list")}
            className={`flex-1 px-3 sm:px-6 py-3 sm:py-2.5 text-sm sm:text-base font-medium tracking-wide transition-all touch-manipulation
              ${activeTab === "list" ? "bg-primary text-primary-foreground pixel-button" : "bg-secondary text-muted-foreground hover:text-foreground active:bg-secondary/70"}`}>
            {t("bookListTab")}
          </button>
        </div>

        {/* Firmware update banner — only shows when firmware available */}
        {firmwareAvailable && deviceSN && (
          <div className="mb-4 sm:mb-6 px-4 py-3 bg-accent/10 border border-accent/30 rounded-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg flex-shrink-0">📡</span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">固件更新可用</p>
                <p className="text-xs text-muted-foreground truncate">设备有新的波形固件可以更新</p>
              </div>
            </div>
            <button
              onClick={() => setIsFirmwareAction(true)}
              className="flex-shrink-0 px-4 py-2 text-xs font-semibold bg-accent text-white rounded-sm hover:opacity-90 transition-opacity"
            >
              更新
            </button>
          </div>
        )}

        <div className="min-h-[60vh] sm:min-h-[500px]">
          {activeTab === "upload" ? (
            <UploadTab onUploadComplete={() => setRefreshKey(k => k + 1)} />
          ) : (
            <BookListTab key={refreshKey} onGoUpload={() => setActiveTab("upload")} />
          )}
        </div>

        <footer className="mt-8 sm:mt-12 pt-4 sm:pt-6 border-t border-border text-center">
          <p className="text-muted-foreground text-xs sm:text-sm">PIXEL READER v1.0</p>
          {!isIntl && (
          <p className="text-muted-foreground text-[10px] sm:text-xs mt-1">
            <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
              {t("icp")}
            </a>
          </p>
          )}
        </footer>
      </div>
    </main>
    </>
  )
}

export default function Home() {
  return (
    <I18nProvider>
      <SNProvider>
        <HomeContent />
      </SNProvider>
    </I18nProvider>
  )
}
