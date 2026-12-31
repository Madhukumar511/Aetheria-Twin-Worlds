extends Node3D

const TERRAIN_SIZE: float = 420.0
const TERRAIN_RES: int = 128

var time_hours: float = 17.62 # 17:37 Golden Hour default
var _env: Environment = null
var _sky_mat: ProceduralSkyMaterial = null
var _sun: DirectionalLight3D = null
var _player: Node3D = null
var _hud: CanvasLayer = null
var _water_mat: ShaderMaterial = null
var _grass_mat: ShaderMaterial = null
var _shaft_mats: Array[ShaderMaterial] = []
var _shaft_nodes: Array[MeshInstance3D] = []

var _boss: Node3D = null
var _boss_mat: ShaderMaterial = null
var _boss_hp: float = 300.0
var _boss_max_hp: float = 300.0
var _boss_flash: float = 0.0
var _boss_bob_t: float = 0.0

var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.seed = 20261231
	_setup_environment()
	_build_terrain()
	_build_water()
	_build_light_shafts()
	_build_forests_and_props()
	_build_grass_carpet()
	_build_buildings_and_vehicles()
	_build_horse_and_boss()
	_build_player_and_hud()
	_apply_time_of_day()

func _process(delta: float) -> void:
	if _player and _hud:
		_player.move_input = _hud.joy_vec
		var ld: Vector2 = _hud.consume_look()
		if ld.length_squared() > 0.0:
			_player.rotate_camera(ld.x, ld.y)
		if _grass_mat:
			_grass_mat.set_shader_parameter("player_pos", _player.global_position)

	# Boss idle pulse + lunge + HUD
	if _boss and _player:
		_boss_bob_t += delta
		if _boss_flash > 0.0:
			_boss_flash = maxf(0.0, _boss_flash - delta * 4.2)
		if _boss_mat:
			_boss_mat.set_shader_parameter("pulse", 0.5 + 0.5 * sin(_boss_bob_t * 2.6))
			_boss_mat.set_shader_parameter("hit_flash", _boss_flash)
		var dist := _player.global_position.distance_to(_boss.global_position)
		if _boss_hp > 0.0:
			_boss.position.y = WorldMath.height_at(WorldMath.ARENA_CENTER.x, WorldMath.ARENA_CENTER.y) + 4.6 + sin(_boss_bob_t * 1.4) * 0.25
			if dist < 40.0:
				var to_p := _player.global_position - _boss.global_position
				_boss.rotation.y = lerp_angle(_boss.rotation.y, atan2(to_p.x, to_p.z), delta * 1.8)
			_hud.set_boss_hud(dist < 58.0, _boss_hp, _boss_max_hp)
		else:
			_hud.set_boss_hud(false, 0.0, _boss_max_hp)

func _setup_environment() -> void:
	_sky_mat = ProceduralSkyMaterial.new()
	_sky_mat.sky_curve = 0.22
	_sky_mat.ground_curve = 0.14
	_sky_mat.sun_angle_max = 18.0
	_sky_mat.sun_curve = 0.16

	var sky := Sky.new()
	sky.sky_material = _sky_mat

	_env = Environment.new()
	_env.background_mode = Environment.BG_SKY
	_env.sky = sky
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	_env.ambient_light_energy = 0.65
	_env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.tonemap_exposure = 0.88
	_env.glow_enabled = true
	_env.glow_intensity = 0.35
	_env.glow_strength = 0.65
	_env.glow_bloom = 0.12
	_env.glow_hdr_threshold = 1.05
	_env.fog_enabled = true
	_env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	_env.fog_density = 0.0068
	_env.fog_aerial_perspective = 0.72
	_env.fog_sky_affect = 0.35

	var we := WorldEnvironment.new()
	we.environment = _env
	add_child(we)

	_sun = DirectionalLight3D.new()
	_sun.shadow_enabled = true
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	_sun.directional_shadow_max_distance = 120.0
	_sun.shadow_bias = 0.04
	_sun.shadow_normal_bias = 1.4
	add_child(_sun)

func _phase_name(h: float) -> String:
	if h < 5.0: return "Night"
	if h < 7.0: return "Dawn"
	if h < 11.0: return "Morning"
	if h < 14.0: return "Midday"
	if h < 17.2: return "Afternoon"
	if h < 19.4: return "Golden Hour"
	if h < 21.0: return "Dusk"
	return "Night"

func _apply_time_of_day() -> void:
	var h := time_hours
	var a := (h - 6.0) / 13.0 * PI
	var sun_dir := Vector3(cos(a) * 0.86, sin(a) * 1.08 - 0.05, 0.44).normalized()
	var moon_dir := Vector3(-sun_dir.x * 0.9, maxf(0.28, absf(sun_dir.y) * 0.7 + 0.32), -sun_dir.z * 0.9).normalized()
	var is_day := sun_dir.y > -0.04
	var light_dir := sun_dir if is_day else moon_dir
	var day_f := WorldMath.smoothstep(-0.08, 0.28, sun_dir.y)
	var dawn := WorldMath.smoothstep(5.0, 6.2, h) * (1.0 - WorldMath.smoothstep(7.2, 8.8, h))
	var dusk := WorldMath.smoothstep(0.46, 0.03, absf(sun_dir.y - 0.06)) * (1.0 if sun_dir.y > -0.22 else 0.0) * (1.0 - dawn * 0.7)
	var twi := WorldMath.smoothstep(18.8, 19.9, h) * (1.0 - WorldMath.smoothstep(20.6, 21.8, h))
	var gold := maxf(dusk, dawn * 0.75)

	# Align DirectionalLight3D opposite light vector
	_sun.transform.basis = Basis.looking_at(-light_dir, Vector3.UP)
	if is_day:
		var warm := Color(0.95, 0.66, 0.35).lerp(Color(1.0, 0.96, 0.88), WorldMath.smoothstep(0.08, 0.58, sun_dir.y))
		warm = warm.lerp(Color(0.97, 0.72, 0.60), dawn * 0.65)
		_sun.light_color = warm
		_sun.light_energy = (1.65 + 0.45 * day_f + 0.35 * gold) * WorldMath.smoothstep(-0.04, 0.18, sun_dir.y)
	else:
		_sun.light_color = Color(0.61, 0.76, 0.96)
		_sun.light_energy = 0.72

	# Distinct moody sky, horizon, and fog palette per time of day
	var top_col := Color(0.05, 0.09, 0.16).lerp(Color(0.32, 0.48, 0.62), day_f)
	top_col = top_col.lerp(Color(0.40, 0.44, 0.45), dusk * 0.62)
	top_col = top_col.lerp(Color(0.38, 0.34, 0.44), twi * 0.58)

	var hor_col := Color(0.08, 0.13, 0.21).lerp(Color(0.72, 0.76, 0.74), day_f)
	hor_col = hor_col.lerp(Color(0.84, 0.72, 0.56), dusk * 0.72)
	hor_col = hor_col.lerp(Color(0.84, 0.64, 0.58), dawn * 0.68)
	hor_col = hor_col.lerp(Color(0.44, 0.36, 0.44), twi * 0.62)

	_sky_mat.sky_top_color = top_col
	_sky_mat.sky_horizon_color = hor_col
	_sky_mat.ground_horizon_color = hor_col * 0.85
	_sky_mat.ground_bottom_color = Color(0.08, 0.09, 0.07).lerp(Color(0.28, 0.25, 0.20), day_f)

	_env.fog_light_color = hor_col
	_env.fog_density = lerpf(lerpf(0.0082, 0.0038, day_f), 0.0076, gold)
	_env.ambient_light_energy = lerpf(0.38, 0.78, day_f)
	_env.tonemap_exposure = lerpf(0.92, 0.82, day_f) + gold * 0.06

	if _water_mat:
		_water_mat.set_shader_parameter("light_dir", light_dir)
		_water_mat.set_shader_parameter("light_color", _sun.light_color)
		_water_mat.set_shader_parameter("sky_horizon", hor_col)
		_water_mat.set_shader_parameter("sky_zenith", top_col)
		_water_mat.set_shader_parameter("day_factor", maxf(0.25, day_f))

	if _grass_mat:
		_grass_mat.set_shader_parameter("light_dir", light_dir)
		_grass_mat.set_shader_parameter("light_color", _sun.light_color)

	# Align volumetric Fresnel light shafts to real sun/moon direction!
	var beam_col := _sun.light_color if is_day else Color(0.60, 0.78, 1.0)
	var beam_op := (0.20 + gold * 0.16) if is_day else 0.18
	var shaft_basis := _basis_from_up(light_dir)
	for i in range(_shaft_nodes.size()):
		_shaft_nodes[i].basis = shaft_basis * _shaft_nodes[i].get_meta("base_scale_basis")
		_shaft_mats[i].set_shader_parameter("beam_color", beam_col)
		_shaft_mats[i].set_shader_parameter("opacity", beam_op)

	if _hud:
		_hud.set_clock(time_hours, _phase_name(time_hours))

func _basis_from_up(target_up: Vector3) -> Basis:
	var up := target_up.normalized()
	var ref := Vector3.FORWARD if absf(up.y) > 0.92 else Vector3.UP
	var right := ref.cross(up).normalized()
	var fwd := up.cross(right).normalized()
	return Basis(right, up, fwd)

func _build_terrain() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var half := TERRAIN_SIZE * 0.5
	var step := TERRAIN_SIZE / float(TERRAIN_RES)

	for gz in range(TERRAIN_RES):
		for gx in range(TERRAIN_RES):
			var x0 := -half + gx * step
			var z0 := -half + gz * step
			var x1 := x0 + step
			var z1 := z0 + step
			var v00 := Vector3(x0, WorldMath.height_at(x0, z0), z0)
			var v10 := Vector3(x1, WorldMath.height_at(x1, z0), z0)
			var v01 := Vector3(x0, WorldMath.height_at(x0, z1), z1)
			var v11 := Vector3(x1, WorldMath.height_at(x1, z1), z1)
			st.add_vertex(v00)
			st.add_vertex(v10)
			st.add_vertex(v01)
			st.add_vertex(v10)
			st.add_vertex(v11)
			st.add_vertex(v01)

	st.generate_normals()
	var mesh := st.commit()

	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/terrain.gdshader")
	mat.set_shader_parameter("grass_albedo", _load_tex("res://assets/textures/pbr/grass_albedo.jpg"))
	mat.set_shader_parameter("grass_normal", _load_tex("res://assets/textures/pbr/grass_normal.jpg"))
	mat.set_shader_parameter("forest_albedo", _load_tex("res://assets/textures/pbr/forest_albedo.jpg"))
	mat.set_shader_parameter("dirt_albedo", _load_tex("res://assets/textures/pbr/dirt_albedo.jpg"))
	mat.set_shader_parameter("cliff_albedo", _load_tex("res://assets/textures/pbr/cliff_albedo.jpg"))
	mat.set_shader_parameter("cliff_normal", _load_tex("res://assets/textures/pbr/cliff_normal.jpg"))
	mat.set_shader_parameter("sand_albedo", _load_tex("res://assets/textures/pbr/sand_albedo.jpg"))

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	add_child(mi)

	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = mesh.create_trimesh_shape()
	body.add_child(cs)
	add_child(body)

func _build_water() -> void:
	var pm := PlaneMesh.new()
	pm.size = Vector2(TERRAIN_SIZE, TERRAIN_SIZE)
	pm.subdivide_width = 24
	pm.subdivide_depth = 24
	_water_mat = ShaderMaterial.new()
	_water_mat.shader = load("res://shaders/water.gdshader")
	var wi := MeshInstance3D.new()
	wi.mesh = pm
	wi.position = Vector3(0.0, WorldMath.WATER_Y, 0.0)
	wi.material_override = _water_mat
	wi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(wi)

func _build_light_shafts() -> void:
	var shader := load("res://shaders/light_shaft.gdshader")
	var cyl := CylinderMesh.new()
	cyl.top_radius = 1.4
	cyl.bottom_radius = 7.2
	cyl.height = 48.0
	cyl.radial_segments = 10
	cyl.cap_top = false
	cyl.cap_bottom = false

	for i in range(16):
		var a := _rng.randf_range(0.0, TAU)
		var r := _rng.randf_range(16.0, 95.0)
		var sx := cos(a) * r
		var sz := sin(a) * r + 24.0
		var sy := WorldMath.height_at(sx, sz) + 18.0
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("phase", float(i) * 1.7)
		var node := MeshInstance3D.new()
		node.mesh = cyl
		node.material_override = mat
		node.position = Vector3(sx, sy, sz)
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var w := _rng.randf_range(0.75, 1.45)
		var h := _rng.randf_range(0.9, 1.35)
		node.set_meta("base_scale_basis", Basis.from_scale(Vector3(w, h, w)))
		add_child(node)
		_shaft_nodes.append(node)
		_shaft_mats.append(mat)

func _build_forests_and_props() -> void:
	var tree_files := [
		"tree-oak", "tree-pine", "tree-cherry", "tree-maple",
		"tree-birch", "tree-willow", "tree-dead"
	]
	for tn in tree_files:
		var path := "res://assets/models/%s.glb" % tn
		var proto := _load_glb(path)
		if proto == null:
			continue
		var count := 28 if tn != "tree-dead" else 16
		var placed: int = 0
		var tries: int = 0
		while placed < count and tries < count * 8:
			tries += 1
			var tx: float
			var tz: float
			if tn == "tree-dead":
				var aa := _rng.randf_range(0.0, TAU)
				var rr := WorldMath.ARENA_RADIUS + _rng.randf_range(2.5, 9.5)
				tx = WorldMath.ARENA_CENTER.x + cos(aa) * rr
				tz = WorldMath.ARENA_CENTER.y + sin(aa) * rr
			else:
				var aa := _rng.randf_range(0.0, TAU)
				var rr := _rng.randf_range(14.0, 145.0)
				tx = cos(aa) * rr
				tz = sin(aa) * rr
			var ty := WorldMath.height_at(tx, tz)
			if ty < 0.45 or absf(tx - WorldMath.river_x(tz)) < 7.0 or absf(tx - WorldMath.path_x(tz)) < 4.5:
				continue
			if Vector2(tx - WorldMath.SPAWN_POS.x, tz - WorldMath.SPAWN_POS.y).length() < 9.5:
				continue
			if tn != "tree-dead" and Vector2(tx - WorldMath.ARENA_CENTER.x, tz - WorldMath.ARENA_CENTER.y).length() < WorldMath.ARENA_RADIUS + 4.0:
				continue
			var inst := proto.duplicate() as Node3D
			var sc := _rng.randf_range(0.85, 1.38)
			inst.position = Vector3(tx, ty - 0.18, tz)
			inst.rotation = Vector3(0.0, _rng.randf_range(0.0, TAU), 0.0)
			inst.scale = Vector3.ONE * sc
			add_child(inst)
			placed += 1
		proto.queue_free()

	# Boulders via native MultiMeshInstance3D (1 draw call!)
	var b_proto := _load_glb("res://assets/models/prop-boulder.glb")
	if b_proto:
		var b_mesh := _first_mesh(b_proto)
		if b_mesh:
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = b_mesh
			mm.instance_count = 90
			var i := 0
			var tries := 0
			while i < 90 and tries < 600:
				tries += 1
				var bx := _rng.randf_range(-130.0, 130.0)
				var bz := _rng.randf_range(-130.0, 130.0)
				var by := WorldMath.height_at(bx, bz)
				if by < 0.1: continue
				var sc := _rng.randf_range(0.8, 2.5)
				var basis := Basis(Vector3.UP, _rng.randf_range(0.0, TAU)).scaled(Vector3(sc, sc * 0.72, sc))
				mm.set_instance_transform(i, Transform3D(basis, Vector3(bx, by - 0.15, bz)))
				i += 1
			mm.visible_instance_count = i
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			add_child(mmi)
		b_proto.queue_free()

func _build_grass_carpet() -> void:
	# Crossed 3-plane star tuft mesh for lush grass from every angle
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k in range(3):
		var ang := k * PI / 3.0
		var rx := cos(ang) * 0.62
		var rz := sin(ang) * 0.62
		var p0 := Vector3(-rx, 0.0, -rz)
		var p1 := Vector3(rx, 0.0, rz)
		var p2 := Vector3(-rx, 1.15, -rz)
		var p3 := Vector3(rx, 1.15, rz)
		st.set_uv(Vector2(0, 1)); st.add_vertex(p0)
		st.set_uv(Vector2(1, 1)); st.add_vertex(p1)
		st.set_uv(Vector2(0, 0)); st.add_vertex(p2)
		st.set_uv(Vector2(1, 1)); st.add_vertex(p1)
		st.set_uv(Vector2(1, 0)); st.add_vertex(p3)
		st.set_uv(Vector2(0, 0)); st.add_vertex(p2)
	var tuft_mesh := st.commit()

	_grass_mat = ShaderMaterial.new()
	_grass_mat.shader = load("res://shaders/grass.gdshader")
	_grass_mat.set_shader_parameter("tuft_tex", _load_tex("res://assets/textures/grass_tuft.png"))

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = tuft_mesh
	mm.instance_count = 3200
	var idx := 0
	var tries := 0
	while idx < 3200 and tries < 18000:
		tries += 1
		var ang := _rng.randf_range(0.0, TAU)
		var rad := pow(_rng.randf(), 0.72) * 95.0
		var gx := cos(ang) * rad
		var gz := sin(ang) * rad + 28.0
		var gy := WorldMath.height_at(gx, gz)
		var rd := absf(gx - WorldMath.river_x(gz))
		if gy < 0.05 or gy > 24.0 or rd < 4.6 or absf(gx - WorldMath.path_x(gz)) < 2.2:
			continue
		var shore := rd < 9.5
		var s := _rng.randf_range(0.85, 1.5)
		var sh := s * (1.28 if shore else _rng.randf_range(0.82, 1.18))
		var basis := Basis(Vector3.UP, _rng.randf_range(0.0, TAU)).scaled(Vector3(s, sh, s))
		mm.set_instance_transform(idx, Transform3D(basis, Vector3(gx, gy - 0.08, gz)))
		mm.set_instance_color(idx, Color.from_hsv(_rng.randf_range(0.14, 0.22), _rng.randf_range(0.24, 0.44), _rng.randf_range(0.58, 0.85)))
		idx += 1
	mm.visible_instance_count = idx
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = _grass_mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)

func _build_buildings_and_vehicles() -> void:
	var placements := [
		["cabin", -16.0, 44.0, 0.8],
		["house", -28.0, 32.0, 1.4],
		["barn", -22.0, 18.0, 0.2],
		["storefront", 10.0, 18.0, -1.2],
		["church", -48.0, 38.0, 0.9],
		["supercar-gt", 5.5, 44.0, 0.35],
	]
	for p in placements:
		var node := _load_glb("res://assets/models/%s.glb" % p[0])
		if node:
			var x: float = p[1]
			var z: float = p[2]
			node.position = Vector3(x, WorldMath.height_at(x, z) - 0.05, z)
			node.rotation.y = p[3]
			add_child(node)

func _build_horse_and_boss() -> void:
	var horse := _load_glb("res://assets/models/horse.glb")
	if horse:
		var hx := -5.5
		var hz := 46.5
		horse.position = Vector3(hx, WorldMath.height_at(hx, hz) + 0.92, hz)
		horse.scale = Vector3.ONE * 2.5
		horse.rotation.y = 0.65
		add_child(horse)

	_boss = _load_glb("res://assets/models/boss.glb")
	if _boss:
		var bx := WorldMath.ARENA_CENTER.x
		var bz := WorldMath.ARENA_CENTER.y
		_boss.position = Vector3(bx, WorldMath.height_at(bx, bz) + 4.6, bz)
		_boss.scale = Vector3.ONE * 9.2
		_boss.rotation.y = -PI * 0.5
		var b_shader := load("res://shaders/boss_magma.gdshader")
		_boss_mat = ShaderMaterial.new()
		_boss_mat.shader = b_shader
		_apply_boss_shader(_boss)
		add_child(_boss)

func _apply_boss_shader(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		var orig := mi.get_active_material(0)
		if orig is StandardMaterial3D and orig.albedo_texture:
			_boss_mat.set_shader_parameter("albedo_tex", orig.albedo_texture)
		mi.material_override = _boss_mat
	for ch in node.get_children():
		_apply_boss_shader(ch)

func _build_player_and_hud() -> void:
	var player_script := load("res://scripts/player_controller.gd")
	_player = CharacterBody3D.new()
	_player.set_script(player_script)
	var px := WorldMath.SPAWN_POS.x
	var pz := WorldMath.SPAWN_POS.y
	_player.position = Vector3(px, WorldMath.height_at(px, pz) + 0.15, pz)
	_player.attacked.connect(_on_player_attack)
	add_child(_player)

	var hud_script := load("res://scripts/touch_hud.gd")
	_hud = CanvasLayer.new()
	_hud.set_script(hud_script)
	add_child(_hud)
	_hud.time_changed.connect(func(v: float):
		time_hours = v
		_apply_time_of_day()
	)
	_hud.jump_pressed.connect(func(): _player.do_jump())
	_hud.attack_pressed.connect(func(): _player.do_attack())
	_hud.sprint_toggled.connect(func(on: bool): _player.sprint_held = on)
	_hud.spawn_tp_pressed.connect(func():
		var sx := WorldMath.SPAWN_POS.x
		var sz := WorldMath.SPAWN_POS.y
		_player.global_position = Vector3(sx, WorldMath.height_at(sx, sz) + 0.25, sz)
	)
	_hud.boss_tp_pressed.connect(func():
		var bx := WorldMath.ARENA_CENTER.x + 14.0
		var bz := WorldMath.ARENA_CENTER.y + 8.0
		_player.global_position = Vector3(bx, WorldMath.height_at(bx, bz) + 0.25, bz)
	)

func _on_player_attack(origin: Vector3, fwd: Vector3) -> void:
	if _boss == null or _boss_hp <= 0.0:
		return
	var to_b := _boss.global_position - origin
	var dist := Vector2(to_b.x, to_b.z).length()
	if dist < 11.5:
		_boss_hp = maxf(0.0, _boss_hp - 36.0)
		_boss_flash = 1.0
		if _boss_hp <= 0.0:
			_boss.visible = false
			await get_tree().create_timer(4.5).timeout
			_boss_hp = _boss_max_hp
			_boss.visible = true

func _load_glb(res_path: String) -> Node3D:
	if not ResourceLoader.exists(res_path):
		return null
	var p := ResourceLoader.load(res_path) as PackedScene
	return p.instantiate() as Node3D if p else null

func _load_tex(res_path: String) -> Texture2D:
	if not ResourceLoader.exists(res_path):
		return null
	return ResourceLoader.load(res_path) as Texture2D

func _first_mesh(node: Node) -> Mesh:
	if node is MeshInstance3D and node.mesh:
		return node.mesh
	for ch in node.get_children():
		var m := _first_mesh(ch)
		if m:
			return m
	return null
