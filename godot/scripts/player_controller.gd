extends CharacterBody3D

signal attacked(origin: Vector3, forward: Vector3)

const WALK_SPEED: float = 5.4
const RUN_SPEED: float = 10.6
const JUMP_VEL: float = 7.4
const GRAVITY: float = 19.5

var move_input: Vector2 = Vector2.ZERO
var sprint_held: bool = false
var yaw: float = 0.0
var pitch: float = -0.26
var cam_dist: float = 6.2

var _anim_player: AnimationPlayer = null
var _model_root: Node3D = null
var _cam_pivot: Node3D = null
var _camera: Camera3D = null
var _cur_anim: String = ""
var _attack_cd: float = 0.0
var _slash_t: float = 0.0
var _sword_pivot: Node3D = null

func _ready() -> void:
	# Capsule collision
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.38
	cap.height = 1.72
	col.shape = cap
	col.position = Vector3(0.0, 0.86, 0.0)
	add_child(col)

	# Smooth orbit camera pivot
	_cam_pivot = Node3D.new()
	_cam_pivot.position = Vector3(0.0, 1.55, 0.0)
	add_child(_cam_pivot)

	_camera = Camera3D.new()
	_camera.fov = 58.0
	_camera.near = 0.25
	_camera.far = 420.0
	_camera.current = true
	_cam_pivot.add_child(_camera)

	# Load real HD rigged Wade GLB
	_model_root = Node3D.new()
	add_child(_model_root)
	var wade_scene := _load_glb("res://assets/models/wade-rigged.glb")
	if wade_scene:
		_model_root.add_child(wade_scene)
		_anim_player = _find_anim_player(wade_scene)
		if _anim_player:
			for nm in _anim_player.get_animation_list():
				var anim := _anim_player.get_animation(nm)
				if anim:
					anim.loop_mode = Animation.LOOP_LINEAR
			_play_anim("Idle")

	# Simple glowing steel blade attached for melee swing feedback
	_sword_pivot = Node3D.new()
	_sword_pivot.position = Vector3(0.42, 1.08, 0.15)
	_model_root.add_child(_sword_pivot)
	var blade := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(0.06, 0.04, 1.25)
	blade.mesh = box
	blade.position = Vector3(0.0, 0.0, 0.65)
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(0.86, 0.90, 0.96)
	bmat.metallic = 0.92
	bmat.roughness = 0.18
	bmat.emission_enabled = true
	bmat.emission = Color(0.55, 0.78, 1.0)
	bmat.emission_energy_multiplier = 0.35
	blade.material_override = bmat
	_sword_pivot.add_child(blade)
	_sword_pivot.rotation = Vector3(-0.35, 0.2, 0.0)

func _physics_process(delta: float) -> void:
	if _attack_cd > 0.0:
		_attack_cd -= delta
	if _slash_t > 0.0:
		_slash_t = maxf(0.0, _slash_t - delta * 4.5)
		var arc := sin((1.0 - _slash_t) * PI)
		_sword_pivot.rotation = Vector3(-0.2 + arc * 0.45, -1.2 + (1.0 - _slash_t) * 2.5, 0.35)
	else:
		_sword_pivot.rotation = _sword_pivot.rotation.lerp(Vector3(-0.35, 0.25, 0.0), delta * 8.0)

	# Keyboard input merged seamlessly with touch joystick
	var kb := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	var inp := move_input if move_input.length() > 0.05 else kb
	var is_run := sprint_held or Input.is_key_pressed(KEY_SHIFT) or inp.length() > 0.85

	var cam_basis := Basis(Vector3.UP, yaw)
	var fwd := -cam_basis.z
	var right := cam_basis.x
	var wish := (right * inp.x + fwd * -inp.y)
	if wish.length() > 1.0:
		wish = wish.normalized()

	var spd := RUN_SPEED if is_run else WALK_SPEED
	var target_vx := wish.x * spd
	var target_vz := wish.z * spd
	velocity.x = lerpf(velocity.x, target_vx, delta * 11.0)
	velocity.z = lerpf(velocity.z, target_vz, delta * 11.0)

	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	elif Input.is_action_just_pressed("ui_accept"):
		velocity.y = JUMP_VEL

	move_and_slide()

	# Keep above terrain if spawning/falling fast
	var gh := WorldMath.height_at(global_position.x, global_position.z)
	if global_position.y < gh - 0.15:
		global_position.y = gh
		if velocity.y < 0.0:
			velocity.y = 0.0

	# Smooth facing rotation & real GLB animation switching
	var hspd := Vector2(velocity.x, velocity.z).length()
	if hspd > 0.35:
		var target_yaw := atan2(velocity.x, velocity.z)
		_model_root.rotation.y = lerp_angle(_model_root.rotation.y, target_yaw, delta * 12.0)
		_play_anim("Run" if hspd > 7.2 else "Walk")
	else:
		_play_anim("Idle")

	# Update spring-arm camera
	_cam_pivot.rotation = Vector3(pitch, yaw, 0.0)
	var desired := Vector3(0.0, 0.0, cam_dist)
	_camera.position = _camera.position.lerp(desired, delta * 14.0)

func rotate_camera(dx: float, dy: float) -> void:
	yaw -= dx * 0.0055
	pitch = clampf(pitch - dy * 0.0045, -0.95, 0.38)

func do_jump() -> void:
	if is_on_floor() or global_position.y <= WorldMath.height_at(global_position.x, global_position.z) + 0.35:
		velocity.y = JUMP_VEL

func do_attack() -> void:
	if _attack_cd > 0.0:
		return
	_attack_cd = 0.38
	_slash_t = 1.0
	var fwd := Vector3(sin(_model_root.rotation.y), 0.0, cos(_model_root.rotation.y))
	attacked.emit(global_position + Vector3(0.0, 1.1, 0.0), fwd)

func _play_anim(anim_name: String) -> void:
	if _anim_player == null or _cur_anim == anim_name:
		return
	if _anim_player.has_animation(anim_name):
		_anim_player.play(anim_name, 0.18)
		_cur_anim = anim_name

func _find_anim_player(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node
	for ch in node.get_children():
		var found := _find_anim_player(ch)
		if found:
			return found
	return null

func _load_glb(res_path: String) -> Node3D:
	if not ResourceLoader.exists(res_path):
		return null
	var packed := ResourceLoader.load(res_path) as PackedScene
	if packed:
		return packed.instantiate() as Node3D
	return null
