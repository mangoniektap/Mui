export type GlassBody = "transparent" | "jade" | "gray" | "frosted"

/** 只有磨砂柔化背景。灰膜和玉的透明度分别由原有换档通道管理。 */
export function frostOptics(body: GlassBody, blur: number, alpha: number, edge: number) {
  return body === "frosted"
    ? { blur: Math.max(0, blur), alpha: Math.max(0, Math.min(alpha, 1)), edge: Math.max(0, Math.min(edge, 1)) }
    : { blur: 0, alpha: 0, edge: 0 }
}

/** 两个端点按预乘透明度混合，避免灰色权重与整层透明度相乘后在中途变深。 */
export function grayBlend(gray: number, restAlpha: number) {
  const contribution = gray * restAlpha;
  const alpha = (1 - gray) + contribution;
  return { alpha, tint: alpha > 0 ? contribution / alpha : 0 };
}

/** 两条独立通道均为零时是透明玻璃。灰态和玉态各自直接过渡到透明。 */
export function glassMaterial(
  restBody: "jade" | "gray", pressed: boolean, bodyProgress?: number | string, jadeColor?: string,
) {
  const amount = bodyProgress === undefined ? (pressed ? 0 : 1)
    : typeof bodyProgress === "number" ? 1 - Math.min(1, Math.max(0, bodyProgress))
    : `clamp(0, 1 - ${bodyProgress}, 1)`;
  return {
    "--glass-jade": restBody === "jade" ? amount : 0,
    "--glass-gray": restBody === "gray" ? amount : 0,
    "--glass-jade-color": jadeColor ?? "white",
    transition: bodyProgress === undefined
      ? "--glass-jade var(--glass-body-duration) ease-out, --glass-gray var(--glass-body-duration) ease-out"
      : undefined,
  }
}
