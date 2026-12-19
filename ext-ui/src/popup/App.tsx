import { useEffect, useMemo, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  Calendar03Icon,
  ChartLineData01Icon,
  Delete02Icon,
  FilterHorizontalIcon,
  Flag02Icon,
  Loading03Icon,
  PauseIcon,
  Settings02Icon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons"
import { toast } from "sonner"

import { FooterLinks } from "@/components/footer-links"
import { IconBadge, WavyShape } from "@/components/noir"
import { rise, useCountUp, useRipple } from "@/lib/noir-motion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  clearHistory,
  explainSite,
  getActivePage,
  getLockState,
  getSiteStatus,
  getSettings,
  getReportUrl,
  getStats,
  isMobileBrowser,
  onSettingsChanged,
  panic,
  previewPanic,
  getWelcome,
  dismissWelcome,
  resume,
  snooze,
  setSiteBlurMode,
  setSiteFilter,
  updateSettings,
  type BlurMode,
  type SiteExplanation,
  type CleanRange,
  type SiteStatus,
  type Stats,
  type PanicPreview,
  type Welcome,
} from "@/lib/extension"
import { languageTag, t, tn } from "@/lib/i18n"

// Plain-language lines for "Why?", one per rule that applies.
function timeOf(at: number) {
  return new Date(at).toLocaleTimeString(languageTag, { hour: "numeric", minute: "2-digit" })
}

function explanationLines(why: SiteExplanation): string[] {
  const lines: string[] = []
  if (why.exceptionEntry)
    lines.push(
      t("In your exceptions ({site}), so it isn’t filtered.", { site: why.exceptionEntry }),
    )
  else if (why.customEntry)
    lines.push(t("You added {site} to the sites to filter.", { site: why.customEntry }))
  else if (why.listEntry)
    lines.push(t("On the adult-site list as {site}.", { site: why.listEntry }))
  else lines.push(t("Not on any list, so visits stay in your history."))
  if (why.filtered)
    lines.push(
      why.history
        ? t("Visits are removed from history as you browse.")
        : why.pausedUntil
          ? t("Paused until {time}, so visits stay for now.", { time: timeOf(why.pausedUntil) })
          : why.enabled === false
            ? t("The extension is off, so visits stay in your history.")
            : t("Automatic removal is off; use Remove matching visits."),
    )
  const blur: Record<string, string> = {
    extension: t("The extension is off, so nothing is blurred."),
    switch: t("Blur is switched off."),
    never: t("Blur is off for this site ({site}).", { site: why.neverEntry || "" }),
    filtered: t("Every image and video is blurred because the site is filtered."),
    allMedia: t("Every image and video is blurred: “All media” is set for {site}.", {
      site: why.allEntry || "",
    }),
    model: t("Images and videos are checked on your device; only flagged ones are blurred."),
    untilChecked: t(
      "Images and videos stay blurred until checked on your device; flagged ones stay blurred.",
    ),
    noModel: t("This browser can’t run the on-device model, so nothing is blurred here."),
  }
  if (why.blurReason && blur[why.blurReason]) lines.push(blur[why.blurReason])
  return lines
}

function formatCount(value: number) {
  return new Intl.NumberFormat(languageTag).format(value)
}

// "Closes 2 tabs · removes 14 pages" — counts only, worked out when the popup opens.
function previewLine(preview: PanicPreview | null) {
  // Without a history API (Firefox for Android) Panic only closes tabs.
  if (preview?.history === false) {
    const open = Number(preview.tabs) || 0
    if (!preview.ok || preview.hidden) return t("Closes filtered tabs.")
    return open
      ? t("Closes {tabs}.", { tabs: tn(open, "{count} tab", "{count} tabs") })
      : t("No tabs to close.")
  }
  if (!preview?.ok || preview.hidden) return t("Closes filtered tabs and cleans the last 24 hours.")
  const count = Number(preview.tabs) || 0
  const pageCount = Number(preview.pages) || 0
  const tabs = tn(count, "{count} tab", "{count} tabs")
  const pages = tn(pageCount, "{count} page", "{count} pages")
  if (count && pageCount)
    return t("Closes {tabs} · removes {pages} from the last 24 hours.", { tabs, pages })
  if (count) return t("Closes {tabs} · history is clean.", { tabs })
  if (pageCount) return t("No tabs to close · removes {pages} from the last 24 hours.", { pages })
  return t("No tabs to close · history is clean.")
}

// "Until restart" isn't offered on phones: the system restarts the browser often, so the pause
// could end within minutes.
const SNOOZE_CHOICES: { value: number | "restart"; label: () => string; desktopOnly?: boolean }[] =
  [
    { value: 15, label: () => t("15 min") },
    { value: 60, label: () => t("1 hour") },
    { value: "restart", label: () => t("Until restart"), desktopOnly: true },
  ]

export function PopupApp() {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [host, setHost] = useState("")
  const [pageSupported, setPageSupported] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [filterSite, setFilterSite] = useState(false)
  const [blurEnabled, setBlurEnabled] = useState(false)
  const [range, setRange] = useState<CleanRange>("week")
  const [stats, setStats] = useState<Stats | null>(null)
  const [showStats, setShowStats] = useState(true)
  const [siteBlur, setSiteBlurState] = useState<BlurMode>("auto")
  const [locked, setLocked] = useState(false)
  const [why, setWhy] = useState<SiteExplanation | null>(null)
  const [aiBlur, setAiBlur] = useState(true)
  const [confirmAll, setConfirmAll] = useState(false)
  const [panicking, setPanicking] = useState(false)
  const [pausedUntil, setPausedUntil] = useState(0)
  const [pauseOnRestart, setPauseOnRestart] = useState(false)
  const [pauseChoices, setPauseChoices] = useState(false)
  const [preview, setPreview] = useState<PanicPreview | null>(null)
  // Firefox for Android has no history API: no cleanup controls or counts there.
  const noHistory = preview?.history === false
  const [welcome, setWelcome] = useState<Welcome | null>(null)
  const version = useMemo(() => chrome.runtime.getManifest().version, [])
  const mobile = useMemo(isMobileBrowser, [])

  useEffect(() => {
    Promise.all([getSettings(), getActivePage()])
      .then(async ([settings, page]) => {
        if (settings.error) throw new Error(settings.error)
        setHost(page.hostname)
        setPageSupported(page.supported)
        setEnabled(Boolean(settings.enabled))
        setPausedUntil(Number(settings.pausedUntil) || 0)
        setPauseOnRestart(Boolean(settings.pauseEndsOnRestart))
        setBlurEnabled(Boolean(settings.blurEnabled))
        setRange(settings.lastCleanRange || "week")
        setShowStats(settings.showStats !== false)
        const status = await getSiteStatus(page.supported ? page.hostname : "")
        if (status.error) throw new Error(status.error)
        setAiBlur(status.aiBlur !== false)
        applyStatus(page.supported && page.hostname ? status : null)
      })
      .catch(() => toast.error(t("Could not load settings")))
      .finally(() => setLoading(false))
    getLockState()
      .then((state) => setLocked(Boolean(state.locked)))
      .catch(() => {})
    getStats()
      .then((response) => {
        if (!response.error) setStats(response)
      })
      .catch(() => {})
    refreshPreview()
    getWelcome().then(setWelcome)
  }, [])

  function refreshPreview() {
    previewPanic()
      .then(setPreview)
      .catch(() => setPreview(null))
  }

  function onDismissWelcome() {
    setWelcome(null)
    dismissWelcome()
  }

  function applyStatus(status: SiteStatus | null) {
    setFilterSite(Boolean(status?.filterActive))
    setSiteBlurState(status?.blurDisabled ? "never" : status?.alwaysBlur ? "always" : "auto")
  }

  useEffect(() => {
    function onStatsChanged(
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string,
    ) {
      if (area !== "local" || !changes.stats) return
      getStats()
        .then((response) => {
          if (!response.error) setStats(response)
        })
        .catch(() => {})
    }
    chrome.storage.onChanged.addListener(onStatsChanged)
    const stopSettings = onSettingsChanged(() => {
      getSiteStatus(host)
        .then((status) => {
          if (status.error) return
          setEnabled(Boolean(status.enabled))
          setPausedUntil(Number(status.pausedUntil) || 0)
          setPauseOnRestart(Boolean(status.pauseEndsOnRestart))
          setBlurEnabled(Boolean(status.blurEnabled))
          setShowStats(status.showStats !== false)
          if (host) applyStatus(status)
          setWhy(null)
        })
        .catch(() => {})
    })
    return () => {
      chrome.storage.onChanged.removeListener(onStatsChanged)
      stopSettings()
    }
  }, [host])

  async function onFilterChange(checked: boolean) {
    if (!host || !pageSupported) return
    setFilterSite(checked)
    try {
      const status = await setSiteFilter(host, checked)
      if (status.locked) {
        setFilterSite(!checked)
        return lockedToast()
      }
      if (status.error) throw new Error(status.error)
      setFilterSite(Boolean(status.filterActive))
      const deleted = Number(status.deleted) || 0
      if (deleted > 0) {
        toast.success(
          tn(
            deleted,
            "Removed {count} earlier visit to this site.",
            "Removed {count} earlier visits to this site.",
          ),
        )
      }
    } catch {
      toast.error(t("Could not update this site"))
      try {
        const status = await getSiteStatus(host)
        setFilterSite(Boolean(status.filterActive))
      } catch {
        // ignore
      }
    }
  }

  function lockedToast() {
    setLocked(true)
    toast.error(t("Settings are locked. Unlock them in Settings first."))
  }

  async function onSiteBlurChange(mode: BlurMode) {
    if (!host || !pageSupported || !mode) return
    const previous = siteBlur
    setSiteBlurState(mode)
    try {
      const status = await setSiteBlurMode(host, mode)
      if (status.locked) {
        setSiteBlurState(previous)
        lockedToast()
        return
      }
      if (status.error) throw new Error(status.error)
      applyStatus(status)
    } catch {
      setSiteBlurState(previous)
      toast.error(t("Could not update this site"))
    }
  }

  async function onSnooze(minutes?: number | "restart") {
    setPauseChoices(false)
    try {
      const next = pausedUntil || minutes === undefined ? await resume() : await snooze(minutes)
      if (next.locked) return lockedToast()
      if (next.error) throw new Error(next.error)
      setEnabled(Boolean(next.enabled))
      setPausedUntil(Number(next.pausedUntil) || 0)
      setPauseOnRestart(Boolean(next.pauseEndsOnRestart))
    } catch {
      toast.error(t("Could not change the pause"))
    }
  }

  async function onWhy() {
    if (why) {
      setWhy(null)
      return
    }
    try {
      const response = await explainSite(host)
      if (response.error) throw new Error(response.error)
      setWhy(response)
    } catch {
      toast.error(t("Could not explain this site"))
    }
  }

  async function onPanic() {
    setPanicking(true)
    try {
      const response = await panic()
      if (!response?.ok) throw new Error(response?.error)
      const closed = Number(response.closed) || 0
      toast.success(
        closed > 0
          ? tn(
              closed,
              "Closed {count} tab and cleaned recent history.",
              "Closed {count} tabs and cleaned recent history.",
            )
          : t("No filtered tabs open. Recent history is clean."),
      )
    } catch {
      toast.error(t("Panic didn’t finish. Try again."))
    } finally {
      setPanicking(false)
      refreshPreview()
    }
  }

  async function onReport() {
    try {
      const response = await getReportUrl(host)
      if (response.url) await chrome.tabs.create({ url: response.url })
    } catch {
      toast.error(t("Could not open the report page"))
    }
  }

  async function onBlurChange(checked: boolean) {
    setBlurEnabled(checked)
    try {
      const response = await updateSettings({ blurEnabled: checked })
      if (response?.locked) {
        setBlurEnabled(!checked)
        lockedToast()
      } else if (response?.error) throw new Error(response.error)
    } catch {
      setBlurEnabled(!checked)
      toast.error(t("Could not update blur"))
    }
  }

  function reportClearResult(deleted: number) {
    if (deleted > 0)
      toast.success(
        tn(deleted, "Removed {count} matching visit.", "Removed {count} matching visits."),
      )
    else toast.message(t("No matching visits found for this period."))
  }

  async function onClear() {
    // window.confirm doesn't show in every mobile popup, so "All time" asks inline instead.
    if (range === "all" && !confirmAll) {
      setConfirmAll(true)
      return
    }
    setConfirmAll(false)
    setBusy(true)
    try {
      const response = await clearHistory(range)
      if (!response?.ok) {
        toast.error(t("Couldn’t remove matching visits. Try again."))
        return
      }
      reportClearResult(Number(response.deleted) || 0)
    } catch {
      try {
        const data = await chrome.storage.session.get(["lastClearDeleted", "lastClearAt"])
        if (data.lastClearAt && Date.now() - Number(data.lastClearAt) < 15000) {
          reportClearResult(Number(data.lastClearDeleted) || 0)
          return
        }
      } catch {
        // ignore
      }
      toast.error(t("Couldn’t remove matching visits. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const siteLabel = pageSupported ? host : t("Filtering isn’t available on this page.")

  const filterDescription = !pageSupported
    ? t("Open a website to change its filtering settings.")
    : filterSite
      ? t("Included in filtering. History and blur settings apply.")
      : t("Excluded from filtering. Visits stay in your history.")

  const status: "active" | "paused" | "off" = enabled ? "active" : pausedUntil ? "paused" : "off"
  const statusWord =
    status === "active" ? t("Active") : status === "paused" ? t("Paused") : t("Turned off")
  const active = status === "active" && !loading
  const panicRipple = useRipple()
  const today = useCountUp(stats?.removedToday ?? 0)
  const total = useCountUp(stats?.removedTotal ?? 0)

  return (
    <div
      className={
        mobile
          ? "bg-background text-foreground min-h-screen w-full"
          : "bg-background text-foreground w-[360px]"
      }
    >
      <div className="mx-auto flex w-full max-w-xl flex-col gap-2.5 p-3">
        <header className="noir-rise flex items-center justify-between gap-2" style={rise(0)}>
          <span
            className="bg-raised-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            aria-live="polite"
          >
            <span
              aria-hidden
              className={
                active
                  ? "noir-live-dot bg-primary text-primary size-1.5 rounded-full"
                  : "bg-text-3 size-1.5 rounded-full"
              }
            />
            {loading ? "…" : statusWord}
          </span>
          <div className="flex min-w-0 items-center gap-1.5">
            <img src={chrome.runtime.getURL("assets/icon128.png")} alt="" className="size-5" />
            <h1 className="truncate text-[15px] font-extrabold tracking-[-0.035em]">Fadeshade</h1>
            <span className="text-text-3 text-[10px] tabular-nums">v{version}</span>
          </div>
        </header>

        <section
          className="noir-rise bg-card relative isolate overflow-hidden rounded-[28px] px-4 pt-5 pb-3.5 ring-1 ring-white/[0.06]"
          style={rise(1)}
        >
          <div
            aria-hidden
            className={
              "pointer-events-none absolute -top-24 left-1/2 -z-10 size-64 -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-700 " +
              (active ? "bg-primary/20 opacity-100" : "opacity-0")
            }
          />
          <div className="flex flex-col items-center gap-2.5">
            <div key={status} className="noir-pop">
              <div className={active ? "noir-breathe" : undefined}>
                <WavyShape
                  waves={12}
                  amplitude={0.07}
                  spinning={active}
                  fill={active ? "var(--primary)" : "var(--raised-3)"}
                  className="size-[104px]"
                >
                  <img
                    src={chrome.runtime.getURL("assets/icon128.png")}
                    alt=""
                    className="size-12 transition-[filter] duration-500"
                    style={{
                      filter: active ? "brightness(0) opacity(0.82)" : "grayscale(1) opacity(0.55)",
                    }}
                  />
                </WavyShape>
              </div>
            </div>
            <h2 className="text-[30px] leading-none font-extrabold tracking-[-0.045em]">
              {loading ? "…" : statusWord}
            </h2>
            <span
              className="bg-raised-2 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium"
              title={pageSupported ? host : undefined}
            >
              {pageSupported ? (
                <span
                  aria-hidden
                  className={
                    filterSite
                      ? "bg-tint-rose size-1.5 shrink-0 rounded-full"
                      : "bg-tint-mint size-1.5 shrink-0 rounded-full"
                  }
                />
              ) : null}
              <span className="truncate">{loading ? "…" : siteLabel}</span>
            </span>
          </div>

          <Button
            variant="destructive"
            className={
              "bg-destructive! hover:bg-destructive! relative mt-4 w-full overflow-hidden text-[13px] font-bold text-[#0a0a0a] hover:brightness-110 " +
              (mobile ? "h-12 text-sm" : "h-11")
            }
            disabled={panicking || loading}
            onClick={onPanic}
            onPointerDown={panicRipple.onPointerDown}
            title={t("Close every filtered tab and clean the last 24 hours of history")}
          >
            {panicRipple.layer}
            {panicking ? (
              <HugeiconsIcon
                icon={Loading03Icon}
                data-icon="inline-start"
                className="animate-spin"
              />
            ) : (
              <HugeiconsIcon icon={Alert02Icon} data-icon="inline-start" strokeWidth={2.2} />
            )}
            {t("Panic")}
          </Button>
          <p
            className="text-muted-foreground mt-2 text-center text-[11px] leading-snug"
            aria-live="polite"
          >
            {previewLine(preview)}
          </p>
        </section>

        {locked && !loading ? (
          <div className="noir-rise bg-raised-2 flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5">
            <p className="text-[11px] leading-snug">
              {t("Settings are locked with a passcode. Cleaning and Panic still work.")}
            </p>
            <Button size="sm" variant="outline" onClick={() => chrome.runtime.openOptionsPage()}>
              {t("Unlock")}
            </Button>
          </div>
        ) : null}

        {!enabled && !loading && pausedUntil ? (
          <div className="noir-rise bg-raised-2 flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5">
            <p className="text-[11px] leading-snug">
              {pauseOnRestart
                ? t("Paused until the browser restarts (at most a day).")
                : t("Paused until {time}. Turns back on by itself.", { time: timeOf(pausedUntil) })}
            </p>
            <Button size="sm" variant="outline" onClick={() => onSnooze()}>
              {t("Resume now")}
            </Button>
          </div>
        ) : null}

        {!enabled && !loading && !pausedUntil ? (
          <p className="text-muted-foreground px-1 text-[11px] leading-snug">
            {t("Extension is off. Automatic history removal and media blurring are paused.")}
          </p>
        ) : null}

        {welcome && !loading ? (
          <div
            className="noir-rise bg-card flex flex-col gap-1.5 rounded-[22px] px-3.5 py-3 ring-1 ring-white/[0.06]"
            style={rise(2)}
            role="status"
            aria-label={welcome.reason === "install" ? t("Getting started") : t("What’s new")}
          >
            <p className="text-[12px] leading-snug font-semibold">
              {welcome.reason === "install"
                ? t("Visits to adult sites now leave your history as you browse.")
                : welcome.from && Number(welcome.from.split(".")[0]) < 3
                  ? t("NSFW Safe History is now Fadeshade: same extension, same settings.")
                  : welcome.from
                    ? t("Updated from {version}.", { version: welcome.from })
                    : t("Updated from an earlier version.")}
            </p>
            <p className="text-muted-foreground text-[11px] leading-snug">
              {welcome.reason === "install"
                ? t(
                    "Panic closes those tabs in one tap. Blur, a passcode lock and more are in Settings.",
                  )
                : welcome.migration === "unreadable"
                  ? t(
                      "Your earlier settings couldn’t be read, so the defaults are in use. Check your site lists in Settings, or import a backup.",
                    )
                  : t(
                      "Your settings are now kept on this device instead of your browser account. New: a quiet safe page for Panic, more pause choices and a self-check in Settings.",
                    )}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className={mobile ? "h-10 px-4" : undefined}
                onClick={() => {
                  onDismissWelcome()
                  chrome.runtime.openOptionsPage()
                }}
              >
                {t("Open Settings")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className={mobile ? "h-10 px-4" : undefined}
                onClick={onDismissWelcome}
              >
                {t("Got it")}
              </Button>
            </div>
          </div>
        ) : null}

        <Card size="sm" className="noir-rise gap-0 py-3" style={rise(2)}>
          <div className="flex items-start gap-3 px-3">
            <IconBadge
              icon={FilterHorizontalIcon}
              tint="violet"
              muted={!pageSupported || !filterSite}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <CardTitle>{t("Filter this site")}</CardTitle>
              <CardDescription>
                {filterDescription}{" "}
                {pageSupported ? (
                  <button
                    type="button"
                    onClick={onWhy}
                    aria-expanded={Boolean(why)}
                    className="text-foreground font-semibold underline-offset-2 hover:underline"
                  >
                    {why ? t("Hide") : t("Why?")}
                  </button>
                ) : null}
              </CardDescription>
            </div>
            <Switch
              className="mt-1.5"
              checked={pageSupported ? filterSite : false}
              disabled={loading || !pageSupported || !enabled}
              onCheckedChange={onFilterChange}
              aria-label={t("Filter this site")}
            />
          </div>
          {why ? (
            <CardContent className="noir-rise pt-2.5 pl-[60px]">
              <ul className="text-muted-foreground flex list-disc flex-col gap-1 pl-4 text-[11px] leading-snug">
                {explanationLines(why).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>

        <Card size="sm" className="noir-rise gap-0 py-3" style={rise(3)}>
          <div className="flex items-start gap-3 px-3">
            <IconBadge icon={ViewOffSlashIcon} tint="rose" muted={!blurEnabled || !enabled} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <CardTitle>{t("Blur adult images and videos")}</CardTitle>
              <CardDescription>
                {t("Blurs detected adult media, including ads, on your device.")}
              </CardDescription>
            </div>
            <Switch
              className="mt-1.5"
              checked={blurEnabled}
              disabled={loading || !enabled}
              onCheckedChange={onBlurChange}
              aria-label={t("Blur adult images and videos")}
            />
          </div>
          {pageSupported && blurEnabled && enabled ? (
            <CardContent className="flex flex-col gap-2 pt-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-muted-foreground text-[11px] font-semibold leading-snug">
                  {t("Blur on this site")}
                </span>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  spacing={1}
                  value={siteBlur}
                  onValueChange={(value) => onSiteBlurChange(value as BlurMode)}
                  className="bg-raised-2 grid w-full grid-cols-3 rounded-full p-1"
                  disabled={loading}
                  aria-label={t("Blur on this site")}
                >
                  <ToggleGroupItem
                    value="never"
                    className="w-full bg-transparent"
                    title={t("Don’t blur anything on this site")}
                  >
                    {t("Off")}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="auto"
                    className="w-full bg-transparent"
                    title={t("Blur only what the on-device check flags as adult")}
                  >
                    {t("Detected")}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="always"
                    className="w-full bg-transparent"
                    title={t("Blur every image and video on this site")}
                  >
                    {t("All media")}
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
              {!filterSite && aiBlur ? (
                <button
                  type="button"
                  onClick={onReport}
                  className="text-muted-foreground hover:text-foreground flex items-center gap-1 self-start text-[11px] underline-offset-2 hover:underline"
                >
                  <HugeiconsIcon icon={Flag02Icon} className="size-3" />
                  {t("Something blurred by mistake? Report it")}
                </button>
              ) : null}
            </CardContent>
          ) : null}
          {!aiBlur && !loading ? (
            <CardContent className="pt-2">
              <p className="text-muted-foreground text-[11px] leading-snug">
                {t(
                  "This browser can’t run the on-device model, so only sites you filter are blurred.",
                )}
              </p>
            </CardContent>
          ) : null}
        </Card>

        {noHistory ? null : (
          <Card size="sm" className="noir-rise gap-3 py-3" style={rise(4)}>
            <div className="flex items-start gap-3 px-3">
              <IconBadge icon={Delete02Icon} tint="amber" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <CardTitle>{t("Remove matching visits")}</CardTitle>
                <CardDescription>
                  {t(
                    "Remove visits to filtered sites from the selected period. Other visits stay in your history.",
                  )}
                </CardDescription>
              </div>
            </div>
            <CardContent className="flex flex-col gap-2.5">
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                spacing={1}
                value={range}
                onValueChange={(value) => {
                  if (value) setRange(value as CleanRange)
                  setConfirmAll(false)
                }}
                className="bg-raised-2 grid w-full grid-cols-2 rounded-[20px] p-1"
                disabled={busy || loading}
              >
                <ToggleGroupItem value="today" className="w-full bg-transparent">
                  {t("Today")}
                </ToggleGroupItem>
                <ToggleGroupItem value="week" className="w-full bg-transparent">
                  {t("This week")}
                </ToggleGroupItem>
                <ToggleGroupItem value="month" className="w-full bg-transparent">
                  {t("This month")}
                </ToggleGroupItem>
                <ToggleGroupItem value="all" className="w-full bg-transparent">
                  {t("All time")}
                </ToggleGroupItem>
              </ToggleGroup>

              <Button
                variant="destructive"
                className="h-10 w-full"
                disabled={busy || loading}
                onClick={onClear}
              >
                {busy ? (
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : (
                  <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
                )}
                {busy
                  ? t("Removing matching visits…")
                  : confirmAll
                    ? t("Yes, remove from all time")
                    : t("Remove matching visits")}
              </Button>
              {confirmAll ? (
                <div className="noir-rise flex items-center justify-between gap-2">
                  <p className="text-muted-foreground text-[11px] leading-snug">
                    {t("This removes matching visits from all time and can’t be undone.")}
                  </p>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmAll(false)}>
                    {t("Cancel")}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        )}

        {stats && showStats && !noHistory ? (
          <div
            className="noir-rise grid grid-cols-2 gap-2.5"
            style={rise(5)}
            aria-label={t("Cleanup stats")}
          >
            <div className="bg-card flex items-center gap-2.5 rounded-[20px] px-3 py-3 ring-1 ring-white/[0.06]">
              <IconBadge icon={Calendar03Icon} tint="mint" />
              <div className="flex min-w-0 flex-col">
                <span className="text-muted-foreground text-[11px] leading-snug">
                  {t("Removed today")}
                </span>
                <span className="text-[20px] leading-tight font-extrabold tracking-[-0.03em] tabular-nums">
                  {formatCount(today)}
                </span>
              </div>
            </div>
            <div className="bg-card flex items-center gap-2.5 rounded-[20px] px-3 py-3 ring-1 ring-white/[0.06]">
              <IconBadge icon={ChartLineData01Icon} tint="ice" />
              <div className="flex min-w-0 flex-col">
                <span className="text-muted-foreground text-[11px] leading-snug">
                  {t("Removed in total")}
                </span>
                <span className="text-[20px] leading-tight font-extrabold tracking-[-0.03em] tabular-nums">
                  {formatCount(total)}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <nav
          className="noir-rise bg-card flex items-center gap-1 rounded-full p-1 ring-1 ring-white/[0.06]"
          style={rise(6)}
        >
          <Button
            variant="ghost"
            className="h-10 flex-1"
            onClick={() => chrome.runtime.openOptionsPage()}
          >
            <HugeiconsIcon icon={Settings02Icon} data-icon="inline-start" />
            {t("Settings")}
          </Button>
          {enabled ? (
            <Button
              variant="ghost"
              className="h-10 flex-1"
              disabled={loading}
              onClick={() => setPauseChoices(!pauseChoices)}
              aria-expanded={pauseChoices}
              title={t("Turn everything off for a while; it turns back on by itself")}
            >
              <HugeiconsIcon icon={PauseIcon} data-icon="inline-start" />
              {t("Pause…")}
            </Button>
          ) : null}
        </nav>
        {enabled && pauseChoices ? (
          <div
            className={mobile ? "grid grid-cols-2 gap-2 px-1" : "grid grid-cols-3 gap-2 px-1"}
            aria-label={t("Pause for")}
          >
            {SNOOZE_CHOICES.filter((choice) => !(mobile && choice.desktopOnly)).map(
              (choice, index) => (
                <Button
                  key={String(choice.value)}
                  size="sm"
                  variant="outline"
                  className={"noir-slide-up " + (mobile ? "h-11" : "h-8")}
                  style={{ animationDelay: `${index * 50}ms` }}
                  onClick={() => onSnooze(choice.value)}
                >
                  {choice.label()}
                </Button>
              ),
            )}
          </div>
        ) : null}
        <FooterLinks className="justify-center px-1" />
      </div>
    </div>
  )
}
