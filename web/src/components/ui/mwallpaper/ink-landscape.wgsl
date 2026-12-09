// 烟岚：松枝随风轻摆，山间薄雾顺谷地飘动，江面移动淡墨水纹。

@group(0) @binding(6) var pineLayers: texture_2d<f32>;

fn mistBand(uv: vec2f, center: f32, slope: f32, width: f32) -> f32 {
    let valley = center + slope * (uv.x - 0.5) + 0.019 * sin(uv.x * 10.0);
    let distance = abs(uv.y - valley);
    return 1.0 - smoothstep(width * 0.35, width, distance);
}

// 三张预乘透明图按底画补片、上枝、下枝排列，对齐原画左上角。
fn pinePatch(pixel: vec2f, index: f32) -> vec4f {
    let atlasSize = vec2f(textureDimensions(pineLayers));
    let patchSize = vec2f(atlasSize.x / 3.0, atlasSize.y);
    if (any(pixel < vec2f(0.0)) || any(pixel >= patchSize)) {
        return vec4f(0.0);
    }
    let local = clamp(pixel, vec2f(0.5), patchSize - 0.5);
    let atlasPosition = (local + vec2f(index * patchSize.x, 0.0)) / atlasSize;
    return textureSampleLevel(pineLayers, paintingSampler, atlasPosition, 0.0);
}

fn turnedBranch(pixel: vec2f, root: vec2f, angle: f32, index: f32) -> vec4f {
    let local = pixel - root;
    let cosine = cos(angle);
    let sine = sin(angle);
    let source = vec2f(local.x * cosine + local.y * sine, -local.x * sine + local.y * cosine);
    return pinePatch(source + root, index);
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    let ratio = scene.resolution.x / scene.resolution.y / scene.paintingAspect;
    let cover = min(vec2f(ratio, 1.0 / ratio), vec2f(1.0));
    let uv = (position.xy / scene.resolution - 0.5) * cover + 0.5;
    let pixelSize = cover / scene.resolution;
    let base = samplePainting(uv, pixelSize);
    let time = scene.time;
    let motion = smoothstep(0.0, 1.3, time) * scene.animationIntensity;
    if (motion == 0.0) {
        return vec4f(base, 1.0);
    }

    let pigment = textureSampleLevel(painting, paintingSampler, uv, 1.0).rgb;
    let lightness = dot(pigment, vec3f(0.2126, 0.7152, 0.0722));
    let openValley = smoothstep(0.33, 0.49, uv.x) * (1.0 - smoothstep(0.97, 1.0, uv.x));
    let mistArea = max(
        mistBand(uv, 0.37, -0.23, 0.104),
        max(mistBand(uv, 0.50, -0.23, 0.115), mistBand(uv, 0.63, -0.19, 0.106))
    ) * openValley * smoothstep(0.37, 0.71, lightness);
    let drift = uv * vec2f(7.2, 20.0) - vec2f(time * 0.62, time * 0.065);
    var color = base;
    let originalPixel = uv * vec2f(textureDimensions(painting));
    if (uv.x < 0.39 && uv.y < 0.40) {
        let backplate = pinePatch(originalPixel, 0.0);
        let breeze = min(motion / 2.2, 1.25);
        let crownAngle = (0.023 * sin(time * 0.90) + 0.006 * sin(time * 0.49)) * breeze;
        let branchAngle = (0.019 * sin(time * 0.86 + 0.37) + 0.004 * sin(time * 0.49)) * breeze;
        let crown = turnedBranch(originalPixel, vec2f(189.0, 146.0), crownAngle, 1.0);
        let branch = turnedBranch(originalPixel, vec2f(119.0, 315.0), branchAngle, 2.0);
        color = backplate.rgb + base * (1.0 - backplate.a);
        color = crown.rgb + color * (1.0 - crown.a);
        color = branch.rgb + color * (1.0 - branch.a);
    }
    if (mistArea > 0.0) {
        // 固定坐标采原画的暖灰和浅墨。风推动雾层的密度，山体的采样坐标固定。
        let vapor = smoothstep(0.23, 0.70, 0.83 * valueNoise(drift) + 0.17 * valueNoise(drift * 2.1 + 7.0));
        let shade = textureSampleLevel(painting, paintingSampler, vec2f(0.48, 0.684), 1.0).rgb;
        let leftMist = textureSampleLevel(painting, paintingSampler, vec2f(0.49, 0.63), 1.0).rgb;
        let rightMist = textureSampleLevel(painting, paintingSampler, vec2f(0.90, 0.45), 1.0).rgb;
        let light = mix(leftMist, rightMist, smoothstep(0.46, 0.93, uv.x));
        let mistColor = mix(light, shade, 0.19 + 0.64 * vapor);
        let opacity = min(mistArea * vapor * motion * 0.73, 0.82);
        color = mix(color, mistColor, opacity);
    }

    let boat = length((uv - vec2f(0.734, 0.808)) / vec2f(0.116, 0.087));
    let water = smoothstep(0.703, 0.775, uv.y) * smoothstep(0.37, 0.58, uv.x)
        * smoothstep(0.65, 1.10, boat) * smoothstep(0.44, 0.75, lightness);
    if (water > 0.0) {
        let current = uv * vec2f(5.5, 28.0) - vec2f(time * 0.41, 0.0);
        let ripple = (valueNoise(current) - 0.5) * water * motion;
        let tangent = strokeTangent(uv, vec2f(1.0, 0.0));
        let shift = vec2f(tangent.x * 0.020, tangent.y * 0.003 + 0.009) * ripple;
        let moved = textureSampleLevel(painting, paintingSampler, uv - shift, 1.0).rgb;
        color += (moved - pigment) * water * 0.83;
    }
    return vec4f(color, 1.0);
}
