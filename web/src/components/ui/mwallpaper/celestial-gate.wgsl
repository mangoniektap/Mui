// 天阙：近处云海掠过石台两侧，门洞深处的云雾以较慢的速度移动。

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    let ratio = scene.resolution.x / scene.resolution.y / scene.paintingAspect;
    let cover = min(vec2f(ratio, 1.0 / ratio), vec2f(1.0));
    let uv = (position.xy / scene.resolution - 0.5) * cover + 0.5;
    let base = samplePainting(uv, cover / scene.resolution);
    let time = scene.time;
    let motion = smoothstep(0.0, 1.35, time) * scene.animationIntensity;
    if (motion == 0.0) {
        return vec4f(base, 1.0);
    }

    // 台阶向近处展开。透视边界避开中轴的栏杆、台阶和门柱。
    let across = abs(uv.x - 0.52);
    let stairWidth = 0.087 + max(uv.y - 0.61, 0.0) * 0.98;
    let platformHeight = mix(0.676, 0.483, smoothstep(0.23, 0.49, across))
        - 0.018 * smoothstep(0.71, 0.96, uv.x);
    let cloudBanks = smoothstep(stairWidth + 0.012, stairWidth + 0.073, across)
        * smoothstep(platformHeight, platformHeight + 0.082, uv.y);
    let gateway = smoothstep(0.423, 0.455, uv.x) * (1.0 - smoothstep(0.584, 0.621, uv.x))
        * smoothstep(0.491, 0.535, uv.y) * (1.0 - smoothstep(0.578, 0.598, uv.y));
    if (cloudBanks + gateway == 0.0) {
        return vec4f(base, 1.0);
    }

    let pigment = textureSampleLevel(painting, paintingSampler, uv, 1.0).rgb;
    let brightness = dot(pigment, vec3f(0.2126, 0.7152, 0.0722));
    let cloudTone = smoothstep(0.35, 0.705, brightness)
        * (1.0 - smoothstep(0.14, 0.32, pigment.r - pigment.b));
    let drift = uv * vec2f(6.6, 15.0) - vec2f(time * 0.55, time * 0.085);
    let bankCloud = smoothstep(0.19, 0.73, 0.79 * valueNoise(drift) + 0.21 * valueNoise(drift * 2.07 + 8.0));
    let farDrift = uv * vec2f(10.0, 21.0) - vec2f(time * 0.25, time * 0.041);
    let farCloud = smoothstep(0.16, 0.75, valueNoise(farDrift));
    let east = smoothstep(0.26, 0.78, uv.x);

    // 分别采原画两侧云层的亮部和阴影。只合成云的透明度，石栏不会被采进云里。
    let leftShade = textureSampleLevel(painting, paintingSampler, vec2f(0.08, 0.765), 1.0).rgb;
    let leftLight = textureSampleLevel(painting, paintingSampler, vec2f(0.117, 0.71), 1.0).rgb;
    let rightShade = textureSampleLevel(painting, paintingSampler, vec2f(0.846, 0.73), 1.0).rgb;
    let rightLight = textureSampleLevel(painting, paintingSampler, vec2f(0.90, 0.68), 1.0).rgb;
    let bankTone = mix(mix(leftLight, rightLight, east), mix(leftShade, rightShade, east), 0.28 + 0.53 * bankCloud);
    let farTone = textureSampleLevel(painting, paintingSampler, vec2f(0.509, 0.56), 1.0).rgb;
    let cloudColor = mix(farTone, bankTone, smoothstep(0.0, 0.36, cloudBanks));
    let edge = length(textureSampleLevel(strokeField, paintingSampler, uv, 0.0).rg * 2.0 - 1.0);
    let preserveContours = 1.0 - 0.19 * smoothstep(0.39, 0.78, edge);
    let thickness = cloudBanks * bankCloud * mix(1.0, 1.25, east) + gateway * farCloud * 0.70;
    let opacity = min(thickness * preserveContours * cloudTone * motion * 0.80, 0.86);
    return vec4f(mix(base, cloudColor, opacity), 1.0);
}
