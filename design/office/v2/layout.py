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
CREDENZA = {"x0": 0.90, "x1": 2.08, "y0": 0.012, "y1": 0.40, "h": 0.50, "top": 0.035, "panel": 0.035}

# Wall frames on the desk wall (plane X=0). y/z are the outer-frame centre; w/h outer size.
FRAMES = [
    {"id": "patent_sound", "art": "recognition-patent-2020.jpg", "y": 0.49, "z": 2.067, "w": 0.465, "h": 0.555, "margin": 0.05},
    {"id": "patent_meeting", "art": "recognition-patent-2019.jpg", "y": 1.006, "z": 2.067, "w": 0.465, "h": 0.555, "margin": 0.05},
    {"id": "techalley", "art": "recognition-techalley-2022.jpg", "y": 0.405, "z": 1.533, "w": 0.294, "h": 0.324, "margin": 0.03},
    {"id": "techcrunch", "art": "recognition-techcrunch-2021.jpg", "y": 0.79, "z": 1.563, "w": 0.407, "h": 0.27, "margin": 0.03},
    {"id": "coolcompanies", "art": "recognition-cool-companies-2019.png", "y": 1.172, "z": 1.565, "w": 0.271, "h": 0.272, "margin": 0.03},
]
FRAME_PROFILE, FRAME_DEPTH = 0.025, 0.028

CLOCK = {"y": 1.79, "z": 2.13, "diameter": 0.40}
CALENDAR = {"y": 2.36, "z": 2.10, "w": 0.43, "h": 0.40}
PINBOARD = {"y": 0.56, "z": 1.125, "w": 0.60, "h": 0.15, "d": 0.025}
# Lanyard: one 21 mm strap in front of the badge (x = 0.032), from the wall hook to the clip crimp.
LANYARD = {"y": 2.595, "hook_z": 1.80, "badge_z": 1.34, "x": 0.032, "clip_top": 1.434, "strap_bottom": 1.430, "strap_width": 0.021}
LED_BAR = {"x": 0.11, "y": 0.075, "h": 1.40, "w": 0.028}

MONITOR = {"x": 0.24, "y": 1.44}          # display foot centre on the desk
KEYBOARD = {"x": 0.47, "y": 1.40}
MOUSE = {"x": 0.47, "y": 1.75}
BONSAI = {"x": 0.36, "y": 2.36}
BINDERS = {"x": 0.30, "y": 0.42}
CARD_STAND = {"x": 0.25, "y": 0.78}

BALL = {"x": 1.48, "y": 1.31, "r": 0.11}
# Bonsai turntable base on the desk: a low dark plinth with a forest-green side band.
BONSAI_BASE = {"h": 0.018, "r": 0.140}
# Top-shelf row, from the viewer's end: DJ deck (1.69-2.05), headphone stand, Pi easel, Dragon Ball.
DJ = {"x": 1.87, "y": 0.21}
HEADPHONES = {"x": 1.48, "y": 0.19}
PI = {"x": 1.27, "y": 0.20}
DRAGONBALL = {"x": 1.06, "y": 0.20}
BOARDGAME = {"x": 1.80, "y": 0.21}
DIE = {"x": 1.12, "y": 0.26}
# Bottom shelf, left to right: EXIT stack, Advent Calendar (wider, scaled to shelf), Tsuro, Betrayal.
TSORU = {"x": 1.51, "y": 0.19, "rot": 4.0}
EXIT_STACK = {"x": 1.03, "y": 0.145, "rot": 5.0}
EXIT_ADVENT = {"x": 1.25, "y": 0.20, "rot": 2.0}
