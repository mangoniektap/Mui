/** @file Kotlin 液态玻璃的 AGSL 着色器与共享几何类型。 */
package com.mui.glass

import android.graphics.RuntimeShader

/** 本体档位：透明 / 玉白 / 灰膜 / 磨砂（与 web 版 body prop 一一对应） */
enum class GlassBody {
    /** 透明档：竖向灰层次 + 边缘明暗 */
    TRANSPARENT,

    /** 玉白档：整块纯白不透明 */
    JADE,

    /** 灰膜档：半透明灰，折射/色散/边缘高光全关 */
    GRAY,

    /** 柔化背面，斜面保留清晰折射。 */
    FROSTED,
}

/** 玻璃影子档位：与 shadow.css 的 --shadow-glass-* 一一对应 */
enum class GlassShadowLevel(val key: String) {
    NONE("none"),
    XS("xs"),
    SM("sm"),
    MD("md"),
    LG("lg"),
    XL("xl"),
}

/**
 * 一块玻璃的几何：中心 / 半宽 / 半高 / 圆角（均为 dp，相对画布左上角）。
 *
 * @param cx 中心 x（画布坐标）
 * @param cy 中心 y（画布坐标）
 * @param hw 半宽
 * @param hh 半高
 * @param radius 圆角半径（胶囊 = 半高）
 * @param bulge 常驻外鼓量（dp，四边等量）：自己算好进度时用
 * @param swell 按压外鼓系数 0..1：引擎乘 press-swell × 短边 × 按压进度
 */
data class LensShape(
    val cx: Float,
    val cy: Float,
    val hw: Float,
    val hh: Float,
    val radius: Float,
    val bulge: Float = 0f,
    val swell: Float = 0f,
)

/** 单块玻璃上限（与 web 版 SHAPE_MAX 一致） */
const val GLASS_SHAPE_MAX = 3

/**
 * 液态玻璃 AGSL 片元着色器：web 版 liquid-glass.tsx 的逐行移植。
 *
 * 对每个像素求圆角矩形 SDF，轮廓内依次：折射（边缘凸透镜 + 按压中心凹透镜）、
 * 色散（R/B 沿法线错开像素量）、本体（透明档竖向灰 / 玉白 / 平灰）、
 * 边缘（顶底高光 + 两侧暗边）。轮廓外画影子（SDF 高斯近似 = drop-shadow 语义）。
 *
 * 两条硬约束（改了等于没有色散）：
 *   1) uChroma 是像素量，不是倍率；
 *   2) R/B 只夹「相对 q 额外」的越界：q 自己越界是凹透镜缩小所需（放行），
 *      色散多出来的越界不夹会折出接缝彩环。
 *
 * 档位：TRANSPARENT / FROSTED 保留光学，JADE 为实色，GRAY 为半透膜。
 * 斜面带宽沿轮廓弧度分布（uSpan 给保持满值的固定段，之后收到顶底 0），
 * 凹透镜（全域）由 uCompress 常驻控制，透明档静止也能把背景导轨吸窄。
 */
object GlassShaderSource {
    val agsl: String = """
uniform shader uTex;
uniform float uHasInk;
uniform float2 uFrostBand;
uniform float uFrostAlpha;
uniform float2 uRes;

uniform float2 uCenter[3];
uniform float2 uHalf[3];
uniform float uRadius[3];
uniform float uBulge[3];

uniform float uBendBand;
uniform float2 uInkSpectrum;
uniform float uArcSpread;
uniform float uBend;
uniform float uCompress;
// 凹透镜常驻：强度只有 uCompress 一个来源，按压进度不参与光学
uniform float uChroma;
uniform float uSpan;
uniform float uDecay;
layout(color) uniform float4 uJadeColor;
uniform float uBody;
uniform float uGray;
uniform float uGrayTint;
uniform float uGrayEdgeFade;
layout(color) uniform float4 uGrayColor;
layout(color) uniform float4 uBodyColor;
uniform float uBodyShade;
uniform float uBodyPeak;
uniform float uBodyFadeX;
layout(color) uniform float4 uRimLight;
layout(color) uniform float4 uRimDark;
uniform float uRimTop;
uniform float uRimBottom;
uniform float uRimSide;
uniform float uRimWidth;
uniform float2 uMotionAxis;
uniform float uMotionAmp; // ε ≥ 0：放大轴恒为应变轴、另一轴恒收窄
uniform float uDpr;
uniform float uFill;
uniform float uAlpha;
// 必须是 layout(color)：Kotlin 侧用 setColorUniform 传 ARGB，
// 少了这个修饰符运行时会抛「attempting to set a color uniform using the non-color specific APIs」。
layout(color) uniform vec4 uShadowColor;
uniform float2 uShadowOffset;
uniform float uShadowBlur;

float sdRoundRect(float2 p, float2 h, float r) {
    float2 q = abs(p) - h + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float2 sdfNormal(float2 p, float2 h, float r) {
    float e = 1.0;
    float gx = sdRoundRect(p + float2(e, 0.0), h, r) - sdRoundRect(p - float2(e, 0.0), h, r);
    float gy = sdRoundRect(p + float2(0.0, e), h, r) - sdRoundRect(p - float2(0.0, e), h, r);
    return normalize(float2(gx, gy) + float2(1e-5));
}

// 图层上下分别录制背面和文字。夹到各自边缘的像素中心，保持与 Web 纹理夹取一致。
half4 sampleLayer(float2 p, float originY) {
    return uTex.eval(clamp(p, float2(0.5), uRes - 0.5) + float2(0.0, originY));
}

half4 main(float2 p) {
    if (p.x < 0.0 || p.y < 0.0 || p.x >= uRes.x || p.y >= uRes.y) return half4(0.0);
    float4 col = sampleLayer(p, 0.0);

    float a = 0.0;
    float shadowAcc = 0.0;
    float sigma = max(uShadowBlur, 0.001);

    for (int i = 0; i < 3; i++) {
        float bw = uHalf[i].x + uBulge[i];
        float bh = uHalf[i].y + uBulge[i];
        float2 v = p - uCenter[i];
        float2 vv = v;
        float2 motionScale = float2(1.0);
        if (uArcSpread > 0.0) {
            float stretch = max(0.5, 1.0 + uMotionAmp);
            motionScale = float2(1.0 / stretch, stretch + 0.45 * max(0.0, uMotionAmp));
            vv = v * motionScale;
        } else if (uMotionAmp > 0.0005) {
            // 保体积应变 s·t=1；s 由这块玻璃在画布里的真实余量封顶。
            // 画布外扩只按按压外鼓预算，uBulge 已吃掉大半，惯性再放大就会被切平。
            // 放大侧按 s 封顶，收缩侧仍按**原始 sWant** 走：余量不足时形变不会整个
            // 消失，只是由「拉长」变成「变窄」——不越界，流体感也还在。
            float2 hv = float2(bw, bh);
            float2 growAxis = uMotionAxis; // ε ≥ 0，放大轴恒为应变轴
            float sWant = 1.0 + uMotionAmp;
            float2 room = max(min(uCenter[i], uRes - uCenter[i]) - hv, float2(0.0));
            float halfGrow = dot(growAxis, hv);
            float roomGrow = dot(growAxis, room);
            float s = min(sWant, 1.0 + roomGrow / max(halfGrow, 0.001));
            motionScale = mix(float2(sWant), float2(1.0 / s), growAxis);
            vv = v * motionScale;
        }
        float br = uRadius[i] + uBulge[i];
        float sd = sdRoundRect(vv, float2(bw, bh), br);

        // 以 SDF 近似模糊轮廓遮罩。偏移用屏幕坐标，拖动形变时阴影偏移仍保持同一距离。
        if (uShadowColor.a > 0.0) {
            float sdShadow = sdRoundRect((v - uShadowOffset) * motionScale, float2(bw, bh), br);
            float blurCoverage = 1.0 / (1.0 + exp(clamp(1.7 * sdShadow / sigma, -16.0, 16.0)));
            shadowAcc = max(shadowAcc, uShadowColor.a * blurCoverage);
        }

        float cov = 1.0 - smoothstep(-0.6 * uDpr, 0.6 * uDpr, sd);
        if (cov > 0.0) {
            float depth = max(-sd, 0.0);
            float mn = max(min(bw, bh), 0.001);
            float bevel = max(mn * uBendBand, 0.001);
            // 玉和灰膜逐渐退出光学，磨砂保留边缘光学
            float opt = 1.0 - max(uBody, uGray);
            float2 n = sdfNormal(vv, float2(bw, bh), br);

            // 斜面带宽沿轮廓弧度：固定段（y 轴投影 = uSpan × 全高）保持满带宽，
            // 之后按法线角度收到 0。单参数 atan —— SkSL 没有可靠的 atan(y,x) 重载。
            float th = atan(abs(n.y) / max(abs(n.x), 0.0001));
            float th0 = asin(clamp(uSpan, 0.0, 1.0));
            // 收窄进度 t：0 = 固定段末尾，1 = 顶 / 底。归零位置由 uDecay 控制：
            // k=0.5 → 顶底归零；k>0.5 → 更早归零；k<0.5 → 顶底仍有残余
            float t = clamp((th - th0) / max(1.5707963 - th0, 0.0001), 0.0, 1.0);
            float k = clamp(uDecay, 0.05, 0.95);
            float tEnd = (1.0 - k) / k;
            float s = clamp(t / tEnd, 0.0, 1.0);
            float taper = 1.0 - s * s * (3.0 - 2.0 * s);
            float wRaw = clamp(1.0 - depth / bevel, 0.0, 1.0);
            float w = wRaw * wRaw * (3.0 - 2.0 * wRaw) * taper;
            float m = 1.0 + uBend * w * opt;
            // 凹透镜常驻，强度只有 uCompress 一个来源；范围覆盖整个玻璃内部。
            // 只给中心的话斜面圈会被凸透镜独占，轨道反而比玻璃外宽
            float mc = 1.0 - uCompress * opt;
            mc = max(mc, 0.25);
            float shift = length(vv) * (1.0 - 1.0 / m);

            float o = uChroma * opt * taper * smoothstep(0.0, 0.35, wRaw);
            float2 q = vv / mc - n * shift;
            // 只夹色散相对 q 额外造成的越界；q 自己越界是凹透镜缩小所需，
            // 全域压缩下斜面圈的 q 也会越界，整体夹回会让 R/B 停在原处、只有 G 缩小
            float2 tapR = q + n * (o * 0.5);
            float2 tapB = q - n * (o * 0.5);
            float2 hv = float2(bw, bh);
            float overQ = max(sdRoundRect(q, hv, br), 0.0);
            tapR -= n * max(max(sdRoundRect(tapR, hv, br), 0.0) - overQ, 0.0) * w;
            tapB -= n * max(max(sdRoundRect(tapB, hv, br), 0.0) - overQ, 0.0) * w;
            float frostWidth = min(mn * max(0.0, uFrostBand.x), uFrostBand.y);
            float frostT = frostWidth > 0.0 ? clamp(1.0 - depth / frostWidth, 0.0, 1.0) : 0.0;
            float frostRamp = smoothstep(0.0, 0.82, frostT);
            if (uFrostBand.x >= 0.0) {
                float frostShift = frostWidth * min(0.49, 0.3 + 0.4 * uBend) * frostT * frostT;
                float frostSpread = 0.28 * uChroma * frostRamp;
                q = v - n * frostShift / motionScale;
                tapR = q + n * frostSpread / motionScale;
                tapB = q - n * frostSpread / motionScale;
            } else if (uArcSpread > 0.0) {
                // 与 Web 一致，沿胶囊弧面单调回采，笔画不会在边缘折返。
                float side = smoothstep(0.05, 0.85, abs(n.x));
                float profile = clamp(1.0 - depth / (bevel * mix(0.55, 1.15, side)), 0.0, 1.0);
                float incident = 0.96 * profile * mix(0.26, 1.0, side);
                float bend = mn * (0.4 + uBend) * tan(asin(incident) - asin(incident / 1.5));
                float band = mn * uArcSpread;
                float arcT = clamp(1.0 - depth / band, 0.0, 1.0);
                float arc = arcT * arcT * arcT * (1.0 - 0.5 * arcT);
                float fan = smoothstep(0.08, 0.74, abs(n.x));
                float ramp = smoothstep(0.0, 1.0, arcT);
                float spread = mix(0.5 * uChroma * pow(profile, 0.8) * mix(0.25, 1.0, side),
                    uChroma * 0.28 * ramp, fan);
                float compression = (uHasInk > 0.0 ? 0.0 : uCompress) * smoothstep(0.6, 0.9, abs(vv.y) / bh);
                float2 rail = float2(0.0, vv.y * (1.0 / max(1.0 - compression, 0.25) - 1.0));
                float arcShift = mix(bend, band * arc * min(0.99, 0.6 + uBend), fan);
                q = v + (rail * (1.0 - fan * ramp) - n * arcShift) * opt / motionScale;
                tapR = q + n * spread * opt / motionScale;
                tapB = q - n * spread * opt / motionScale;
            }
            half4 trackR = sampleLayer(uCenter[i] + tapR, 0.0);
            half4 trackG = sampleLayer(uCenter[i] + q, 0.0);
            half4 trackB = sampleLayer(uCenter[i] + tapB, 0.0);
            // AGSL 读取预乘颜色。半透明边缘按中心覆盖率收回色散，避免 RGB 越过 alpha。
            float sharedCoverage = min(trackG.a, min(trackR.a, trackB.a));
            float3 dispersed = float3(trackR.r, trackG.g, trackB.b);
            float3 sc = mix(trackG.rgb, dispersed, sharedCoverage);
            float3 opacity = float3(trackG.a);
            // 内容层只走凸透镜位移，不除 mc：文字 / 图标折射但不缩小。
            // 色散两层都要做：彩边主要来自文字这种高对比边缘，只给背景层分通道会看不见
            if (uHasInk > 0.5) {
                float2 qInk = vv - n * shift;
                float2 inkR = qInk + n * (o * 0.5);
                float2 inkB = qInk - n * (o * 0.5);
                float overInk = max(sdRoundRect(qInk, hv, br), 0.0);
                inkR -= n * max(max(sdRoundRect(inkR, hv, br), 0.0) - overInk, 0.0) * w;
                inkB -= n * max(max(sdRoundRect(inkB, hv, br), 0.0) - overInk, 0.0) * w;
                // 三通道各自合成：R/B 用自己错位位置的 ink 覆盖度。
                // 共用中心 alpha 会把错位造成的覆盖差异统一裁掉，色散就没了
                if (uArcSpread > 0.0) {
                    float2 zoom = v * (0.105 * smoothstep(0.0, 0.55 * mn, depth) * opt);
                    qInk = q - zoom;
                    inkR = qInk + (tapR - q) * uInkSpectrum.x;
                    inkB = qInk + (tapB - q) * uInkSpectrum.x;
                }
                half4 inkR4 = sampleLayer(uCenter[i] + inkR, uRes.y);
                half4 inkG4 = sampleLayer(uCenter[i] + qInk, uRes.y);
                half4 inkB4 = sampleLayer(uCenter[i] + inkB, uRes.y);
                float3 inkRGB = float3(inkR4.r, inkG4.g, inkB4.b);
                float3 inkOpacity = float3(inkR4.a, inkG4.a, inkB4.a);
                if (uArcSpread > 0.0 && length(inkR - qInk) > 0.1) {
                    half4 warm = sampleLayer(uCenter[i] + mix(qInk, inkR, 0.52), uRes.y);
                    half4 cool = sampleLayer(uCenter[i] + mix(qInk, inkB, 0.52), uRes.y);
                    inkRGB = mix(inkRGB, float3(warm.r, (warm.g + cool.g) * 0.5, cool.b), 0.32);
                    inkOpacity = mix(inkOpacity, float3(warm.a, (warm.a + cool.a) * 0.5, cool.a), 0.32);
                }
                inkOpacity = mix(float3(inkG4.a), inkOpacity, uInkSpectrum.y);
                // AGSL 样本是预乘颜色。直接做 over，避免文字的半透明边缘再乘一次 alpha。
                sc = sc * (1.0 - inkOpacity) + mix(inkG4.rgb, inkRGB, uInkSpectrum.y);
                opacity = mix(opacity, float3(1.0), inkOpacity);
            }

            float vt = clamp((vv.y + bh) / max(2.0 * bh, 0.001), 0.0, 1.0);
            float pk = clamp(uBodyPeak, 0.05, 0.95);
            float thick = mix(
                smoothstep(0.0, pk, vt),
                1.0 - smoothstep(pk, 1.0, vt),
                step(pk, vt)
            );
            float sideIn = clamp(1.0 - depth / max(bevel, 0.001), 0.0, 1.0);
            sideIn = sideIn * sideIn;
            thick = thick * (1.0 - uBodyFadeX * sideIn * abs(n.x));
            // 中央透光，厚度着色集中在弧面，避免整块出现横向灰带。
            float bevelWeight = 1.0 - smoothstep(0.0, max(bevel, 0.001), depth);
            float tint = mix(uFrostAlpha, 1.0, uBodyShade * thick * (0.16 + 0.84 * bevelWeight)) * opt;
            sc = mix(sc, uBodyColor.rgb, tint);
            opacity = mix(opacity, float3(1.0), tint);

            float rim = 1.0 - smoothstep(0.0, max(uRimWidth, 0.5) * uDpr, depth);
            rim = rim * rim;
            // 左上方入射光与右下方反光沿轮廓法线连续变化。
            float incidence = dot(n, float2(-0.6, -0.8));
            float nUp = pow(max(incidence, 0.0), 2.0);
            float nDn = pow(max(-incidence, 0.0), 2.0);
            float nSide = 0.45 * abs(n.x) * (1.0 - abs(incidence));
            float topLight = clamp(rim * nUp * uRimTop * opt, 0.0, 1.0);
            float bottomLight = clamp(rim * nDn * uRimBottom * opt, 0.0, 1.0);
            float sideShade = clamp(rim * nSide * uRimSide * opt, 0.0, 1.0);
            sc = mix(sc, uRimLight.rgb, topLight);
            sc = mix(sc, uRimLight.rgb, bottomLight);
            sc = mix(sc, uRimDark.rgb, sideShade);

            if (uArcSpread > 0.0 && uHasInk > 0.0) {
                // A continuous inner caustic separated from the rim by a soft occlusion band.
                float edge = depth / uDpr;
                float lip = clamp(0.065 * mn / uDpr, 1.25, 2.25);
                float glint = 1.0 - smoothstep(0.0, 1.05, abs(edge - lip));
                float hollow = smoothstep(0.0, lip, edge) * (1.0 - smoothstep(lip, 3.5 * lip, edge));
                float crown = smoothstep(0.0, lip, edge) * (1.0 - smoothstep(lip, 0.48 * mn / uDpr + lip, edge));
                float shade = (hollow * 0.036 + crown * 0.072 * max(-n.y, 0.0)) * opt;
                float gleam = glint * (0.24 + 0.30 * nUp + 0.16 * nDn) * opt;
                float gain = glint * (0.38 + 0.48 * incidence * incidence) * opt;
                sc = mix(sc * (1.0 - shade), trackG.rgb, gleam);
                sc = min(sc + trackG.rgb * (0.22 * gain), float3(1.0));
                opacity = mix(1.0 - (1.0 - opacity) * (1.0 - shade), float3(trackG.a), gleam);
            }
            sc = mix(sc, uJadeColor.rgb, uBody);
            float grayTint = uGrayTint * (1.0 - uGrayEdgeFade * smoothstep(0.0, 0.58 * mn, depth));
            sc = mix(sc, uGrayColor.rgb, grayTint);
            opacity = 1.0 - (1.0 - opacity) * (1.0 - topLight) * (1.0 - bottomLight) * (1.0 - sideShade)
                * (1.0 - uBody) * (1.0 - grayTint);

            float coverage = max(opacity.r, max(opacity.g, opacity.b));
            col = mix(col, float4(min(sc, float3(coverage)), coverage), cov);
            a = max(a, cov);
        }
    }

    if (uFill > 0.5) {
        // 整条轨道由着色器绘制时，保留透明区域下方的玻璃阴影。
        float4 under = float4(uShadowColor.rgb * shadowAcc, shadowAcc);
        return half4(col + under * (1.0 - col.a));
    }
    // 影子垫底、玻璃盖上面（over 合成，premultiplied）
    float4 glass = col * (a * uAlpha);
    float4 shadow = float4(uShadowColor.rgb * shadowAcc, shadowAcc);
    return half4(glass + shadow * (1.0 - glass.a));
}
""".trimIndent()

    /** 编译一次（API 33+）；uniform 之后逐帧热更新 */
    fun compile(): RuntimeShader = RuntimeShader(agsl)
}
