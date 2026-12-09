import { useEffect, useRef, useState } from "react";
import { Moon, Search, Sun } from "lucide-react";

import { BarSurface } from "@/components/ui/bar-surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function TopBar({
  query,
  onQueryChange,
  wallpaperActive,
  onWallpaperNavigation,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  wallpaperActive: boolean;
  onWallpaperNavigation: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dark, setDark] = useState(() =>
    document.documentElement.classList.contains("dark")
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === inputRef.current) {
        onQueryChange("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onQueryChange]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("mui-theme", next ? "dark" : "light");
  };

  return (
    <BarSurface role="banner" className="sticky z-40">
      <div className="flex h-full items-center gap-2 px-4 sm:gap-4">
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="grid size-8 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
            M
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Mui</div>
            <div className="text-[10px] text-muted-foreground">组件库</div>
          </div>
        </div>

        <div className="relative w-full min-w-0 max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="搜索组件、配色、图标…"
            className="h-9 pl-8 sm:pr-14"
            aria-label="搜索组件"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
            ⌘K
          </kbd>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={onWallpaperNavigation}
          >
            {wallpaperActive ? "总览" : "壁纸"}
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleTheme}
                aria-label="切换主题"
              >
                {dark ? <Sun /> : <Moon />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>切换主题</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </BarSurface>
  );
}
