"""Room layout in metres, shared by build_office.py (Blender) and the helper scripts.

World frame: origin at the inner wall corner at plank-top level. +X runs along the window wall
toward the viewer, +Y along the desk wall, +Z up. Sizes come from measure.py (back-projection of
the daylight concept through the solved camera), rounded to real-world values.
"""

H = 2.70            # wall height above the planks
W = 2.92            # desk-wall interior length (along Y)
D = 2.49            # window-wall interior length (along X)
T = 0.19            # wall thickness: inner plaster + core + outer skin
T_INNER, T_OUTER = 0.015, 0.03
PLANK = 0.03        # plank layer thickness; slab top at -PLANK
SLAB = 0.135        # slab thickness below the planks
GROUND_Z = -PLANK - SLAB

WINDOW = {"x0": 1.13, "x1": 1.90, "z0": 0.70, "z1": 2.38, "frame_y": (-0.135, -0.075)}

DESK = {"x0": 0.012, "x1": 0.78, "y0": 0.18, "y1": 2.66, "h": 0.73, "top": 0.045, "panel": 0.06}
DESK_MAT = {"x0": 0.20, "x1": 0.60, "y0": 1.04, "y1": 1.88, "h": 0.004}
CREDENZA = {
    "x0": 0.90, "x1": 2.08, "y0": 0.012, "y1": 0.40, "h": 0.50,
    "top": 0.035, "panel": 0.035, "back": 0.014, "divider_x": 1.49, "divider_t": 0.028,
}
RISER = {"x0": 0.94, "x1": 1.32, "y0": 0.10, "y1": 0.30, "h": 0.055, "t": 0.014}
RUG = {"x0": 0.92, "x1": 2.02, "y0": 0.68, "y1": 2.22, "h": 0.005}

# Wall frames on the desk wall (plane X=0). y/z are the outer-frame centre; w/h outer size.
FRAMES = [
    {"id": "patent_sound", "art": "recognition-patent-2020.jpg", "y": 0.49, "z": 2.067, "w": 0.465, "h": 0.555, "margin": 0.05},
    {"id": "patent_meeting", "art": "recognition-patent-2019.jpg", "y": 1.006, "z": 2.067, "w": 0.465, "h": 0.555, "margin": 0.05},
    {"id": "techalley", "art": "recognition-techalley-2022.jpg", "y": 0.405, "z": 1.533, "w": 0.294, "h": 0.324, "margin": 0.03},
    {"id": "techcrunch", "art": "recognition-techcrunch-2021.jpg", "y": 0.79, "z": 1.563, "w": 0.407, "h": 0.27, "margin": 0.03},
    {"id": "coolcompanies", "art": "recognition-cool-companies-2019.png", "y": 1.172, "z": 1.565, "w": 0.271, "h": 0.272, "margin": 0.03},
]
FRAME_PROFILE, FRAME_DEPTH = 0.025, 0.028

# Right-wall vertical column (clock, calendar, 5-peg oak rail + lanyard) centred at y = 2.28.
CLOCK = {"y": 2.28, "z": 2.24, "diameter": 0.38}
CALENDAR = {"y": 2.28, "z": 1.72, "w": 0.40, "h": 0.37}
PEG_RAIL = {"y": 2.28, "z": 1.425, "w": 0.46, "h": 0.044, "d": 0.022, "pegs": 5, "peg_r": 0.008, "peg_len": 0.032}
# Oak-trimmed charcoal felt pinboard aligned directly below the left/centre wall frames.
PINBOARD = {"y": 0.61, "z": 1.195, "w": 0.70, "h": 0.23, "d": 0.024, "frame": 0.018}
# Lanyard: one 21 mm strap hanging from the rightmost peg on the oak rail down to the clip crimp.
LANYARD = {"y": 2.46, "hook_z": 1.425, "badge_z": 0.995, "x": 0.036, "clip_top": 1.089, "strap_bottom": 1.085, "strap_width": 0.021}
LED_BAR = {"x": 0.11, "y": 0.075, "h": 1.40, "w": 0.028}

MONITOR = {"x": 0.25, "y": 1.46}          # display foot centre on the desk mat
KEYBOARD = {"x": 0.47, "y": 1.40}
MOUSE = {"x": 0.47, "y": 1.72}
BONSAI = {"x": 0.48, "y": 2.35}
# Binders stand upright against an oak-and-brass globe bookend on the desk left, keeping their original 0.27 x 0.32 x 0.036 dimensions.
BINDERS = {"x": 0.33, "y_portico": 0.31, "y_agi": 0.354, "bw": 0.27, "bl": 0.32, "bt": 0.036}
BOOKEND = {"x0": 0.25, "x1": 0.41, "y0": 0.376, "y1": 0.505, "h": 0.155, "t": 0.016}
CARD_STAND = {"x": 0.28, "y": 0.72}

BALL = {"x": 1.48, "y": 1.38, "r": 0.11}
# Bonsai turntable plinth on the desk: low dark cylinder with green band; the bonsai levitates `hover` m above it.
BONSAI_BASE = {"h": 0.018, "r": 0.140, "hover": 0.042}
# Desk right: headphones on their stand beside the levitating bonsai (decorative only).
HEADPHONES = {"x": 0.36, "y": 2.00}
# Credenza top-shelf row at real-world relative scale: 46 cm DJ deck, 15.5 cm decorative gamepad, oak riser with 11 cm Pi and 8.2 cm Dragon Ball.
DJ = {"x": 1.81, "y": 0.205}
GAMEPAD = {"x": 1.45, "y": 0.24, "rot": 150.0}
PI = {"x": 1.21, "y": 0.20}
DRAGONBALL = {"x": 1.03, "y": 0.20}
# Divided lower shelf: left bay (x=1.504..2.045) holds Betrayal by the divider and Tsuro beside it, covers turned to
# CAM_Playground, with the tiles and the Haunt Die in front of Tsuro;
# right bay (x=0.935..1.476) holds all three EXIT games angled/fanned neatly to fill the cubby.
BOARDGAME = {"x": 1.66, "y": 0.28, "rot": -30.0, "w": 0.304, "d": 0.076}
TSORU = {"x": 1.84, "y": 0.28, "rot": -40.0, "w": 0.22, "d": 0.05}
# fan: each tile's offset from (x, y) and its yaw, bottom tile first.
TILES = {"x": 1.955, "y": 0.32, "w": 0.09, "fan": ((0.0, 0.0, 8.0), (0.004, 0.002, -6.0), (-0.002, -0.002, 14.0))}
DIE = {"x": 1.85, "y": 0.35, "rot": 20.0, "w": 0.022}
EXIT_ADVENT = {"x": 1.34, "y": 0.25, "rot": -22.0, "upright": True}
EXIT_CABIN = {"x": 1.19, "y": 0.22, "rot": -28.0, "upright": True}
EXIT_PHARAOH = {"x": 1.03, "y": 0.22, "rot": -26.0, "upright": True}
