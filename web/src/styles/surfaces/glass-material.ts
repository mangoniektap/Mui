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
