import * as React from "react";

import { BarGlass } from "@/styles/surfaces/bar-glass";
import { cn } from "@/lib/utils";

export type BarSurfaceProps = Omit<React.ComponentProps<"div">, "ref"> & {
  /** true = 底栏（顶边通透），false = 顶栏（底边通透） */
  bottom?: boolean;
  /** 由最近的定位容器限定尺寸，适合内容列中的栏。 */
  contained?: boolean;
};

export function BarSurface({
  bottom = false,
  contained = false,
  className,
  style,
  children,
  ...props
}: BarSurfaceProps) {
  // 视口模式保留展示页的固定边栏间距，容器模式沿用调用方的定位边界。
  return (
    <div
      data-slot="bar-surface"
      className={cn(
        contained
          ? "absolute inset-0 -z-10"
          : cn("fixed z-30 h-14", bottom ? "right-0 bottom-0 left-0 md:left-60" : "inset-x-0 top-0"),
        className
      )}
      style={{ position: contained ? "absolute" : "fixed", ...style }}
      {...props}
    >
      <BarGlass bottom={bottom} />
      {children}
    </div>
  );
}
