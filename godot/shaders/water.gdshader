shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, specular_schlick_ggx;

uniform vec3 light_dir = vec3(-0.6, 0.22, -0.76);
uniform vec3 light_color : source_color = vec3(1.0, 0.82, 0.56);
uniform vec3 sky_horizon : source_color = vec3(0.74, 0.69, 0.59);
uniform vec3 sky_zenith : source_color = vec3(0.32, 0.42, 0.48);
uniform vec3 shallow_color : source_color = vec3(0.18, 0.26, 0.24);
uniform vec3 deep_color : source_color = vec3(0.05, 0.09, 0.11);
uniform float day_factor = 1.0;

varying vec3 v_world_pos;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash(i);
	float b = hash(i + vec2(1.0, 0.0));
	float c = hash(i + vec2(0.0, 1.0));
	float d = hash(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
	return noise(p) * 0.55 + noise(p * 2.13 + 3.7) * 0.3 + noise(p * 4.21 - 1.9) * 0.15;
}

void vertex() {
	vec4 wp = MODEL_MATRIX * vec4(VERTEX, 1.0);
	v_world_pos = wp.xyz;
}

void fragment() {
	vec2 p = v_world_pos.xz;
	float t = TIME;
	float e = 0.22;
	vec2 q1 = p * 0.36 + vec2(t * 0.08, -t * 0.05);
	vec2 q2 = p * 0.78 + vec2(-t * 0.11, t * 0.09);
	float hC = fbm(q1) * 0.7 + fbm(q2) * 0.3;
	float hX = fbm(q1 + vec2(e, 0.0)) * 0.7 + fbm(q2 + vec2(e, 0.0)) * 0.3;
	float hZ = fbm(q1 + vec2(0.0, e)) * 0.7 + fbm(q2 + vec2(0.0, e)) * 0.3;

	vec3 n = normalize(vec3((hC - hX) * 1.15, 1.0, (hC - hZ) * 1.15));
	vec3 view_dir = normalize(CAMERA_POSITION_WORLD - v_world_pos);
	float fres = 0.04 + 0.96 * pow(1.0 - max(dot(view_dir, n), 0.0), 4.5);

	vec3 rdir = reflect(-view_dir, n);
	vec3 sky = mix(sky_horizon, sky_zenith, pow(clamp(rdir.y, 0.0, 1.0), 0.55));
	float cl = fbm(rdir.xz / max(rdir.y + 0.22, 0.22) * 1.4 + vec2(t * 0.008, 0.0));
	float cloud_mask = smoothstep(0.42, 0.76, cl) * smoothstep(0.04, 0.28, rdir.y);
	sky = mix(sky, mix(vec3(0.48, 0.51, 0.52), light_color * 1.1, 0.45), cloud_mask * 0.65);

	vec3 ld = normalize(light_dir);
	float sun_disk = pow(max(dot(rdir, ld), 0.0), 72.0) * 2.8;
	vec3 hv = normalize(view_dir + ld);
	float spec = pow(max(dot(n, hv), 0.0), 190.0) * 4.2 + pow(max(dot(n, hv), 0.0), 28.0) * 0.42;

	float body_mix = clamp(1.0 - fres * 0.85, 0.0, 1.0);
	vec3 col = mix(sky + light_color * sun_disk, mix(shallow_color, deep_color, 0.6) * (0.35 + 0.65 * day_factor), body_mix * 0.62);
	col += light_color * spec * (0.45 + 0.55 * day_factor);

	ALBEDO = col;
	ROUGHNESS = 0.08;
	METALLIC = 0.15;
	ALPHA = clamp(0.76 + fres * 0.22, 0.76, 0.96);
}
