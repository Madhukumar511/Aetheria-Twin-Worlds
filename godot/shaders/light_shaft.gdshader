shader_type spatial;
render_mode blend_add, depth_draw_never, cull_disabled, unshaded, fog_disabled;

uniform vec3 beam_color : source_color = vec3(1.0, 0.85, 0.58);
uniform float opacity = 0.18;
uniform float phase = 0.0;

void fragment() {
	float soft_edge = pow(abs(dot(normalize(NORMAL), normalize(VIEW))), 2.2);
	float len_fade = smoothstep(0.0, 0.28, UV.y) * (1.0 - smoothstep(0.68, 1.0, UV.y));
	float streak = 0.70 + 0.30 * sin(UV.x * 31.4 + TIME * 0.38 + phase) * sin(UV.x * 15.7 - TIME * 0.22 + phase);
	float a = soft_edge * len_fade * streak * opacity;
	if (a < 0.002) discard;
	ALBEDO = beam_color * a * 1.35;
	ALPHA = a;
}
