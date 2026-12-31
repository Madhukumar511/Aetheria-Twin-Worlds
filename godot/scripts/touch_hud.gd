extends CanvasLayer

signal time_changed(hours: float)
signal jump_pressed()
signal attack_pressed()
signal sprint_toggled(on: bool)
signal boss_tp_pressed()
signal spawn_tp_pressed()

var joy_vec: Vector2 = Vector2.ZERO
var look_delta: Vector2 = Vector2.ZERO

var _joy_touch_id: int = -1
var _look_touch_id: int = -1
var _joy_center := Vector2(128.0, 560.0)
var _joy_radius: float = 72.0
var _joy_knob: ColorRect = null
var _joy_base: ColorRect = null

var _clock_lbl: Label = null
var _phase_lbl: Label = null
var _fps_lbl: Label = null
var _boss_box: Control = null
var _boss_bar: ProgressBar = null
var _time_slider: HSlider = null
var _sprint_on: bool = false
var _run_btn: Button = null

func _ready() -> void:
	layer = 5
	_build_ui()

func _process(_delta: float) -> void:
	if _fps_lbl:
		var fps := Engine.get_frames_per_second()
		var draws := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
		_fps_lbl.text = "%d FPS · %d draws" % [fps, draws]

func set_clock(hours: float, phase: String) -> void:
	if _clock_lbl:
		var hh := int(floor(hours)) % 24
		var mm := int(floor((hours - floor(hours)) * 60.0))
		_clock_lbl.text = "%02d:%02d" % [hh, mm]
	if _phase_lbl:
		_phase_lbl.text = phase.to_upper()

func set_boss_hud(visible_flag: bool, hp: float, max_hp: float) -> void:
	if _boss_box:
		_boss_box.visible = visible_flag
	if _boss_bar and max_hp > 0.0:
		_boss_bar.max_value = max_hp
		_boss_bar.value = hp

func _input(event: InputEvent) -> void:
	var vp_size := get_viewport().get_visible_rect().size
	if event is InputEventScreenTouch:
		var te := event as InputEventScreenTouch
		if te.pressed:
			if te.position.x < vp_size.x * 0.42 and te.position.y > vp_size.y * 0.35 and _joy_touch_id == -1:
				_joy_touch_id = te.index
				_joy_center = te.position
				_update_joy(te.position)
			elif te.position.x >= vp_size.x * 0.42 and _look_touch_id == -1:
				_look_touch_id = te.index
		else:
			if te.index == _joy_touch_id:
				_joy_touch_id = -1
				joy_vec = Vector2.ZERO
				_reset_joy_knob()
			elif te.index == _look_touch_id:
				_look_touch_id = -1
	elif event is InputEventScreenDrag:
		var de := event as InputEventScreenDrag
		if de.index == _joy_touch_id:
			_update_joy(de.position)
		elif de.index == _look_touch_id:
			look_delta += de.relative

func consume_look() -> Vector2:
	var d := look_delta
	look_delta = Vector2.ZERO
	return d

func _update_joy(pos: Vector2) -> void:
	var off := pos - _joy_center
	if off.length() > _joy_radius:
		off = off.normalized() * _joy_radius
	joy_vec = off / _joy_radius
	if _joy_base:
		_joy_base.position = _joy_center - Vector2(_joy_radius, _joy_radius)
	if _joy_knob:
		_joy_knob.position = _joy_center + off - Vector2(26.0, 26.0)

func _reset_joy_knob() -> void:
	var vp := get_viewport().get_visible_rect().size
	_joy_center = Vector2(128.0, vp.y - 128.0)
	if _joy_base:
		_joy_base.position = _joy_center - Vector2(_joy_radius, _joy_radius)
	if _joy_knob:
		_joy_knob.position = _joy_center - Vector2(26.0, 26.0)

func _make_panel_style(bg: Color, border: Color, rad: int = 8) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(rad)
	return sb

func _build_ui() -> void:
	var vp := get_viewport().get_visible_rect().size
	_joy_center = Vector2(128.0, maxf(240.0, vp.y - 128.0))

	# Top-left FPS + Title badge
	var fps_panel := PanelContainer.new()
	fps_panel.position = Vector2(18, 16)
	fps_panel.add_theme_stylebox_override("panel", _make_panel_style(Color(0.06, 0.05, 0.04, 0.62), Color(0.85, 0.65, 0.28, 0.55)))
	add_child(fps_panel)
	var fv := VBoxContainer.new()
	fps_panel.add_child(fv)
	var title := Label.new()
	title.text = "AETHERIA · GODOT 4 NATIVE"
	title.add_theme_font_size_override("font_size", 11)
	title.add_theme_color_override("font_color", Color(0.92, 0.74, 0.34))
	fv.add_child(title)
	_fps_lbl = Label.new()
	_fps_lbl.text = "-- FPS"
	_fps_lbl.add_theme_font_size_override("font_size", 16)
	_fps_lbl.add_theme_color_override("font_color", Color(0.97, 0.94, 0.86))
	fv.add_child(_fps_lbl)

	# Quick warp buttons
	var warp_row := HBoxContainer.new()
	warp_row.position = Vector2(18, 86)
	warp_row.add_theme_constant_override("separation", 8)
	add_child(warp_row)
	var b_spawn := _make_pill_btn("SPAWN", 74, 34)
	b_spawn.pressed.connect(func(): spawn_tp_pressed.emit())
	warp_row.add_child(b_spawn)
	var b_boss := _make_pill_btn("BOSS", 68, 34)
	b_boss.pressed.connect(func(): boss_tp_pressed.emit())
	warp_row.add_child(b_boss)

	# Top-right clock + phase
	var clk_panel := PanelContainer.new()
	clk_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	clk_panel.position = Vector2(-148, 16)
	clk_panel.custom_minimum_size = Vector2(130, 0)
	clk_panel.add_theme_stylebox_override("panel", _make_panel_style(Color(0.06, 0.05, 0.04, 0.62), Color(0.85, 0.65, 0.28, 0.55)))
	add_child(clk_panel)
	var cv := VBoxContainer.new()
	clk_panel.add_child(cv)
	_clock_lbl = Label.new()
	_clock_lbl.text = "17:37"
	_clock_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_clock_lbl.add_theme_font_size_override("font_size", 18)
	cv.add_child(_clock_lbl)
	_phase_lbl = Label.new()
	_phase_lbl.text = "GOLDEN HOUR"
	_phase_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_phase_lbl.add_theme_font_size_override("font_size", 10)
	_phase_lbl.add_theme_color_override("font_color", Color(0.86, 0.72, 0.45))
	cv.add_child(_phase_lbl)

	# Top-center boss HP bar
	_boss_box = VBoxContainer.new()
	_boss_box.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_boss_box.position = Vector2(-180, 18)
	_boss_box.custom_minimum_size = Vector2(360, 0)
	_boss_box.visible = false
	add_child(_boss_box)
	var bn := Label.new()
	bn.text = "EMBERFALL GIANT"
	bn.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bn.add_theme_font_size_override("font_size", 13)
	bn.add_theme_color_override("font_color", Color(0.65, 1.0, 0.76))
	_boss_box.add_child(bn)
	_boss_bar = ProgressBar.new()
	_boss_bar.custom_minimum_size = Vector2(360, 14)
	_boss_bar.show_percentage = false
	_boss_bar.max_value = 300.0
	_boss_bar.value = 300.0
	_boss_box.add_child(_boss_bar)

	# Bottom-center 24h time slider
	var tbox := HBoxContainer.new()
	tbox.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	tbox.position = Vector2(-140, -52)
	tbox.custom_minimum_size = Vector2(280, 32)
	add_child(tbox)
	var tl := Label.new()
	tl.text = "TIME"
	tl.add_theme_font_size_override("font_size", 11)
	tl.add_theme_color_override("font_color", Color(0.92, 0.84, 0.65))
	tbox.add_child(tl)
	_time_slider = HSlider.new()
	_time_slider.min_value = 0.0
	_time_slider.max_value = 23.95
	_time_slider.step = 0.05
	_time_slider.value = 17.62
	_time_slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_time_slider.value_changed.connect(func(v: float): time_changed.emit(v))
	tbox.add_child(_time_slider)

	# Left virtual joystick visual
	_joy_base = ColorRect.new()
	_joy_base.color = Color(0.08, 0.07, 0.05, 0.34)
	_joy_base.size = Vector2(_joy_radius * 2.0, _joy_radius * 2.0)
	_joy_base.position = _joy_center - Vector2(_joy_radius, _joy_radius)
	_joy_base.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_joy_base)

	_joy_knob = ColorRect.new()
	_joy_knob.color = Color(0.86, 0.68, 0.32, 0.72)
	_joy_knob.size = Vector2(52, 52)
	_joy_knob.position = _joy_center - Vector2(26, 26)
	_joy_knob.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_joy_knob)

	# Right-side action buttons
	var act := GridContainer.new()
	act.columns = 2
	act.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	act.position = Vector2(-186, -162)
	act.add_theme_constant_override("h_separation", 12)
	act.add_theme_constant_override("v_separation", 12)
	add_child(act)

	var b_jump := _make_pill_btn("JUMP", 76, 62)
	b_jump.pressed.connect(func(): jump_pressed.emit())
	act.add_child(b_jump)

	_run_btn = _make_pill_btn("RUN", 76, 62)
	_run_btn.pressed.connect(func():
		_sprint_on = not _sprint_on
		_run_btn.text = "RUN*" if _sprint_on else "RUN"
		sprint_toggled.emit(_sprint_on)
	)
	act.add_child(_run_btn)

	var spacer := Control.new()
	act.add_child(spacer)

	var b_atk := _make_pill_btn("ATK", 82, 68)
	b_atk.add_theme_stylebox_override("normal", _make_panel_style(Color(0.62, 0.40, 0.12, 0.85), Color(1.0, 0.82, 0.38, 0.95), 34))
	b_atk.pressed.connect(func(): attack_pressed.emit())
	act.add_child(b_atk)

func _make_pill_btn(label: String, w: float, h: float) -> Button:
	var b := Button.new()
	b.text = label
	b.custom_minimum_size = Vector2(w, h)
	b.add_theme_font_size_override("font_size", 13)
	b.add_theme_color_override("font_color", Color(0.98, 0.95, 0.88))
	b.add_theme_stylebox_override("normal", _make_panel_style(Color(0.10, 0.08, 0.06, 0.72), Color(0.85, 0.65, 0.28, 0.72), int(h * 0.45)))
	b.add_theme_stylebox_override("pressed", _make_panel_style(Color(0.54, 0.36, 0.12, 0.9), Color(1.0, 0.85, 0.45, 1.0), int(h * 0.45)))
	return b
