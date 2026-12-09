@group(0) @binding(6) var coastRegions: texture_2d<f32>;

const COAST_DAY_SECONDS = 48.0;
const COAST_TAU = 6.283185307;
const COAST_HORIZON = 0.3053;

fn coastLuminance(color: vec3f) -> f32 {
    return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

fn coastSky(
    uv: vec2f, source: vec3f, solarX: f32, ambientLight: f32, daylight: f32,
) -> vec3f {
    let horizon = smoothstep(0.0, COAST_HORIZON, uv.y);
    let cloudDetail = coastLuminance(source) - mix(0.51, 0.64, horizon);
    let night = mix(vec3f(0.024, 0.042, 0.088), vec3f(0.132, 0.176, 0.251), horizon)
        + cloudDetail * vec3f(0.24, 0.28, 0.38);
    let day = mix(vec3f(0.285, 0.508, 0.713), vec3f(0.651, 0.751, 0.812), horizon)
        + cloudDetail * vec3f(0.90, 0.77, 0.63);
    let distanceToSun = (uv.x - solarX) / 0.31;
    let glow = pow(horizon, 1.85) * exp(-distanceToSun * distanceToSun);
    let dawn = mix(night, day, 0.42) + glow * vec3f(0.39, 0.18, 0.094);
    let dusk = source * vec3f(0.94, 0.89, 0.92);
    let twilightSky = mix(dawn, dusk, smoothstep(0.29, 0.72, solarX));
    return mix(mix(night, twilightSky, ambientLight), day, daylight);
}

fn coastTerrain(source: vec3f, ambientLight: f32, daylight: f32) -> vec3f {
    let night = source * vec3f(0.30, 0.41, 0.59) + vec3f(0.009, 0.017, 0.032);
    let day = source * vec3f(1.09, 1.16, 1.16) + vec3f(0.035, 0.054, 0.064);
    let dusk = source * vec3f(0.87, 0.84, 0.86);
    return mix(mix(night, dusk, ambientLight), day, daylight);
}

fn coastStars(uv: vec2f, orbitPhase: f32, softness: f32) -> f32 {
    let sky = uv * vec2f(scene.paintingAspect, 1.0);
    let spacing = vec2f(52.0, 54.0);
    let cell = floor(sky * spacing);
    let seed = valueNoiseHash(cell + vec2f(34.0, 51.0));
    let center = (cell + 0.17 + 0.66 * vec2f(seed, valueNoiseHash(cell + vec2f(8.0, 63.0)))) / spacing;
    let distance = length(sky - center);
    let radius = mix(0.0003, 0.0010, seed);
    let star = 1.0 - smoothstep(radius * 0.3, radius + softness * 0.55, distance);
    return star * smoothstep(0.85, 0.98, seed) * (0.89 + 0.11 * cos(orbitPhase * 3.0 + seed * 95.0));
}

fn coastMoon(normalized: vec2f) -> vec3f {
    let mare = 0.67 * valueNoise(normalized * 2.5 + 7.3) + 0.33 * valueNoise(normalized * 6.3 + 22.6);
    let pigment = smoothstep(0.30, 0.70, mare) * 0.28;
    let limb = smoothstep(0.75, 1.08, length(normalized)) * 0.12;
    return vec3f(0.86, 0.90, 0.94) - (pigment + limb) * vec3f(1.0, 0.97, 0.91);
}

fn coastReflection(
    uv: vec2f, center: f32, depth: f32, swell: f32, chop: f32, glint: f32,
) -> f32 {
    let width = mix(0.008, 0.115, pow(depth, 0.69));
    let horizontal = (uv.x - center + width * 0.32 * swell) / width;
    let trail = exp(-horizontal * horizontal * 1.82);
    let highlights = smoothstep(-0.04, 0.81, swell * 0.45 + chop * 0.55 + glint * 0.28);
    return trail * (0.065 + highlights * 0.935);
}

/** @brief 以透视深度和波向推动水面，高光沿水波断开，礁石附近退回原图采样。 */
fn coastWater(
    uv: vec2f, original: vec3f, motionMask: f32, phase: f32, ambientLight: f32, daylight: f32,
    sun: vec2f, moon: vec2f, sunStrength: f32, moonStrength: f32,
) -> vec3f {
    let depth = smoothstep(COAST_HORIZON, 0.95, uv.y);
    let axis = textureSampleLevel(strokeField, paintingSampler, uv, 0.0).r;
    let perspective = log(max(0.025, uv.y - COAST_HORIZON + 0.041));
    let swell = sin(perspective * 59.0 + uv.x * 18.0 + sin(27.0 * uv.x - 5.0 * depth) - phase * 21.0);
    let chop = sin(perspective * 153.0 - uv.x * 93.0 + sin(121.0 * uv.x + depth * 19.0) - phase * 34.0);
    let crossChop = sin(perspective * 109.0 + uv.x * 113.0 + depth * 37.0 - phase * 29.0);
    let breakup = valueNoise(vec2f(uv.x * 68.0, uv.y * 99.0));
    let motion = motionMask * min(scene.animationIntensity, 2.0);
    let waveShift = (swell * vec2f(0.0012, 0.0015) + chop * vec2f(-0.00055, 0.00068))
        * (0.20 + depth * 0.80) * (0.30 + breakup * 0.70) * motion;
    let waterSample = textureSampleLevel(painting, paintingSampler, uv + waveShift, 0.0).rgb;
    let water = coastTerrain(mix(original, waterSample, motionMask), ambientLight, daylight);

    let fineChop = (chop * 0.66 + crossChop * 0.34) * (0.45 + 0.55 * breakup);
    let waveLight = (0.28 * swell + 0.72 * fineChop) * (0.4 + 0.6 * axis)
        * mix(0.004, 0.024, depth) * mix(0.53, 1.0, ambientLight) * motion;
    let textureLight = (coastLuminance(waterSample) - 0.32) * 2.0;
    let sunTrail = coastReflection(uv, sun.x, depth, swell, fineChop, textureLight);
    let moonTrail = coastReflection(uv, moon.x, depth, swell, fineChop, textureLight);
    let sunTone = mix(vec3f(0.92, 0.44, 0.14), vec3f(0.45, 0.50, 0.51), daylight);
    return water + waveLight * vec3f(0.72, 0.90, 1.0)
        + sunTrail * sunTone * sunStrength
        + moonTrail * vec3f(0.30, 0.45, 0.63) * moonStrength * 0.41;
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    let viewportAspect = scene.resolution.x / scene.resolution.y;
    let cover = min(vec2f(viewportAspect / scene.paintingAspect, scene.paintingAspect / viewportAspect), vec2f(1.0));
    let uv = (position.xy / scene.resolution - 0.5) * cover + 0.5;
    let pixelSize = cover / scene.resolution;
    let source = samplePainting(uv, pixelSize);
    if (scene.time <= 0.0 || scene.animationIntensity <= 0.0) {
        return vec4f(source, 1.0);
    }

    // 地平线附近放慢日月视运动。以太阳高度统一控制环境光，太阳落下后仍保留长段暮光。
    let phase = fract(0.42 + scene.time / COAST_DAY_SECONDS) * COAST_TAU;
    let orbit = phase - 0.36 * sin(2.0 * phase);
    let altitude = sin(orbit);
    let elevation = altitude * 53.0;
    let ambientLight = smoothstep(-25.0, 11.0, elevation);
    let daylight = smoothstep(4.0, 28.0, elevation);
    let nightfall = 1.0 - smoothstep(-22.0, -5.0, elevation);
    let sunStrength = smoothstep(-3.0, 10.0, elevation);
    let moonStrength = nightfall * smoothstep(0.01, 0.39, -altitude);
    let sun = vec2f(0.511 - 0.316 * cos(orbit), COAST_HORIZON - 0.145 * altitude);
    let moon = vec2f(0.525 + 0.289 * cos(orbit), COAST_HORIZON + 0.175 * altitude);
    let regions = textureSampleLevel(coastRegions, paintingSampler, uv, 0.0).rgb;

    let distantHaze = (1.0 - smoothstep(0.008, 0.098, abs(uv.y - COAST_HORIZON)))
        * smoothstep(0.18, 0.60, uv.x);
    let hazeColor = coastLuminance(source) * vec3f(0.90, 0.99, 1.10);
    let terrainSource = mix(source, hazeColor, distantHaze * (0.19 + 0.63 * max(daylight, nightfall)));
    let land = coastTerrain(terrainSource, ambientLight, daylight);
    var color = land;
    if (regions.g > 0.0) {
        let water = coastWater(uv, source, regions.b, phase, ambientLight, daylight, sun, moon, sunStrength, moonStrength);
        color = mix(color, water, regions.g * (1.0 - 0.70 * distantHaze));
    }
    if (regions.r > 0.0) {
        let shapeScale = vec2f(scene.paintingAspect, 1.0);
        let sunOffset = (uv - sun) * shapeScale;
        let moonOffset = (uv - moon) * shapeScale;
        let sunDistance = length(sunOffset);
        let moonDistance = length(moonOffset);
        let edge = pixelSize.y * 0.58;
        let sunRadius = 0.009;
        let moonRadius = 0.012;
        let sunDisk = 1.0 - smoothstep(sunRadius - edge, sunRadius + edge, sunDistance);
        let moonDisk = 1.0 - smoothstep(moonRadius - edge, moonRadius + edge, moonDistance);
        let stars = coastStars(uv, phase, pixelSize.y) * nightfall * (1.0 - smoothstep(0.17, 0.30, uv.y));
        let sunGlow = exp(-sunDistance * 26.0) * sunStrength;
        let moonGlow = exp(-moonDistance * 65.0) * moonStrength;
        var sky = coastSky(uv, source, sun.x, ambientLight, daylight);
        sky += vec3f(0.45, 0.51, 0.59) * stars + vec3f(0.37, 0.19, 0.065) * sunGlow
            + vec3f(0.15, 0.17, 0.21) * moonGlow;
        sky = mix(sky, mix(vec3f(1.0, 0.77, 0.38), vec3f(1.0, 0.96, 0.81), ambientLight), sunDisk);
        sky = mix(sky, coastMoon(moonOffset / moonRadius), moonDisk * smoothstep(0.0, 0.21, -altitude));
        color = mix(color, sky, regions.r);
    }
    return vec4f(clamp(mix(source, color, smoothstep(0.0, 1.9, scene.time)), vec3f(0.0), vec3f(1.0)), 1.0);
}
