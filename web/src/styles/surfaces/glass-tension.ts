import { tokens as T } from "../tokens/system.ts"
/** 参考 60 fps 按钮录像，0.768 s 尚未连接，0.785 s 开始收颈。
 * 以较小胶囊的短边作为单位，布局缩放和屏幕密度不改变触发距离。 */
export function tension(gap: number, size: number) {
  if (size <= 0 || gap >= T.tensionGap * size || gap <= -T.tensionOverlap * size) return null
  const t = Math.min(1, (T.tensionGap - gap / size) / T.tensionRange)
  const strength = 1 - (1 - t) ** T.tensionPower
  const neck = T.tensionNeck * size * strength
  const shoulder = neck + size * (T.tensionShoulder + T.tensionGrowth * strength)
  // 深度重叠时两块玻璃本身已相交，逐渐收掉连接处的额外描边。
  const fade = Math.min(1, t / T.tensionFadeIn, (T.tensionOverlap + gap/size) / T.tensionFadeOut)
  return { neck, shoulder, alpha: fade * fade * (3 - 2 * fade) }
}

/** 两端分别沿实际圆弧切线进入，中间用同一条水平切线相接。 */
export function glassBridge(gap: number, sideA: number, sideB: number, offset: number, flatA = 0, flatB = 0) {
  const side = Math.min(sideA, sideB)
  if (Math.abs(offset) > side * T.tensionOffset) return
  const curve = tension(gap, side)
  if (!curve) return
  const {neck, shoulder, alpha} = curve
  function edge(radius: number, flat: number) {
    const arc = Math.max(0, shoulder - flat)
    const x = Math.sqrt(radius * radius - arc * arc)
    // 切面与填充共用端点，避免半透明材质在接缝处叠亮。
    return { depth: Math.max(radius - x + .45, 1.65, 1 - gap/2), sag: radius - x, slope: arc / x }
  }
  const a = edge(sideA/2, flatA), b = edge(sideB/2, flatB)
  const width = gap + a.depth + b.depth
  const m = width / 2
  const height = 2 * shoulder + Math.abs(offset) + 2
  const center = height / 2
  const y = center - offset / 2, z = center + offset / 2
  // 描边从实际圆弧开始。填充另外延伸至切面，平直边和小间距也不会留下断口。
  function anchor(edge: typeof a) {
    return Math.min(m*.85, Math.max(0, edge.depth - edge.sag - .35))
  }
  const left = anchor(a), right = anchor(b)
  const dy = Math.min((shoulder-neck)*.78, (m-Math.max(left,right))*.75/Math.max(.001,a.slope,b.slope))
  const x1 = left + a.slope * dy, x2 = width - right - b.slope * dy
  const handle = (m - Math.max(left,right)) * .36
  const top = 'M' + left + ' ' + (y-shoulder) +
    ' C' + [x1,y-shoulder+dy,m-handle,center-neck,m,center-neck].join(' ') +
    ' S' + [x2,z-shoulder+dy,width-right,z-shoulder].join(' ')
  const bottom = 'M' + (width-right) + ' ' + (z+shoulder) +
    ' C' + [x2,z+shoulder-dy,m+handle,center+neck,m,center+neck].join(' ') +
    ' S' + [x1,y+shoulder-dy,left,y+shoulder].join(' ')
  const path = top + ' H' + width + ' V' + (z+shoulder) + ' L' + bottom.slice(1) + ' H0 V' + (y-shoulder) + ' Z'
  function cut(edge: typeof a, anchor: number, slope: number) {
    const start = Math.max(anchor + .6, edge.depth - edge.sag + .25)
    const end = Math.max(start, m)
    return { depth: edge.depth * alpha, start: start * alpha, control: Math.min(end, start + slope*dy)*alpha,
      handle: Math.max(start,end-handle)*alpha, end: end*alpha }
  }
  return { width, height, path, alpha, depth: a.depth, y, outline: top + ' ' + bottom,
    cutA: cut(a,left,a.slope), cutB: cut(b,right,b.slope), half: shoulder * alpha, throat: neck * alpha, bend: (shoulder-dy)*alpha }
}

/** 局部坐标下移除接触区。只作用于材质层，文字、命中区域和新外沿不参与裁切。 */
type Bridge = NonNullable<ReturnType<typeof glassBridge>>
export function contourCut(w: number, h: number, vertical: boolean, start: boolean,
  shape: Bridge, along = 1, across = 1) {
  const length = vertical ? h : w
  const mid = (vertical ? w : h) / 2
  const { half, throat, bend } = shape
  const cut = start ? shape.cutA : shape.cutB
  // 只在颈部延伸裁切，肩部沿连接曲线收窄，保留外侧的柔和投影。
  function point(x: number, y: number) {
    const out = (x - cut.depth) * along
    const u = start ? length + out : -out
    const v = mid + y * across
    return vertical ? [v,u].join(" ") : [u,v].join(" ")
  }
  const end = Math.max(cut.depth + 12, cut.end)
  return `M${point(0,-half)}L${point(cut.start,-half)}` +
    `C${point(cut.control,-bend)} ${point(cut.handle,-throat)} ${point(cut.end,-throat)}` +
    `L${point(end,-throat)}L${point(end,throat)}L${point(cut.end,throat)}` +
    `C${point(cut.handle,throat)} ${point(cut.control,bend)} ${point(cut.start,half)}L${point(0,half)}Z`
}
