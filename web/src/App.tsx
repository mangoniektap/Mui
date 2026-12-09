import { useEffect, useMemo, useState } from "react";

import { BarSurface } from "@/components/ui/bar-surface";
import { Sidebar } from "@/showcase/Sidebar";
import { TopBar } from "@/showcase/TopBar";
import { TocRail, type TocItem } from "@/showcase/TocRail";
import { ComponentDoc } from "@/showcase/ComponentDoc";
import { componentDocs } from "@/showcase/docs";
import { cn } from "@/lib/utils";
import { GROUP_ORDER, sections } from "@/showcase/registry";
import { wallpaperPreviews } from "@/showcase/wallpaper-previews";

const wallpaperSearchTerms = wallpaperPreviews.map((preview) => `${preview.label} ${preview.id}`).join(" ");

function wallpaperSectionId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("page") === "wallpaper" || params.has("wallpaper") ? "mwallpaper" : "overview";
}

export default function App() {
  const [activeId, setActiveId] = useState(wallpaperSectionId);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter((s) =>
      `${s.label} ${s.en} ${s.id} ${s.group} ${s.id === "mwallpaper" ? wallpaperSearchTerms : ""}`.toLowerCase().includes(q)
    );
  }, [query]);

  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        items: filtered.filter((s) => s.group === group),
      })).filter((g) => g.items.length > 0),
    [filtered]
  );

  const active = sections.find((s) => s.id === activeId) ?? sections[0];
  const Active = active.render;

  /** 组件页才有文档块（总览 / 配色 / 图标 / 令牌不是组件） */
  const doc = componentDocs[active.id];

  const toc = useMemo<TocItem[]>(() => {
    if (active.id === "overview") {
      return [
        { id: "sec-intro", label: "库信息" },
        { id: "sec-install", label: "如何引入" },
        { id: "sec-usage", label: "怎么改" },
      ];
    }
    if (!doc) return [];
    const previews = active.id === "mwallpaper" ? wallpaperPreviews : [{ id: "sec-demo", label: "展示" }];
    return [
      ...previews,
      { id: "doc-about", label: doc.summary ? "组件说明" : "引入" },
      { id: "doc-api", label: "调用方式" },
      { id: "doc-usage", label: "调用示例" },
    ];
  }, [active.id, doc]);

  useEffect(() => {
    const syncWallpaperPage = () => setActiveId(wallpaperSectionId());
    window.addEventListener("popstate", syncWallpaperPage);
    return () => window.removeEventListener("popstate", syncWallpaperPage);
  }, []);

  useEffect(() => {
    document.title = `Mui · ${active.label}`;
    const wallpaperAnchor = active.id === "mwallpaper"
      ? document.getElementById(window.location.hash.slice(1))
      : null;
    if (wallpaperAnchor) wallpaperAnchor.scrollIntoView();
    else window.scrollTo({ top: 0 });
  }, [active]);

  function selectSection(id: string) {
    setActiveId(id);
    const isWallpaper = id === "mwallpaper";
    if (isWallpaper === (wallpaperSectionId() === "mwallpaper")) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("wallpaper");
    if (isWallpaper) url.searchParams.set("page", "wallpaper");
    else if (url.searchParams.get("page") === "wallpaper") url.searchParams.delete("page");
    url.hash = "";
    window.history.pushState(null, "", url);
  }

  const hasRail = toc.length > 0;

  return (
    <div className="min-h-screen">
      <TopBar
        query={query}
        onQueryChange={setQuery}
        wallpaperActive={active.id === "mwallpaper"}
        onWallpaperNavigation={() => selectSection(active.id === "mwallpaper" ? "overview" : "mwallpaper")}
      />
      <div className="flex py-14">
        <Sidebar
          groups={groups}
          activeId={active.id}
          onSelect={selectSection}
        />
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[68rem] px-6 py-10 md:px-10">
            <div
              className={cn(
                hasRail && "xl:grid xl:grid-cols-[minmax(0,1fr)_10rem] xl:gap-12"
              )}
            >
              <div className={cn("min-w-0", !hasRail && "max-w-4xl")}>
                <header className="mb-8 flex flex-col gap-2">
                  <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight">
                      {active.label}
                    </h1>
                    <span className="rounded-md border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {active.en}
                    </span>
                  </div>
                  {active.desc && (
                    <p className="max-w-2xl text-sm text-muted-foreground">{active.desc}</p>
                  )}
                </header>
                <div id="sec-demo" className="scroll-mt-20">
                  <Active />
                </div>
                {doc ? <ComponentDoc doc={doc} /> : null}
              </div>
              <TocRail items={toc} />
            </div>
          </div>
        </main>
      </div>
      <BarSurface bottom role="contentinfo" className="sticky z-40" />
    </div>
  );
}
