"""Day and Night light rigs, outside backdrops and worlds.

Built by build_office.py, which calls bind() with itself first so the shared helpers
(box, node_mat, tiled, ...) and constants resolve here as plain names.
"""
import math

import bpy  # noqa: F401

from mathutils import Matrix, Vector  # noqa: F401

HELPERS = ("box", "cylinder", "node_mat", "simple", "image", "tiled", "printed", "paint", "glass",
           "collection", "link", "finish", "L", "PH", "TEX", "HERE", "MINT", "FOREST")


def bind(B):
    g = globals()
    for k in HELPERS:
        g[k] = getattr(B, k)



def world(name, hdri=None, strength=1.0, rotation=0.0, colour=(0.05, 0.05, 0.05)):
    wd = bpy.data.worlds.new(name)
    wd.use_fake_user = True
    wd.use_nodes = True
    nt = wd.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Strength"].default_value = strength
    if hdri:
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdri), check_existing=True)
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0, 0, rotation)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (*colour, 1)
    return wd


def light(name, kind, coll, loc, rot=None, power=10.0, colour=(1, 1, 1), size=0.1, size_y=None, aim=None, spread=None):
    ld = bpy.data.lights.new(name, kind)
    ld.color = colour
    ld.energy = power
    if kind == "AREA":
        ld.shape = "RECTANGLE" if size_y else "SQUARE"
        ld.size = size
        if size_y:
            ld.size_y = size_y
        if spread is not None:
            ld.spread = math.radians(spread)
    elif kind == "SUN":
        ld.angle = math.radians(size)
    else:
        ld.shadow_soft_size = size
    ob = bpy.data.objects.new(name, ld)
    coll.objects.link(ob)
    ob.location = loc
    if aim is not None:
        ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    elif rot is not None:
        ob.rotation_euler = rot
    return ob


def backdrop(name, coll, colour, strength, night=False):
    """Camera-only emissive card outside the window: bright sky by day, a dark city by night."""
    m, nt, b = node_mat(name)
    nt.nodes.remove(b)
    out = nt.nodes["Material Output"]
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    if night:
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.inputs["Scale"].default_value = 9.0
        brick.inputs["Color1"].default_value = (0.9, 0.55, 0.22, 1)
        brick.inputs["Color2"].default_value = (0.010, 0.014, 0.030, 1)
        brick.inputs["Mortar"].default_value = (0.008, 0.011, 0.024, 1)
        brick.inputs["Mortar Size"].default_value = 0.06
        noise = nt.nodes.new("ShaderNodeTexWhiteNoise")
        gt = nt.nodes.new("ShaderNodeMath")
        gt.operation = "GREATER_THAN"
        gt.inputs[1].default_value = 0.83
        nt.links.new(brick.outputs["Fac"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Value"], gt.inputs[0])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (*colour, 1)
        mix.inputs["B"].default_value = (0.85, 0.55, 0.25, 1)
        nt.links.new(gt.outputs["Value"], mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], em.inputs["Color"])
    else:
        em.inputs["Color"].default_value = (*colour, 1)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    # The overview camera sees past the wall ends, so it gets a card only a little wider than the window;
    # render_lookdev swaps in the "_Zone" card for perspective cameras.
    w = L.WINDOW
    for suffix, mx, z0, z1 in (("", 0.25, 0.25, 0.25), ("_Zone", 1.5, 1.0, 1.5)):
        ob = box(name + suffix, w["x0"] - mx, w["x1"] + mx, -L.T - 0.06, -L.T - 0.05, w["z0"] - z0, w["z1"] + z1, m, coll, bevel=0)
        for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
            setattr(ob, attr, False)


def build_rigs(M):
    day = collection("RIG_Day")
    night = collection("RIG_Night")
    # Day: a strong, sharp sun through the window (floor patch) and over the window wall (slanted patch on
    # the desk wall); fills stay low so the patches read.
    sun_dir = Vector((-0.30, 0.80, -0.58)).normalized()
    s = light("Sun", "SUN", day, (1.5, -3.0, 4.0), power=13.0, colour=(1.0, 0.88, 0.72), size=0.5)
    s.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    ground_sun(s, 1.2, 14.0)
    light("Fill_Day", "AREA", day, (9.0, -3.5, 7.0), power=150, colour=(1.0, 0.95, 0.88), size=12.0, aim=(1.2, 1.4, 1.0))
    light("Fill_Interior", "AREA", day, (2.3, 1.9, 2.5), power=15, colour=(1.0, 0.95, 0.88), size=1.6, aim=(0.4, 0.8, 0.9))
    backdrop("Outside_Day", day, (1.0, 0.99, 0.97), 2.5)
    # Night: smooth diffused Mint Signal bias lighting (corner LED bar + monitor backlight), balanced
    # with warm 2900K architectural gallery wall-wash, warm recessed credenza shelf LEDs, subtle warm
    # amber Dragon Ball glow and cool twilight moonlight through the window.
    b = L.LED_BAR
    light("LED_WallWash", "AREA", night, (b["x"] - 0.03, b["y"], b["h"] / 2 + 0.05), power=5.8, colour=MINT,
          size=0.045, size_y=b["h"] - 0.1, spread=115, aim=(b["x"] - 1.0, b["y"] + 0.52, b["h"] / 2 + 0.05))
    m = L.MONITOR
    light("Monitor_Backlight", "AREA", night, (m["x"] - 0.07, m["y"], 1.15), power=7.2, colour=MINT, size=0.56, size_y=0.28,
          spread=125, aim=(-1.0, m["y"], 1.25))
    light("Monitor_Spill", "AREA", night, (m["x"] + 0.05, m["y"], 1.15), power=2.8, colour=(0.75, 0.95, 0.9), size=0.62, size_y=0.34,
          aim=(1.5, m["y"], 0.8))
    # Warm architectural gallery grazing wash over the back wall (frames, pinboard, clock, calendar, peg rail, bonsai).
    light("Gallery_Wash_Night", "AREA", night, (0.58, 1.38, 2.62), power=6.2, colour=(1.0, 0.76, 0.48),
          size=1.85, size_y=0.24, spread=95, aim=(0.0, 1.38, 1.55))
    # Subtle warm architectural recessed strips inside both credenza bays so board games and the haunt die read cleanly.
    c = L.CREDENZA
    bay_z = c["h"] - c["top"] - 0.008
    # The left strip sits at the front edge: the game boxes stand upright, so light from behind leaves their covers dark.
    light("Cred_Shelf_Light_L", "AREA", night, (1.78, 0.35, bay_z), power=0.85, colour=(1.0, 0.70, 0.38),
          size=0.40, size_y=0.05, spread=115, aim=(1.78, 0.33, 0.105))
    light("Cred_Shelf_Light_R", "AREA", night, (1.20, 0.23, bay_z), power=1.05, colour=(1.0, 0.70, 0.38),
          size=0.40, size_y=0.05, spread=115, aim=(1.20, 0.23, 0.105))
    # Soft warm amber accent pool right around the 4-star Dragon Ball on the oak riser.
    db = L.DRAGONBALL
    light("DragonBall_Glow_Night", "POINT", night, (db["x"], db["y"], c["h"] + L.RISER["h"] + 0.048),
          power=0.32, colour=(1.0, 0.52, 0.12), size=0.05)
    # Soft overhead/front accent light on the levitating bonsai so foliage and bark read cleanly at night
    # and cast a soft drop shadow onto the black plinth below, plus a faint mint hover reflection on the plinth.
    bs = L.BONSAI
    bh = L.DESK["h"] + L.BONSAI_BASE["h"]
    light("Bonsai_Spot_Night", "AREA", night, (bs["x"] + 0.24, bs["y"] - 0.12, bh + 0.72), power=1.6,
          colour=(0.94, 0.97, 0.90), size=0.38, spread=72, aim=(bs["x"], bs["y"], bh + 0.20))
    light("Bonsai_HoverGlow_Night", "POINT", night, (bs["x"], bs["y"], bh + 0.016), power=0.09,
          colour=MINT, size=0.055)
    light("Moon", "SUN", night, (1.5, -3.0, 4.0), power=0.85, colour=(0.58, 0.72, 1.0), size=1.8).rotation_euler = \
        sun_dir.to_track_quat("-Z", "Y").to_euler()
    light("Fill_Night", "AREA", night, (9.0, -3.5, 7.0), power=82, colour=(0.74, 0.80, 0.92), size=9.0, aim=(1.2, 1.4, 1.0))
    backdrop("Outside_Night", night, (0.012, 0.018, 0.042), 1.15, night=True)
    world("World_Day", PH / "hdri" / "kloofendal_43d_clear_puresky_2k.hdr", strength=0.15, rotation=math.radians(20))
    world("World_Night", PH / "hdri" / "moonless_golf_1k.hdr", strength=0.04)


def ground_sun(sun, power, angle):
    """Light-link the sun away from the Ground shadow catcher and give the ground a weaker, softer twin.

    With the sun dominant, the catcher's shadow turns near black; the concept's ground shadow is pale and soft.
    """
    ground = bpy.data.objects.get("Ground")
    if ground is None:
        return
    excl = bpy.data.collections.new("Sun_Receivers")
    excl.objects.link(ground)
    excl.collection_objects[0].light_linking.link_state = "EXCLUDE"
    sun.light_linking.receiver_collection = excl
    ld = bpy.data.lights.new("Sun_Ground", "SUN")
    ld.energy = power
    ld.angle = math.radians(angle)
    ld.color = sun.data.color
    ob = bpy.data.objects.new("Sun_Ground", ld)
    sun.users_collection[0].objects.link(ob)
    ob.rotation_euler = sun.rotation_euler
    only = bpy.data.collections.new("SunGround_Receivers")
    only.objects.link(ground)
    ob.light_linking.receiver_collection = only
