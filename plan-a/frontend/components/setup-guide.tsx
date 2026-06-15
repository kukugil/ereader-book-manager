"use client"

import { useState } from "react"

interface StepInfo {
  step: number
  title: string
  desc: string
  borderColor: string
  badgeBg: string
  badgeColor: string
  screenshots: string[]
}

const steps: StepInfo[] = [
  {
    step: 1,
    title: "开启蓝牙共享网络",
    desc: "手机设置中搜索「蓝牙共享网络」并开启",
    borderColor: "var(--success)",
    badgeBg: "#e6f0e8",
    badgeColor: "var(--success)",
    screenshots: ["/guide/android-bluetooth-network.jpg"],
  },
  {
    step: 2,
    title: "蓝牙配对",
    desc: "手机设置 → 蓝牙，找到 E6S 阅读器并配对",
    borderColor: "var(--accent)",
    badgeBg: "#faf0e8",
    badgeColor: "var(--accent)",
    screenshots: ["/guide/android-bluetooth-list.jpg"],
  },
  {
    step: 3,
    title: "推送传书",
    desc: "勾选书籍点击推送，阅读器点同步即可下载",
    borderColor: "var(--primary)",
    badgeBg: "#e8ecf0",
    badgeColor: "var(--primary)",
    screenshots: [
      "/guide/android-sync-1.jpg",
      "/guide/android-sync-2.jpg",
      "/guide/微信图片_2026-06-11_155957_562.png",
    ],
  },
]

function FullView({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(0,0,0,0.85)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <img
        src={src}
        alt={alt}
        onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        style={{ maxHeight: "80vh", maxWidth: "92vw", objectFit: "contain" }}
      />
      <button
        onClick={onClose}
        style={{
          position: "absolute", top: 16, right: 16, width: 32, height: 32,
          background: "rgba(255,255,255,0.2)", border: "none", color: "#fff",
          fontSize: 18, cursor: "pointer",
        }}
      >
        ✕
      </button>
    </div>
  )
}

function PreviewPanel({
  screenshots,
  activeIndex,
  onIndexChange,
  borderColor,
}: {
  screenshots: string[]
  activeIndex: number
  onIndexChange: (i: number) => void
  borderColor: string
}) {
  const currentSrc = screenshots[activeIndex] || screenshots[0]
  const hasMultiple = screenshots.length > 1

  return (
    <div className="px-5 py-6">
      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">
        📱 操作示意图
      </div>

      {/* Preview image */}
      <a
        href={currentSrc}
        target="_blank"
        rel="noopener noreferrer"
        className="block bg-secondary border border-border rounded-sm overflow-hidden mb-3"
      >
        <img
          src={currentSrc}
          alt="操作示意图"
          className="w-full h-auto object-contain"
          style={{ maxHeight: "340px" }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        />
      </a>

      {/* Dot indicators */}
      {hasMultiple && (
        <div className="flex justify-center gap-1.5 mb-3">
          {screenshots.map((_, i) => (
            <button
              key={i}
              onClick={() => onIndexChange(i)}
              className="w-2 h-2 rounded-full border-none cursor-pointer transition-colors"
              style={{
                background: i === activeIndex ? borderColor : "var(--border)",
              }}
              aria-label={`查看第${i + 1}张图`}
            />
          ))}
        </div>
      )}

      <p className="text-[10px] text-muted-foreground text-center leading-relaxed">
        点击左侧步骤卡片切换示意图，点击图片放大查看
      </p>
    </div>
  )
}

interface SetupGuideProps {
  sn: string
  onComplete: () => void
}

export function SetupGuide({ sn, onComplete }: SetupGuideProps) {
  const [activeStep, setActiveStep] = useState(1)
  const [previewIndex, setPreviewIndex] = useState(0)
  const [fullView, setFullView] = useState<string | null>(null)

  const currentStep = steps.find((s) => s.step === activeStep) || steps[0]

  const handleStepClick = (step: number) => {
    setActiveStep(step)
    setPreviewIndex(0)
  }

  const allScreenshots = steps.flatMap((s) => s.screenshots)

  return (
    <section className="w-full max-w-4xl bg-card border border-border rounded-lg overflow-hidden">
      {/* ============ Header ============ */}
      <div className="px-6 py-5 sm:px-8 sm:py-6 border-b border-border">
        <h1 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight mb-1">
          传书前准备
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {sn ? (
            <>
              设备 SN：
              <span className="font-mono text-foreground">{sn}</span>
            </>
          ) : (
            "设备 SN：未识别"
          )}
        </p>
      </div>

      {/* ============ Desktop: two-column layout ============ */}
      <div className="hidden sm:grid sm:grid-cols-[55%_45%]">
        {/* Left column */}
        <div className="px-6 py-6 sm:px-8 sm:py-6 border-r border-border flex flex-col gap-5">
          {steps.map((s) => {
            const isActive = activeStep === s.step
            return (
              <div
                key={s.step}
                onClick={() => handleStepClick(s.step)}
                className="cursor-pointer transition-shadow"
                style={{
                  borderLeft: `3px solid ${s.borderColor}`,
                  background: isActive ? "var(--card)" : "var(--secondary)",
                  padding: "14px 16px",
                  boxShadow: isActive ? "0 1px 6px rgba(0,0,0,0.06)" : "none",
                  opacity: isActive ? 1 : 0.75,
                }}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-sm"
                    style={{ background: s.badgeBg, color: s.badgeColor }}
                  >
                    STEP {s.step}
                  </span>
                  <span className="text-sm font-semibold text-foreground">{s.title}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed ml-0">
                  {s.desc}
                </p>
              </div>
            )
          })}

          {/* Button */}
          <div className="mt-2 pt-2 text-center sm:text-right">
            <button
              onClick={onComplete}
              className="px-8 py-2.5 text-sm font-medium text-primary-foreground bg-primary rounded hover:bg-primary/80 transition-colors pixel-button"
            >
              已完成设置，开始传书 →
            </button>
          </div>
        </div>

        {/* Right column: sticky preview */}
        <div className="self-start sticky top-4">
          <PreviewPanel
            screenshots={currentStep.screenshots}
            activeIndex={previewIndex}
            onIndexChange={setPreviewIndex}
            borderColor={currentStep.borderColor}
          />
        </div>
      </div>

      {/* ============ Mobile: single column ============ */}
      <div className="sm:hidden px-4 py-4 flex flex-col gap-3">
        {steps.map((s) => (
          <div
            key={s.step}
            onClick={() => handleStepClick(s.step)}
            style={{
              borderLeft: `3px solid ${s.borderColor}`,
              background: "var(--card)",
              padding: "12px 14px",
            }}
          >
            <div className="flex items-center gap-2 mb-1">
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-sm flex-shrink-0"
                style={{ background: s.badgeBg, color: s.badgeColor }}
              >
                STEP {s.step}
              </span>
              <span className="text-sm font-semibold text-foreground">{s.title}</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
          </div>
        ))}

        {/* Screenshot row — horizontal scroll */}
        <div className="mt-1">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            📱 操作示意图 · 左右滑动查看
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
            {allScreenshots.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`示意图 ${i + 1}`}
                onClick={() => setFullView(src)}
                className="h-28 w-auto object-cover border border-border rounded-sm flex-shrink-0 cursor-pointer active:opacity-70"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
              />
            ))}
          </div>
        </div>

        {/* Button */}
        <button
          onClick={onComplete}
          className="w-full py-3 text-sm font-medium text-primary-foreground bg-primary rounded hover:bg-primary/80 transition-colors pixel-button"
        >
          已完成设置，开始传书 →
        </button>
      </div>

      {/* ============ Full screen overlay ============ */}
      {fullView && (
        <FullView src={fullView} alt="示意图" onClose={() => setFullView(null)} />
      )}
    </section>
  )
}
