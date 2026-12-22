"""Shared settings for the bake pipeline: paths, movers, zones, atlases and bake modes.

Imported by prepare.py, bake.py, encode.py, posters.py (inside Blender) and export_glb.py.
RUNTIME_CONTRACT.md is the spec for every name here.
"""

import json
import os
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
V2 = HERE.parent
REPO = V2.parents[2]
OUT = REPO / "static" / "models" / "office"
# OFFICE_BAKE_WORK moves the intermediates (prepared blend, EXRs, PNGs) out of the repo.
WORK = pathlib.Path(os.environ.get("OFFICE_BAKE_WORK", HERE / "work")).resolve()  # Blender cannot load images from relative paths
PREPARED = WORK / "prepared.blend"
EXR = WORK / "exr"
PNG = WORK / "png"
META = WORK / "bake_meta.json"

BLENDER = os.environ.get("BLENDER", r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe")
GLTF_TRANSFORM = "npx -y @gltf-transform/cli@4.5.1"
KTX_BIN = os.environ.get("KTX_BIN", "")  # folder holding toktx.exe; empty means it is on PATH

# Same zone table as the phase A export: name prefixes of top-level objects or prop roots.
ZONES = {
    "apps": ("PROP_display", "Display_", "PROP_keyboard", "STANDIN_keyboard", "PROP_mouse", "STANDIN_mouse",
             "MonitorBacklight"),
    "showcase": ("Frame_", "PROP_clock", "Calendar"),
    "clients": ("Binder_", "CardStand", "EngCard_", "Pinboard", "PinCard_", "Pin_"),
    "contact": ("Lanyard_", "Badge", "PROP_clip", "STANDIN_clip"),
    "playground": ("PROP_ball", "STANDIN_ball", "Ball", "PROP_dj", "STANDIN_dj", "PROP_gamepad",
                   "PI_Easel", "PROP_pi", "STANDIN_pi", "Pi_", "PROP_dragonball",
                   "STANDIN_dragonball", "DragonBall_", "PROP_die", "STANDIN_die", "PROP_boardgame", "Game_",
                   "Cred_"),
}

# Mover node -> (zone, object names; a name ending in "/" takes that root's whole mesh hierarchy).
MOVERS = {
    "DYN_badge": ("contact", ["Badge", "PROP_clip/", "STANDIN_clip/"]),
    "DYN_lanyard": ("contact", ["Lanyard_Strap"]),
    "DYN_engcard_assessment": ("clients", ["EngCard_assessment", "EngCard_Tab"]),
    "DYN_engcard_fixed": ("clients", ["EngCard_fixed"]),
    "DYN_engcard_embedded": ("clients", ["EngCard_embedded"]),
    "DYN_binder_agi": ("clients", ["Binder_agi/"]),
    "DYN_binder_portico": ("clients", ["Binder_portico/"]),
    "DYN_pincard_luke": ("clients", ["PinCard_luke", "Pin_luke"]),
    "DYN_pincard_anthony": ("clients", ["PinCard_anthony", "Pin_anthony"]),
    "DYN_pincard_cathy": ("clients", ["PinCard_cathy", "Pin_cathy"]),
    "DYN_ball": ("playground", ["PROP_ball/", "STANDIN_ball/"]),
    "DYN_die": ("playground", ["PROP_die/", "STANDIN_die/"]),
    "DYN_dragonball": ("playground", ["PROP_dragonball/", "STANDIN_dragonball/", "DragonBall_Star0",
                                      "DragonBall_Star1", "DragonBall_Star2", "DragonBall_Star3"]),
    "DYN_screen": ("apps", ["Display_Screen"]),
}

# Never exported and never baked onto.
DROP_COLLECTIONS = ("Cameras", "Ground", "RIG_Day", "RIG_Night")
DROP_PREFIXES = ("Outside_", "Ground")

# Per-prop triangle budgets (RESEARCH.md section 5: <= 150k visible on phones). Unlisted meshes keep theirs.
# Bonsai: multi-chunk scan welded before collapse (prepare.py); 30k keeps the leaves and pot smooth.
# Clip: modelled badge hardware; 2k is its ceiling.
# The bonsai below 30k (14k, 20k) broke its trunk into shards.
TRI_BUDGET = {
    "PROP_bonsai": 30000, "PROP_mouse": 2500, "PROP_keyboard": 6000, "PROP_headphones": 6000,
    "PROP_dj": 9000, "PROP_die": 1200, "PROP_clip": 2000, "PROP_ball": 3000, "PROP_pi": 4000,
    "PROP_dragonball": 1500, "PROP_clock": 3000, "PROP_gamepad": 4500,
}

# Wall-clock hands: movers with a shared origin at the clock centre, local +Z = the face normal into
# the room and local +Y = 12 o'clock (the hand geometry is turned to point there). The runtime sets
# rotation.z = -angle, in radians clockwise.
CLOCK_HANDS = {
    "DYN_clock_hour": ("hour", "wall_clock_hours_hand"),
    "DYN_clock_minute": ("minute", "wall_clock_minute_hand"),
    "DYN_clock_second": ("second", "wall_clock_second_hand"),
}
CLOCK_ZONE = "showcase"
# The calendar sheet below the static cord and peg: one quad, v-up UV0, aspect = width / height.
CALENDAR_PAGE = "DYN_calendar_page"

# Zone empty each mover hangs under.
MOVER_ZONE = {name: zone for name, (zone, _) in MOVERS.items()}
MOVER_ZONE.update({name: CLOCK_ZONE for name in CLOCK_HANDS})
MOVER_ZONE[CALENDAR_PAGE] = CLOCK_ZONE

# Lightmap atlases. density: target texels per metre before rounding the atlas to a power of two.
# angle: smart-project angle limit; high values fold 2 mm bevel strips into their faces instead of
# making each one an island. pad: gap between islands and the bake margin, in px. Every island costs
# its pad, so atlases with thousands of islands (prop scans, leaf cards) need a small one.
# The caps keep the lightmaps inside the 5 MB first-load budget: a 2048 UASTC map is ~1.4 MB even with RDO,
# and ETC1S bands visibly on these gradients.
ATLASES = {
    "room": {"density": 190, "max": 1024, "angle": 80, "pad": 6},        # walls, floor, slab, window, trim
    "furniture": {"density": 260, "max": 1024, "angle": 80, "pad": 6},   # desk and credenza
    "wall": {"density": 420, "max": 512, "angle": 70, "pad": 3},         # frames, clock, calendar, pinboard, LED bar
    "props": {"density": 420, "max": 512, "angle": 66, "pad": 2},        # desk and shelf props
    # the bonsai scan: smart-project charts keep trunk lighting smooth across faces; 512 px, AABB pack
    "plant": {"density": 0, "max": 512, "min": 512, "angle": 89, "pad": 1, "shape": "AABB", "rotate": False},
}
FURNITURE_MATS = ("DeskGrey", "CredenzaGrey", "ForestInlay", "DeskInlay", "DeskMat")
LM_UV = "Lightmap"
UV0 = "UVMap"


def atlas_for(group, material):
    if material.startswith(FURNITURE_MATS):
        return "furniture"
    if group == "room":
        return "room"
    return "wall" if group in ("showcase", "clients", "contact") else "props"


def safe(name):
    return re.sub(r"[^A-Za-z0-9]+", "", name.replace(".", "_"))


def zone_of(name):
    for zone, prefixes in ZONES.items():
        if name.startswith(prefixes):
            return zone
    return None


# Bake modes. The day and night bakes leave out the LED bar and the monitor: the glow bake carries those,
# so the runtime can scale them live. Light names are from lighting.py.
EMITTER_LIGHTS = {"led": ["LED_WallWash"], "backlight": ["Monitor_Backlight"], "spill": ["Monitor_Spill"]}
LED_EMISSION_NIGHT = 6.0   # render_lookdev.py night LEDDiffuser strength; glow R is baked at this level
# Glow maps encode against lmMax * GLOW_LM_SCALE so the emitter peaks do not clip while keeping fine gradient steps.
GLOW_LM_SCALE = 5
# Glow maps store a cube root (day and night a square root); baked-material.ts cubes it back.
GLOW_LM_POWER = 3.0


def load_meta():
    return json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}


def save_meta(update):
    meta = load_meta()
    meta.update(update)
    META.parent.mkdir(parents=True, exist_ok=True)
    with open(META, "w", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, indent=2)
    return meta
