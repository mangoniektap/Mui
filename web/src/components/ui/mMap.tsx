/** mMap — 支持本地 GeoJSON、线路和站点的交互地图。 */
import { useEffect, useRef } from "react"
import { getMap, init, parseGeoJSON, registerMap, use } from "echarts/core"
import { GeoComponent } from "echarts/components"
import { LinesChart, ScatterChart } from "echarts/charts"
import { CanvasRenderer } from "echarts/renderers"
import { LabelLayout } from "echarts/features"
import { cn } from "@/lib/utils"

use([GeoComponent, LinesChart, ScatterChart, CanvasRenderer, LabelLayout])

const flightCurve = 0.21

export interface RoutePoint {
  name: string
  position: number[]
}

export interface MapRoute {
  from: RoutePoint
  to: RoutePoint
  curved: boolean
}

export interface MMapProps {
  mapName: string
  geoJSON: object
  bounds?: readonly [west: number, south: number, east: number, north: number]
  /** Optional local GeoJSON with regions, rivers and lakes layers. */
  detailUrl?: string
  places?: RoutePoint[]
  routes: MapRoute[]
  label: string
  className?: string
}

export function MMap({ mapName, geoJSON, bounds, detailUrl, places, routes, label, className }: MMapProps) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current || !routes.length) return
    const node = host.current
    // ECharts accepts serialized GeoJSON, including data imported from JSON modules.
    if (!getMap(mapName)) registerMap(mapName, JSON.stringify(geoJSON))
    const detailName = mapName + "-detail"
    let detailed = !!detailUrl && !!getMap(detailName)
    const abort = new AbortController()
    const chart = init(node, undefined, { devicePixelRatio: Math.min(window.devicePixelRatio, 1.5) })
    // 合并触控板的高频输入，保留 ECharts 的拖动和双指缩放。
    let wheelFrame = 0
    let steps = 0
    let originX = 0
    let originY = 0
    function onWheel(event: WheelEvent) {
      if (!event.deltaY) return
      event.preventDefault()
      event.stopPropagation()
      const bounds = node.getBoundingClientRect()
      originX = event.clientX - bounds.left
      originY = event.clientY - bounds.top
      const unit = event.deltaMode === 1 ? 3 : event.deltaMode === 2 ? 1 : 100
      steps -= Math.max(-1, Math.min(1, event.deltaY / unit))
      if (wheelFrame) return
      wheelFrame = requestAnimationFrame(() => {
        wheelFrame = 0
        const zoom = 2 ** Math.max(-3, Math.min(3, steps))
        steps = 0
        if (zoom !== 1) chart.dispatchAction({ type: "geoRoam", geoIndex: 0, zoom, originX, originY })
      })
    }
    node.addEventListener("wheel", onWheel, { capture: true, passive: false })
    const points = new Map<string, number[]>()
    const above = new Set<string>()
    for (const { from, to } of routes) {
      points.set(from.name, from.position)
      points.set(to.name, to.position)
      // 短线两端的标签分别放在线段外侧。
      if (Math.abs(from.position[0] - to.position[0]) < 2) {
        above.add(from.position[1] > to.position[1] ? from.name : to.name)
      }
    }
    const xs = Array.from(points.values(), p => p[0])
    const ys = Array.from(points.values(), p => p[1])
    const [west, south, east, north] = bounds ?? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    const cx = (west + east) / 2
    const cy = (south + north) / 2
    const lonScale = Math.cos(cy * Math.PI / 180)
    const halfWidth = (east - cx) * lonScale
    const halfHeight = north - cy
    // 用轻量底图判断空白区，平移范围不随路线和筛选结果变化。
    const regions = parseGeoJSON(getMap(mapName)!.geoJSON, "name")
    const outlines = regions.flatMap(region => region.geometries.flatMap(geometry =>
      geometry.type === "polygon" ? geometry.exterior : []
    ))
    let overviewHeight = 0
    function constrainView() {
      const width = chart.getWidth(), height = chart.getHeight()
      if (!width || !height) return
      const [x, y] = chart.convertToPixel({ geoIndex: 0 }, [cx, cy])
      const scale = y - chart.convertToPixel({ geoIndex: 0 }, [cx, cy + 1])[1]
      if (!(scale > 0)) return
      const zoom = scale * overviewHeight / height
      // 按实际投影宽高分别限位。全览居中，放大后可把边缘移入窗口。
      function clampAxis(offset: number, span: number, extent: number) {
        const limit = Math.max(0, Math.min((zoom - 1) * span / 2, extent - span * 0.3))
        return Math.max(-limit, Math.min(limit, offset))
      }
      const offsetX = width / 2 - x, offsetY = height / 2 - y
      let tx = clampAxis(offsetX, width, halfWidth * scale)
      let ty = clampAxis(offsetY, height, halfHeight * scale)
      const center = [cx + tx / (scale * lonScale), cy - ty / scale]
      if (zoom > 1.001 && outlines.length && !regions.some(region => region.contain(center))) {
        // 视野中心移出陆地时，让边界仍在窗口中部，避免只剩角落的一小块。
        const marginX = width * 0.18, marginY = height * 0.18
        let best = Infinity, shiftX = 0, shiftY = 0
        for (const point of outlines) {
          const px = (point[0] - center[0]) * lonScale * scale
          const py = (center[1] - point[1]) * scale
          const sx = Math.sign(px) * Math.max(0, Math.abs(px) - marginX)
          const sy = Math.sign(py) * Math.max(0, Math.abs(py) - marginY)
          const distance = sx * sx + sy * sy
          if (distance < best) {
            best = distance
            shiftX = sx
            shiftY = sy
            if (!distance) break
          }
        }
        tx += shiftX
        ty += shiftY
      }
      const dx = offsetX - tx, dy = offsetY - ty
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
        chart.dispatchAction({ type: "geoRoam", geoIndex: 0, dx, dy }, { silent: true })
      }
    }
    const localities = places?.filter(p => !points.has(p.name)).map(p => ({
      name: p.name, value: p.position,
      clearance: Math.min(...xs.map((x, i) => Math.hypot((x - p.position[0]) * Math.cos(cy * Math.PI / 180), ys[i] - p.position[1]))),
    })) ?? []
    let level = 0
    function visiblePlaces() {
      return localities.filter(p => p.clearance * level > 60)
    }
    function updatePlaces() {
      if (!localities.length) return
      const y = (lat: number) => chart.convertToPixel({ geoIndex: 0 }, [cx, lat])[1]
      const pixels = Math.abs(y(cy) - y(cy + 1))
      const next = pixels < 44 ? 0 : 44 * 2 ** Math.floor(Math.log2(pixels / 44))
      if (next === level) return
      level = next
      chart.setOption({ series: [{ id: "places", data: visiblePlaces() }] })
    }
    let placeTimer = 0
    chart.on("georoam", event => {
      constrainView()
      if (!event || typeof event !== "object" || !("zoom" in event)) return
      window.clearTimeout(placeTimer)
      placeTimer = window.setTimeout(updatePlaces, 120)
    })

    function render() {
      const dark = node.closest(".dark") !== null
      const width = Math.max(1, chart.getWidth()), height = Math.max(1, chart.getHeight())
      const ratio = width / height
      // 给最外侧站点文字留出固定像素空间，避免在小窗口中裁切。
      const dy = bounds
        ? Math.max(halfWidth * height / Math.max(1, width - 88), halfHeight * height / Math.max(1, height - 68))
        : Math.max(0.5, halfWidth / ratio, halfHeight) * 1.55
      const dx = dy * ratio / lonScale
      overviewHeight = 2 * dy
      const ink = dark ? "#e5eeee" : "#223d44"
      const outline = dark ? "#243638" : "#f6faf9"
      chart.setOption({
        animation: false,
        geo: {
          map: detailed ? detailName : mapName, roam: true, scaleLimit: { min: 1, max: 64 },
          emphasis: { disabled: true }, selectedMode: false,
          left: 0, top: 0, right: 0, bottom: 0,
          boundingCoords: [[cx - dx, cy + dy], [cx + dx, cy - dy]],
          itemStyle: { areaColor: dark ? "#233537" : "#e9f1ed", borderColor: dark ? "#36494a" : "#d6e3df", borderWidth: 0.6 },
          regions: detailed ? [
            { name: "regions", itemStyle: { borderColor: dark ? "#536564" : "#fff", borderWidth: 1.1 } },
            { name: "rivers", itemStyle: { borderColor: dark ? "#35617a" : "#b0d7eb", borderWidth: 0.9 } },
            { name: "lakes", itemStyle: { areaColor: dark ? "#204458" : "#c2e3f4", borderWidth: 0 } },
          ] : [],
        },
        series: [
          {
            id: "places", type: "scatter", coordinateSystem: "geo", silent: true, z: 1,
            symbolSize: 3, itemStyle: { color: dark ? "#95aaa9" : "#738782" },
            label: { show: true, formatter: "{b}", position: "right", fontSize: 10, distance: 3 },
            labelLayout: { hideOverlap: true },
            data: visiblePlaces(),
          },
          ...[true, false].map(curved => ({
            type: "lines", coordinateSystem: "geo", silent: true,
            symbol: ["none", "arrow"], symbolSize: 8,
            lineStyle: { color: curved ? "#0d9488" : "#16b978", opacity: 0.95,
              width: curved ? 2 : 3, curveness: curved ? flightCurve : 0, type: curved ? "dashed" : "solid" },
            data: routes.filter(r => r.curved === curved).map(r => ({ coords: [r.from.position, r.to.position] })),
          })),
          {
            type: "scatter", coordinateSystem: "geo", silent: true, z: 5,
            symbolSize: 9, itemStyle: { color: ink, borderColor: outline, borderWidth: 2, opacity: 1 },
            label: { show: true, formatter: "{b}", position: "bottom", color: ink, fontWeight: 600,
              textBorderColor: outline, textBorderWidth: 3 },
            labelLayout: { hideOverlap: true },
            data: Array.from(points, ([name, value]) => ({
              name, value, label: { position: above.has(name) ? "top" : "bottom" },
            })),
          },
        ],
      })
      constrainView()
      updatePlaces()
    }
    const resize = new ResizeObserver(() => {
      if (node.clientWidth === chart.getWidth() && node.clientHeight === chart.getHeight()) return
      chart.resize()
      render()
    })
    resize.observe(node)
    const theme = new MutationObserver(render)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    render()
    if (detailUrl && !detailed) {
      fetch(detailUrl, { signal: abort.signal })
        .then(response => {
          if (!response.ok) throw new Error(response.statusText)
          return response.text()
        })
        .then(data => {
          if (abort.signal.aborted) return
          registerMap(detailName, data)
          detailed = true
          render()
        })
        .catch(error => { if (!abort.signal.aborted) console.warn("Map detail unavailable", error) })
    }
    return () => {
      abort.abort()
      node.removeEventListener("wheel", onWheel, true)
      cancelAnimationFrame(wheelFrame)
      window.clearTimeout(placeTimer)
      resize.disconnect()
      theme.disconnect()
      chart.dispose()
    }
  }, [mapName, geoJSON, bounds, detailUrl, places, routes])

  return <div ref={host} role="img" aria-label={label} data-slot="m-map"
    className={cn("h-72 w-full touch-none overflow-hidden rounded-lg bg-sky-100/60 dark:bg-sky-950/50", className)} />
}
