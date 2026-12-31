class_name WorldMath
extends RefCounted

const WATER_Y: float = -0.15
const LAKE_CENTER := Vector2(-36.0, 96.0)
const ARENA_CENTER := Vector2(-88.0, -12.0)
const ARENA_RADIUS: float = 24.0
const SPAWN_POS := Vector2(0.0, 52.0)

static func river_x(z: float) -> float:
	return 22.0 + sin(z * 0.018) * 18.0 + sin(z * 0.043) * 6.0

static func path_x(z: float) -> float:
	return sin(z * 0.024) * 10.0

static func height_at(x: float, z: float) -> float:
	var h: float = 2.6
	h += sin(x * 0.019 + 0.4) * cos(z * 0.016 - 0.2) * 3.8
	h += sin(x * 0.043 - z * 0.031) * 1.45
	h += cos(x * 0.088 + z * 0.072) * 0.48

	# Rising mountain rim around outer valley
	var rad: float = sqrt(x * x + z * z)
	var rim: float = clampf((rad - 115.0) / 115.0, 0.0, 1.0)
	h += rim * rim * 28.0

	# Flatten spawn clearing gently
	var sd: float = Vector2(x - SPAWN_POS.x, z - SPAWN_POS.y).length()
	var sf: float = 1.0 - smoothstep(10.0, 26.0, sd)
	h = lerpf(h, 2.2, sf * 0.85)

	# Flatten Emberfall Boss Arena
	var ad: float = Vector2(x - ARENA_CENTER.x, z - ARENA_CENTER.y).length()
	var af: float = 1.0 - smoothstep(ARENA_RADIUS - 4.0, ARENA_RADIUS + 12.0, ad)
	h = lerpf(h, 3.0, af)

	# Carve winding river bed
	var rd: float = absf(x - river_x(z))
	var r_carve: float = 1.0 - smoothstep(4.2, 13.5, rd)
	h = lerpf(h, -2.2, r_carve)

	# Carve lake basin overlooking shore
	var ld: float = Vector2(x - LAKE_CENTER.x, z - LAKE_CENTER.y).length()
	var l_carve: float = 1.0 - smoothstep(24.0, 42.0, ld)
	h = lerpf(h, -2.6, l_carve)

	return h

static func smoothstep(edge0: float, edge1: float, x: float) -> float:
	var t: float = clampf((x - edge0) / (edge1 - edge0), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)
