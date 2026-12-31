shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform vec3 crack_color : source_color = vec3(0.18, 1.0, 0.52);
uniform float pulse = 0.5;
uniform float hit_flash = 0.0;

void fragment() {
	vec3 bc = texture(albedo_tex, UV).rgb;
	float green_lead = bc.g - max(bc.r, bc.b);
	float crack_mask = smoothstep(0.025, 0.15, green_lead) * smoothstep(0.08, 0.32, bc.g);
	float fres = pow(1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.0);

	vec3 col = mix(bc, vec3(1.0, 0.96, 0.9), hit_flash * 0.75);
	vec3 emiss = crack_color * crack_mask * (1.1 + 1.8 * pulse);
	emiss += crack_color * fres * 0.28 + vec3(1.0) * hit_flash * 0.55;

	ALBEDO = col;
	EMISSION = emiss;
	ROUGHNESS = mix(0.84, 0.32, crack_mask);
	METALLIC = mix(0.08, 0.35, crack_mask);
}
