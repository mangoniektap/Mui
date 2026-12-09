// 画布坐标、颜料纹理预滤和笔触方向由所有壁纸共用。
fn valueNoiseHash(point: vec2f) -> f32 {
    let seed = fract(vec3f(point.x, point.y, point.x) * 0.1031);
    let mixed = seed + dot(seed, seed.yzx + 33.33);
    return fract((mixed.x + mixed.y) * mixed.z);
}

fn valueNoise(point: vec2f) -> f32 {
    let cell = floor(point);
    let local = fract(point);
    let blend = local * local * (3.0 - 2.0 * local);
    let upper = mix(valueNoiseHash(cell), valueNoiseHash(cell + vec2f(1.0, 0.0)), blend.x);
    let lower = mix(valueNoiseHash(cell + vec2f(0.0, 1.0)), valueNoiseHash(cell + vec2f(1.0)), blend.x);
    return mix(upper, lower, blend.y);
}

struct Scene {
    resolution: vec2f,
    time: f32,
    paintingAspect: f32,
    animationIntensity: f32,
}

@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var painting: texture_2d<f32>;
@group(0) @binding(2) var paintingSampler: sampler;
@group(0) @binding(3) var strokeField: texture_2d<f32>;
@group(0) @binding(4) var fieldOutput: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(5) var softPigmentOutput: texture_storage_2d<rgba8unorm, write>;

fn pigment(pixel: vec2i, lastPixel: vec2i) -> vec3f {
    return textureLoad(painting, clamp(pixel, vec2i(0), lastPixel), 0).rgb;
}

// 结构张量汇总原画局部的颜色梯度。梯度变化最小的轴就是笔触的长方向。
// 存双角向量，避免两条方向相同、符号相反的笔触在纹理插值时互相抵消。
@compute @workgroup_size(8, 8)
fn traceStrokes(@builtin(global_invocation_id) id: vec3u) {
    let fieldSize = textureDimensions(fieldOutput);
    if (any(id.xy >= fieldSize)) {
        return;
    }
    let paintingSize = textureDimensions(painting);
    let pixel = vec2i((vec2f(id.xy) + 0.5) * vec2f(paintingSize) / vec2f(fieldSize));
    let lastPixel = vec2i(paintingSize) - 1;
    var tensor = vec3f(0.0);
    var softPigment = vec3f(0.0);
    for (var y = -1; y <= 1; y += 1) {
        for (var x = -1; x <= 1; x += 1) {
            let samplePixel = pixel + vec2i(x, y) * 3;
            let horizontal = pigment(samplePixel + vec2i(2, 0), lastPixel)
                - pigment(samplePixel - vec2i(2, 0), lastPixel);
            let vertical = pigment(samplePixel + vec2i(0, 2), lastPixel)
                - pigment(samplePixel - vec2i(0, 2), lastPixel);
            let weight = f32((2 - abs(x)) * (2 - abs(y)));
            tensor += vec3f(dot(horizontal, horizontal), dot(vertical, vertical), dot(horizontal, vertical)) * weight;
            softPigment += pigment(samplePixel, lastPixel) * weight;
        }
    }
    let axis = vec2f(tensor.y - tensor.x, -2.0 * tensor.z) / max(tensor.x + tensor.y, 0.001);
    textureStore(fieldOutput, vec2i(id.xy), vec4f(axis * 0.5 + 0.5, 0.0, 1.0));
    textureStore(softPigmentOutput, vec2i(id.xy), vec4f(softPigment / 16.0, 1.0));
}

fn strokeTangent(uv: vec2f, reference: vec2f) -> vec2f {
    let axis = textureSampleLevel(strokeField, paintingSampler, uv, 0.0).rg * 2.0 - 1.0;
    let angle = 0.5 * atan2(axis.y, axis.x);
    let tangent = vec2f(cos(angle), sin(angle));
    let alignment = dot(reference, tangent);
    let directed = select(-tangent, tangent, alignment >= 0.0);
    let confidence = smoothstep(0.14, 0.53, length(axis)) * smoothstep(0.03, 0.26, abs(alignment));
    let blended = mix(reference, directed, confidence);
    return blended / max(length(blended), 0.001);
}

// 先走半步再读取一次纹理方向，让采样点沿弯曲的笔触推进。
fn followStroke(uv: vec2f, tangent: vec2f, distance: f32) -> vec2f {
    let scale = vec2f(scene.paintingAspect, 1.0);
    let midpoint = uv - tangent / scale * (0.5 * distance);
    return uv - strokeTangent(midpoint, tangent) / scale * distance;
}

// 缩小时覆盖一个像素的采样面积，避免厚涂笔触在小画布上闪烁。
fn samplePainting(uv: vec2f, pixelSize: vec2f) -> vec3f {
    let texel = 1.0 / vec2f(textureDimensions(painting));
    let offset = max(pixelSize - texel, vec2f(0.0)) * 0.28;
    let a = textureSampleLevel(painting, paintingSampler, uv - offset, 0.0).rgb;
    let b = textureSampleLevel(painting, paintingSampler, uv + vec2f(offset.x, -offset.y), 0.0).rgb;
    let c = textureSampleLevel(painting, paintingSampler, uv + vec2f(-offset.x, offset.y), 0.0).rgb;
    let d = textureSampleLevel(painting, paintingSampler, uv + offset, 0.0).rgb;
    return (a + b + c + d) * 0.25;
}

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let positions = array(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
    return vec4f(positions[index], 0.0, 1.0);
}

