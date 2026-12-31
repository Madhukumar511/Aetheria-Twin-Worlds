shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley;

uniform sampler2D tuft_tex : source_color, filter_linear_mipmap, repeat_disable;
uniform vec3 light_dir = vec3(-0.6, 0.22, -0.76);
uniform vec3 light_color : source_color = vec3(1.0, 0.82, 0.52);
uniform vec3 player_pos = vec3(0.0);
uniform float wind_strength = 0.18;

varying float v_h;
varying vec3 v_world_pos;

void vertex() {
	v_h = 1.0 - UV.y;
	vec4 wp = MODEL_MATRIX * vec4(VERTEX, 1.0);
	float sway = sin(TIME * 1.9 + wp.x * 0.42 + wp.z * 0.31) * 0.65
		+ sin(TIME * 3.4 + wp.x * 0.95 - wp.z * 0.7) * 0.35;
	float bend = v_h * v_h;
	wp.x += sway * wind_strength * bend;
	wp.z += sway * wind_strength * 0.55 * bend;

	vec2 to_p = wp.xz - player_pos.xz;
	float pd = length(to_p);
	float push = (1.0 - smoothstep(0.0, 1.65, pd)) * bend;
	if (pd > 0.01) {
		wp.xz += normalize(to_p) * push * 0.82;
		wp.y -= push * 0.32;
	}
	v_world_pos = wp.xyz;
	VERTEX = (inverse(MODEL_MATRIX) * wp).xyz;
	NORMAL = normalize(vec3(0.0, 1.0, 0.0));
}

void fragment() {
	vec4 tex = texture(tuft_tex, UV);
	if (tex.a < 0.34) discard;
	float root_ao = mix(0.32, 1.08, smoothstep(0.0, 0.85, v_h));
	vec3 base = tex.rgb * COLOR.rgb * root_ao;

	vec3 vdir = normalize(v_world_pos - CAMERA_POSITION_WORLD);
	vec3 ld = normalize(light_dir);
	float back = pow(clamp(dot(vdir, ld), 0.0, 1.0), 2.2) * smoothstep(0.22, 1.0, v_h);
	float low_sun = (1.0 - smoothstep(0.08, 0.62, ld.y)) * smoothstep(-0.08, 0.08, ld.y);
	base += base * light_color * back * (0.8 + 0.85 * low_sun);
	base += light_color * back * 0.16 * (0.4 + 0.6 * low_sun);

	ALBEDO = base;
	ROUGHNESS = 0.82;
	METALLIC = 0.0;
	ALPHA = tex.a;
}
