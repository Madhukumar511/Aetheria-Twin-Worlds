shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D grass_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_normal : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D forest_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D cliff_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D cliff_normal : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D sand_albedo : source_color, filter_linear_mipmap, repeat_enable;

uniform float tile_scale = 0.14;
uniform vec3 grass_tint : source_color = vec3(0.84, 0.88, 0.62);

varying vec3 v_world_pos;
varying vec3 v_world_norm;

float river_x(float z) {
	return 22.0 + sin(z * 0.018) * 18.0 + sin(z * 0.043) * 6.0;
}

void vertex() {
	vec4 wp = MODEL_MATRIX * vec4(VERTEX, 1.0);
	v_world_pos = wp.xyz;
	v_world_norm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec2 uv = v_world_pos.xz * tile_scale;
	vec2 uv_macro = v_world_pos.xz * (tile_scale * 0.27);
	float slope = 1.0 - clamp(v_world_norm.y, 0.0, 1.0);
	float rock_w = smoothstep(0.18, 0.42, slope);

	float rd = abs(v_world_pos.x - river_x(v_world_pos.z));
	float ld = length(v_world_pos.xz - vec2(-36.0, 96.0));
	float shore_w = max(1.0 - smoothstep(5.0, 12.0, rd), 1.0 - smoothstep(32.0, 44.0, ld));
	shore_w = max(shore_w, 1.0 - smoothstep(-0.2, 1.4, v_world_pos.y));

	float forest_n = sin(v_world_pos.x * 0.032) * cos(v_world_pos.z * 0.028) * 0.5 + 0.5;
	float forest_w = smoothstep(0.52, 0.78, forest_n) * (1.0 - shore_w) * (1.0 - rock_w);

	float path_d = abs(v_world_pos.x - sin(v_world_pos.z * 0.024) * 10.0);
	float dirt_w = (1.0 - smoothstep(1.8, 4.4, path_d)) * (1.0 - rock_w) * (1.0 - shore_w);

	vec3 g_col = mix(texture(grass_albedo, uv).rgb, texture(grass_albedo, uv_macro).rgb, 0.35) * grass_tint;
	vec3 f_col = texture(forest_albedo, uv * 1.15).rgb;
	vec3 d_col = texture(dirt_albedo, uv * 1.4).rgb;
	vec3 c_col = texture(cliff_albedo, uv * 0.85).rgb;
	vec3 s_col = texture(sand_albedo, uv * 1.6).rgb;

	vec3 col = g_col;
	col = mix(col, f_col, forest_w * 0.78);
	col = mix(col, d_col, dirt_w * 0.88);
	col = mix(col, s_col, shore_w * 0.92);
	col = mix(col, c_col, rock_w);

	vec3 gn = texture(grass_normal, uv).rgb;
	vec3 cn = texture(cliff_normal, uv * 0.85).rgb;
	NORMAL_MAP = mix(gn, cn, rock_w);
	NORMAL_MAP_DEPTH = 0.85;

	ALBEDO = col;
	ROUGHNESS = mix(0.88, 0.95, rock_w);
	METALLIC = 0.0;
	SPECULAR = 0.22;
}
