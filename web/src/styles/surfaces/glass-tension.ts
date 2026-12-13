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
    return { depth: Math.max(radius - x + .45, 1.65, 1 - gap/2), slope: arc / x }
  }
  const a = edge(sideA/2, flatA), b = edge(sideB/2, flatB)
  const width = gap + a.depth + b.depth
  const m = width / 2
  const height = 2 * shoulder + Math.abs(offset) + 2
  const center = height / 2
  const y = center - offset / 2, z = center + offset / 2
  const dy = Math.min((shoulder-neck)*.78, m*.75/Math.max(.001,a.slope,b.slope))
  const x1 = a.slope * dy, x2 = width - b.slope * dy
  const top = 'M0 ' + (y-shoulder) +
    ' C' + [x1,y-shoulder+dy,m*.64,center-neck,m,center-neck].join(' ') +
    ' S' + [x2,z-shoulder+dy,width,z-shoulder].join(' ')
  const bottom = 'M' + width + ' ' + (z+shoulder) +
    ' C' + [x2,z+shoulder-dy,m*1.36,center+neck,m,center+neck].join(' ') +
    ' S' + [x1,y+shoulder-dy,0,y+shoulder].join(' ')
  // 原来的相对圆弧由两端同时裁掉。填充闭合到切面，只描新外沿。
  const path = top + ' L' + bottom.slice(1) + ' Z'
  return { width, height, path, alpha, depth: a.depth, y, outline: top + ' ' + bottom,
    cutA: a.depth * alpha, cutB: b.depth * alpha, half: shoulder * alpha }
}

/** 局部坐标下移除接触区。只作用于材质层，文字、命中区域和新外沿不参与裁切。 */
export function contourCut(w: number, h: number, vertical: boolean, start: boolean, depth: number, half: number) {
  const length = vertical ? h : w
  const mid = (vertical ? w : h) / 2
  const from = start ? length - depth : -12
  const to = start ? length + 12 : depth
  const [l,t,r,b] = vertical ? [mid-half,from,mid+half,to] : [from,mid-half,to,mid+half]
  return `M${l} ${t}H${r}V${b}H${l}Z`
}
