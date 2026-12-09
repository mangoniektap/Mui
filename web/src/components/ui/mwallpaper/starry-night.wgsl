// 梵高《星夜》（1889）原作纹理来自 MoMA 馆藏图像。
// https://www.moma.org/collection/works/79802

const BRUSH_TRAVEL: f32 = 0.0065;
const PASS_SECONDS: f32 = 7.6;

// 给没有正反的纹理方向定传播方向。旋涡仅提供顺时针或逆时针的参考。
fn spiralGuide(uv: vec2f, center: vec2f, size: vec2f, inward: f32, influence: f32) -> vec3f {
    let local = (uv - center) / size;
    let radius = length(local);
    let tangent = (vec2f(-local.y, local.x) - inward * local) * size;
    let pictureTangent = tangent * vec2f(scene.paintingAspect, 1.0);
    let weight = influence * exp(-radius * radius * 1.65) * smoothstep(0.10, 0.37, radius);
    let direction = pictureTangent / max(length(pictureTangent), 0.0001);
    return vec3f(direction * weight, weight);
}

// 沿着原画的山脊和柏树轮廓，在交界处渐弱，保住前景的笔触。
fn skyMask(uv: vec2f) -> f32 {
    let hillside = 0.726 - 0.105 * smoothstep(0.36, 0.66, uv.x)
        - 0.121 * smoothstep(0.73, 0.98, uv.x);
    let sky = 1.0 - smoothstep(hillside - 0.06, hillside - 0.012, uv.y);

    let treeLeft = 0.190 - 0.051 * smoothstep(0.25, 0.37, uv.y)
        + 0.015 * smoothstep(0.43, 0.53, uv.y) - 0.028 * smoothstep(0.53, 0.74, uv.y);
    let treeRight = 0.209 + 0.044 * smoothstep(0.17, 0.46, uv.y)
        + 0.048 * smoothstep(0.45, 0.57, uv.y) + 0.10 * smoothstep(0.55, 0.74, uv.y);
    let cypress = smoothstep(0.04, 0.085, uv.y)
        * smoothstep(treeLeft - 0.023, treeLeft - 0.008, uv.x)
        * (1.0 - smoothstep(treeRight + 0.005, treeRight + 0.025, uv.x));

    let margin = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    return sky * (1.0 - cypress) * smoothstep(0.012, 0.058, margin);
}

fn skyGuide(uv: vec2f) -> vec2f {
    let smallerEye = vec2f(0.676, 0.481);
    let smallerRadius = vec2f(0.119, 0.143);
    let distanceToSmallerEye = length((uv - smallerEye) / smallerRadius);
    let mainInfluence = mix(0.29, 1.40, smoothstep(0.53, 1.14, distanceToSmallerEye));
    let vortices = spiralGuide(uv, vec2f(0.519, 0.346), vec2f(0.244, 0.258), 0.15, mainInfluence)
        + spiralGuide(uv, smallerEye, smallerRadius, 0.19, 1.28);
    let halos = spiralGuide(uv, vec2f(0.114, 0.051), vec2f(0.082, 0.093), 0.0, 0.45)
        + spiralGuide(uv, vec2f(0.356, 0.529), vec2f(0.102, 0.122), 0.0, 0.48)
        + spiralGuide(uv, vec2f(0.901, 0.193), vec2f(0.135, 0.204), 0.0, 1.07);

    let upper = 1.0 - smoothstep(0.13, 0.31, uv.y);
    let westSlope = 1.4 * cos((uv.x - 0.032) * 14.0);
    let eastSlope = mix(-0.22, -1.02, smoothstep(0.52, 0.96, uv.x));
    let slope = mix(mix(westSlope, eastSlope, smoothstep(0.24, 0.43, uv.x)), -0.18, upper);
    let cloudTangent = normalize(vec2f(scene.paintingAspect, slope));
    let cloudWeight = 0.62 * (1.0 - smoothstep(0.14, 0.93, vortices.z + halos.z));
    let tangent = vortices.xy + halos.xy + cloudTangent * cloudWeight;
    return tangent / max(length(tangent), 0.001);
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    let ratio = scene.resolution.x / scene.resolution.y / scene.paintingAspect;
    let cover = min(vec2f(ratio, 1.0 / ratio), vec2f(1.0));
    let uv = (position.xy / scene.resolution - 0.5) * cover + 0.5;
    let pixelSize = cover / scene.resolution;

    let base = samplePainting(uv, pixelSize);
    let time = scene.time;
    let intensity = scene.animationIntensity;
    let motion = skyMask(uv) * smoothstep(0.0, 2.8, time);
    if (motion == 0.0 || intensity == 0.0) {
        return vec4f(base, 1.0);
    }

    let tangent = strokeTangent(uv, skyGuide(uv));
    let travel = BRUSH_TRAVEL * motion * intensity;
    let phase = fract(time / PASS_SECONDS + 0.53 + dot(uv, vec2f(-0.38, 0.24)));
    let nextPhase = fract(phase + 0.5);
    let window = sin(phase * 3.14159265);
    let firstPosition = followStroke(uv, tangent, travel * (2.0 * phase - 1.0));
    let secondPosition = followStroke(uv, tangent, travel * (2.0 * nextPhase - 1.0));
    let first = textureSampleLevel(painting, paintingSampler, firstPosition, 1.0).rgb;
    let second = textureSampleLevel(painting, paintingSampler, secondPosition, 1.0).rgb;

    // 细颗粒留在底画上，略补偿预滤层减弱的笔触对比度。
    let stillPigment = textureSampleLevel(painting, paintingSampler, uv, 1.0).rgb;
    let pigmentChange = mix(second, first, window * window) - stillPigment;
    return vec4f(base + pigmentChange * (motion * 0.90), 1.0);
}
