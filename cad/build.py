#!/usr/bin/env python3
"""Smart Garden Railway - Faz 1 CAD üreteci.

params.json -> SolidCraft komut scriptleri (scripts/*.json) -> solidcraft-cli run
-> designs/*.sc (parametrik, düzenlenebilir), out/step, out/stl, out/3mf, renders/*.png

Kullanım:  python3 cad/build.py [parça ...]      (parça yoksa hepsi)
SolidCraft CLI yolu SOLIDCRAFT_CLI ortam değişkeniyle değiştirilebilir.
"""
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLI = os.environ.get(
    "SOLIDCRAFT_CLI",
    shutil.which("solidcraft-cli") or "/mnt/d/Tools/solidcraft/solidcraft-cli.exe",
)

RAW = json.loads((ROOT / "params.json").read_text())
UNITS = {"tread_taper": "", "curve_angle": "deg", "z_wheel": "", "pressure_ang": "deg",
         "rd_z_gear": "", "rd_z_pin": "",
         "rd_tilt": "deg", "crank_phase": "deg", "lb_yaw": "deg", "lt_yaw": "deg",
         "lb_stop_deg": "deg", "lt_stop_deg": "deg", "car_axle_swing": "deg"}
P = {}          # name -> (value, comment)
for group, items in RAW.items():
    if group.startswith("_"):
        continue
    for name, (value, comment) in items.items():
        P[name] = (value, comment)
def _eval_derived():
    """Türetilmiş (ifade) parametrelerin sayısal değerini Python tarafında da hesapla."""
    vals = {k: v for k, (v, _) in P.items() if not isinstance(v, str)}
    env = dict(vals, pi=math.pi, mm=1.0, sqrt=math.sqrt)
    for k, (v, _) in P.items():
        if isinstance(v, str):
            vals[k] = env[k] = eval(v.replace(" mm", ""), {"__builtins__": {}}, env)
    return vals


V = _eval_derived()   # sayısal değerler (kenar seçimi, dişli profili, kontrol için)


def params_cmds():
    cmds = []
    # Türetilmiş parametreler, başvurdukları parametrelerden sonra eklenir
    order = sorted(P.items(), key=lambda kv: isinstance(kv[1][0], str))
    for name, (value, comment) in order:
        unit = UNITS.get(name, "mm")
        expr = value if isinstance(value, str) else f"{value} {unit}".strip()
        cmds.append({"command": "parameters.add",
                     "params": {"name": name, "expression": expr, "unit": unit,
                                "comment": comment}})
    return cmds


def c(command, **params):
    return {"command": command, "params": params}


def poly(points):
    return c("sketch.line", points=[[str(x), str(y)] for x, y in points], closed=True)


# ---------------------------------------------------------------------------
# Ray profili (YZ düzleminde: u = dünya Y, v = dünya Z). side=+1 sol ray, -1 sağ ray.
# Ray başı iç yüzü (gauge face) |y| = yc - rail_head_w/2 olacak şekilde.
# ---------------------------------------------------------------------------
def rail_profile(yc):
    """yc: ray ekseni Y ifadesi (str). Kapalı çokgen noktaları (u, v)."""
    top = "(tie_t + rail_h)"
    hb = "(tie_t + rail_h - rail_head_h)"                  # ray başı alt seviyesi
    wt = "(tie_t + rail_h - rail_head_h - (rail_head_w - rail_web_w)/2)"  # 45° geçişin altı
    ft = "(tie_t + 1.5 mm)"                                # taban üstü
    pts = [
        (f"{yc} - rail_foot_w/2", "0 mm"),
        (f"{yc} + rail_foot_w/2", "0 mm"),
        (f"{yc} + rail_foot_w/2", ft),
        (f"{yc} + rail_web_w/2", ft),
        (f"{yc} + rail_web_w/2", wt),
        (f"{yc} + rail_head_w/2", hb),
        (f"{yc} + rail_head_w/2", f"{top} - rail_top_ch"),
        (f"{yc} + rail_head_w/2 - rail_top_ch", top),
        (f"{yc} - rail_head_w/2 + rail_top_ch", top),
        (f"{yc} - rail_head_w/2", f"{top} - rail_top_ch"),
        (f"{yc} - rail_head_w/2", hb),
        (f"{yc} - rail_web_w/2", wt),
        (f"{yc} - rail_web_w/2", ft),
        (f"{yc} - rail_foot_w/2", ft),
    ]
    return pts


RAIL_C = "(track_gauge/2 + rail_head_w/2)"   # ray ekseninin hat ekseninden uzaklığı


def lerp_w(a, b, t):
    return f"({a} + ({b} - {a}) * {t})"


def tongue_pts(x0, sx, yc):
    """Kırlangıç dili. x0: bağlantı düzlemi, sx: +1 dil +x yönünde çıkar, yc: dil ekseni Y.
    Dil gövdeye 1 mm gömülü başlar (birleşme için)."""
    back = f"({x0} - {sx} * 1 mm)"
    tip = f"({x0} + {sx} * dt_len)"
    wb = "(dt_neck - (dt_tip - dt_neck) / dt_len * 1 mm)"     # 1 mm geride genişlik
    return [
        (back, f"{yc} - {wb}/2"),
        (tip, f"{yc} - dt_tip/2"),
        (tip, f"{yc} + dt_tip/2"),
        (back, f"{yc} + {wb}/2"),
    ]


def socket_pts(x0, sx, yc):
    """Kırlangıç yuvası (diğer modülün dilini alır), dt_clear kadar büyütülmüş.
    sx: yuvanın gövdeye doğru derinleştiği yön."""
    out = f"({x0} - {sx} * 1 mm)"
    bot = f"({x0} + {sx} * (dt_len + dt_clear))"
    wo = "(dt_neck + 2*dt_clear - (dt_tip - dt_neck) / dt_len * 1 mm)"
    wi = "(dt_tip + 2*dt_clear + (dt_tip - dt_neck) / dt_len * dt_clear)"
    return [
        (out, f"{yc} - {wo}/2"),
        (bot, f"{yc} - {wi}/2"),
        (bot, f"{yc} + {wi}/2"),
        (out, f"{yc} + {wo}/2"),
    ]


def rail_end_chamfer_points(x, sign_x_inward):
    """Ray ucu kenarları: üst kenar ve iç (gauge) yüz dikey kenarı, her iki ray."""
    top = V["tie_t"] + V["rail_h"]
    yc = V["track_gauge"] / 2 + V["rail_head_w"] / 2
    gi = V["track_gauge"] / 2
    zmid = top - V["rail_head_h"] / 2 - V["rail_top_ch"] / 2
    pts = []
    for s in (1, -1):
        pts.append([x, s * yc, top])
        pts.append([x, s * gi, zmid])
    return pts


# ---------------------------------------------------------------------------
# Düz ray modülü
# ---------------------------------------------------------------------------
def straight_track(name="Track"):
    L, g2 = "track_len", "(rail_gap/2)"
    cmds = []
    # Uç traversleri (bağlantı) ve ara traversler
    cmds.append(c("solid.box", length="end_tie_w - rail_gap/2", width="tie_len", height="tie_t",
                  corner=["rail_gap/2", "-tie_len/2", "0 mm"], operation="new",
                  body_name=name, name="EndTie_A"))
    cmds.append(c("solid.box", length="end_tie_w - rail_gap/2", width="tie_len", height="tie_t",
                  corner=["track_len - end_tie_w", "-tie_len/2", "0 mm"], operation="join",
                  targets=[name], name="EndTie_B"))
    n_inner = int(round(V["track_len"] / V["tie_pitch"])) - 2
    for i in range(1, n_inner + 1):
        cmds.append(c("solid.box", length="tie_w", width="tie_len", height="tie_t",
                      corner=[f"tie_pitch * {i} + tie_pitch/2 - tie_w/2", "-tie_len/2", "0 mm"],
                      operation="join", targets=[name], name=f"Tie{i}"))
    # Raylar (sürekli taban kirişli; yatakta desteksiz basılır)
    cmds += [
        c("sketch.create", plane="YZ", name="RailProfiles"),
        poly(rail_profile(RAIL_C)),
        poly(rail_profile(f"-{RAIL_C}")),
        c("sketch.finish"),
        c("solid.extrude", distance=f"{L} - rail_gap", start_offset=g2, profiles="all",
          operation="join", targets=[name], name="Rails"),
    ]
    # Kırlangıç: B ucunda dil +joint_y, yuva -joint_y; A ucunda 180° simetrik.
    cmds += [
        c("sketch.create", plane="XY", name="Tongues"),
        poly(tongue_pts(L, 1, "joint_y")),
        poly(tongue_pts("0 mm", -1, "-joint_y")),
        c("sketch.finish"),
        c("solid.extrude", distance="tie_t", profiles="all", operation="join",
          targets=[name], name="TongueExt"),
        c("sketch.create", plane="XY", name="Sockets"),
        poly(socket_pts("0 mm", 1, "joint_y")),
        poly(socket_pts(L, -1, "-joint_y")),
        c("sketch.finish"),
        c("solid.extrude", distance="tie_t", profiles="all", operation="cut",
          targets=[name], name="SocketCut"),
    ]
    # Bahçe montajı için iki M3 vida deliği (orta traversler)
    mid = n_inner // 2
    for k, i in enumerate((mid, mid + 1)):
        cmds.append(c("solid.cylinder", diameter="m3_clear", height="tie_t",
                      base=[f"tie_pitch * {i} + tie_pitch/2", "0 mm", "0 mm"], axis="Z",
                      operation="cut", targets=[name], name=f"MountHole{k+1}"))
    # Ray uçlarına pah (flanş/tekerlek ek yerinde takılmasın)
    pts = rail_end_chamfer_points(V["rail_gap"] / 2, 1) + \
        rail_end_chamfer_points(V["track_len"] - V["rail_gap"] / 2, -1)
    cmds.append(c("solid.chamfer", edges=pts, distance="rail_end_ch", body=name))
    return cmds


# ---------------------------------------------------------------------------
# Viraj modülü (merkez orijinde kurulur, sonra başlangıç orijine taşınır)
# ---------------------------------------------------------------------------
def curve_track(name="Curve"):
    R = V["curve_radius"]
    th = math.radians(V["curve_angle"])
    cmds = []

    def end_block(body, op, targets=None):
        """Yerel çerçevede (bağlantı düzlemi x=0, modül x>0 tarafında) uç traversi +
        dil (-joint_y, -x yönüne) + yuva (+joint_y). Dünya: (u, v - R)."""
        out = [c("solid.box", length="end_tie_w - rail_gap/2", width="tie_len", height="tie_t",
                 corner=["rail_gap/2", "-tie_len/2 - curve_radius", "0 mm"], operation=op,
                 body_name=body, name=f"{body}_Tie", **({"targets": targets} if targets else {})),
               c("sketch.create", plane="XY", name=f"{body}_TongueSk"),
               poly([(x, f"{y} - curve_radius") for x, y in tongue_pts("0 mm", -1, "-joint_y")]),
               c("sketch.finish"),
               c("solid.extrude", distance="tie_t", profiles="all", operation="join",
                 targets=[body], name=f"{body}_Tongue"),
               c("sketch.create", plane="XY", name=f"{body}_SocketSk"),
               poly([(x, f"{y} - curve_radius") for x, y in socket_pts("0 mm", 1, "joint_y")]),
               c("sketch.finish"),
               c("solid.extrude", distance="tie_t", profiles="all", operation="cut",
                 targets=[body], name=f"{body}_Socket")]
        return out

    # A ucu (başlangıç)
    cmds += end_block(name, "new")
    # B ucu: A ucunun 180° (dikey eksen) döndürülmüş hâli bu modülde yerel olarak
    # "dil +joint_y, +x yönüne" demektir; aynı bloğu yerel olarak kurmak yerine
    # A bloğunu x=0 / y=-R etrafında 180° çevirip viraj açısı kadar döndürüyoruz.
    cmds += end_block("EndB", "new")
    cmds.append(c("solid.move", bodies=["EndB"], axis=[0, 0, 1], angle="180 deg"))
    cmds.append(c("solid.move", bodies=["EndB"], translate=["0 mm", "-2 * curve_radius", "0 mm"]))
    cmds.append(c("solid.move", bodies=["EndB"], axis=[0, 0, 1], angle="curve_angle"))

    # Ara traversler (radyal), dairesel desen
    arc = R * th
    n = int(round(arc / V["tie_pitch"])) - 1
    step = th / (n + 1)
    cmds.append(c("solid.box", length="tie_w", width="tie_len", height="tie_t",
                  corner=["-tie_w/2", "-tie_len/2 - curve_radius", "0 mm"], operation="new",
                  body_name="CTie", name="CTie"))
    cmds.append(c("solid.move", bodies=["CTie"], axis=[0, 0, 1], angle=f"{math.degrees(step)} deg"))
    if n > 1:
        cmds.append(c("solid.pattern.circular", bodies=["CTie"], axis="Z", count=n,
                      angle=f"{math.degrees(step * (n - 1))} deg"))
    tie_bodies = ["CTie"] + [f"CTie ({k})" for k in range(2, n + 1)]

    # Raylar: aynı profil, Z ekseni etrafında revolve
    cmds += [
        c("sketch.create", plane="YZ", name="CurveRailProfiles"),
        poly(rail_profile(f"(-curve_radius + {RAIL_C})")),
        poly(rail_profile(f"(-curve_radius - {RAIL_C})")),
        c("sketch.finish"),
        c("solid.revolve", axis="Z", angle="curve_angle - (rail_gap / curve_radius) * 1 rad",
          profiles="all", operation="new", body_name="CRails", name="CurveRails"),
        c("solid.move", bodies=["CRails", "CRails (2)"], axis=[0, 0, 1],
          angle="(rail_gap / 2 / curve_radius) * 1 rad"),
    ]
    cmds.append(c("solid.combine", target=name, tools=["EndB", "CRails", "CRails (2)"] + tie_bodies,
                  operation="join"))

    # Ray ucu pahları
    top = V["tie_t"] + V["rail_h"]
    zmid = top - V["rail_head_h"] / 2 - V["rail_top_ch"] / 2
    yc = V["track_gauge"] / 2 + V["rail_head_w"] / 2
    gi = V["track_gauge"] / 2
    a0 = V["rail_gap"] / 2 / R
    pts = []
    for ang in (a0, th - a0):
        for r, z in ((R + yc, top), (R - yc, top), (R + gi, zmid), (R - gi, zmid)):
            pts.append([r * math.sin(ang), -r * math.cos(ang), z])
    cmds.append(c("solid.chamfer", edges=pts, distance="rail_end_ch", body=name))
    # Başlangıç bağlantı noktası orijine
    cmds.append(c("solid.move", bodies=[name], translate=["0 mm", "curve_radius", "0 mm"]))
    return cmds


# ---------------------------------------------------------------------------
# Test tekerleği: YZ düzleminde (u = yarıçap, v = eksenel) profil, Z etrafında revolve.
# Arka yüz (flanş tarafı) z=0'da: baskı yüzeyi.
# ---------------------------------------------------------------------------
def wheel(name="Wheel", flanged=True):
    R = "(wheel_d/2)"
    Rf = f"({R} + flange_h)"
    rim = [
        (f"{Rf} - 0.4 mm", "0 mm"),
        (Rf, "0.4 mm"),
        (Rf, "0.4 mm + flange_tip_w"),
        (f"{R} + root_ch", "flange_t"),
        (R, "flange_t + root_ch"),
    ] if flanged else [(f"{R} - 0.4 mm", "0 mm"), (f"{R} + flange_t * tread_taper", "0.4 mm")]
    pts = [
        ("wheel_bore/2", "0 mm"),
        *rim,
        (f"{R} - (wheel_w - flange_t - root_ch) * tread_taper", "wheel_w"),
        (f"{R} - rim_t", "wheel_w"),
        (f"{R} - rim_t", "web_t"),
        ("boss_d/2", "web_t"),
        ("boss_d/2", "wheel_w"),
        ("wheel_bore/2", "wheel_w"),
    ]
    return [
        c("sketch.create", plane="YZ", name=f"{name}Profile"),
        poly(pts),
        c("sketch.finish"),
        c("solid.revolve", axis="Z", operation="new", body_name=name, name=f"{name}Revolve"),
    ]


def spacer(name="Spacer"):
    return [
        c("solid.cylinder", diameter="spacer_od", height="spacer_t", operation="new",
          body_name=name, name="SpacerOD"),
        c("solid.cylinder", diameter="spacer_id", height="spacer_t", operation="cut",
          targets=[name], name="SpacerID"),
    ]


# ---------------------------------------------------------------------------
# Test şasisi (iç çerçeve, 0-4-0, motorsuz). Kullanım yönü: x hat yönü, aks ekseni Y,
# z=0 aks merkez yüksekliği.
# ---------------------------------------------------------------------------
PLATE_YO = "(back_to_back/2 - spacer_t)"           # levha dış yüzü
PLATE_YI = f"({PLATE_YO} - plate_t)"


def frame(name="Frame", plen="plate_len", wb="wheelbase",
          xms=(("F", "1 * xm_x"), ("B", "-1 * xm_x")), hole="m3_tap", axles=None):
    """İç çerçeve. plen: levha boyu, wb: dingil mesafesi, xms: traversler (ad, X ifadesi),
    hole: travers deliği (m3_tap: gövde vidası; m3_clear: boji pivotu), axles: [(ad, X)]
    verilirse aks yuvaları buradan, yoksa ±wb/2."""
    cmds = []
    for s, nm in ((1, "L"), (-1, "R")):
        ycorner = PLATE_YI if s > 0 else f"-{PLATE_YO}"
        cmds.append(c("solid.box", length=plen, width="plate_t",
                      height="plate_above + plate_below",
                      corner=[f"-{plen}/2", ycorner, "-plate_below"],
                      operation="new" if s > 0 else "join",
                      **({"body_name": name} if s > 0 else {"targets": [name]}),
                      name=f"Plate{nm}"))
    for nm, xx in xms:
        cmds.append(c("solid.box", length="xm_size", width=f"2 * {PLATE_YI} + 2 mm",
                      height="xm_size",
                      corner=[f"{xx} - xm_size/2", f"-{PLATE_YI} - 1 mm",
                              "plate_above - xm_size"],
                      operation="join", targets=[name], name=f"Cross{nm}"))
        cmds.append(c("solid.cylinder", diameter=hole, height="xm_size",
                      base=[xx, "0 mm", "plate_above - xm_size"], axis="Z",
                      operation="cut", targets=[name], name=f"DeckHole{nm}"))
    for nm, x in (axles or [("F", f"1 * {wb}/2"), ("B", f"-1 * {wb}/2")]):
        cmds.append(c("solid.cylinder", diameter="6.5 mm", height=f"2 * {PLATE_YO} + 2 mm",
                      base=[x, f"-{PLATE_YO} - 1 mm", "0 mm"], axis="Y", operation="cut",
                      targets=[name], name=f"AxleBore{nm}"))
        for side, sn in ((1, "L"), (-1, "R")):
            ybase = f"{PLATE_YO} - bearing_w" if side > 0 else f"-{PLATE_YO} - 0.01 mm"
            cmds.append(c("solid.cylinder", diameter="bearing_od + bearing_clear",
                          height="bearing_w + 0.01 mm", base=[x, ybase, "0 mm"], axis="Y",
                          operation="cut", targets=[name], name=f"Bearing{nm}{sn}"))
    return cmds


# ---------------------------------------------------------------------------
# Tolerans kuponu: aks delikleri 3.8..4.2, rulman yuvaları 9.0..9.3 (+ etiket)
# ---------------------------------------------------------------------------
BORES = [3.8, 3.9, 4.0, 4.1, 4.2]
POCKETS = [9.0, 9.1, 9.2, 9.3]


def coupon(name="Coupon"):
    W, H, T = 82.0, 34.0, 6.0
    cmds = [c("solid.box", length=f"{W} mm", width=f"{H} mm", height=f"{T} mm",
              operation="new", body_name=name, name="CouponPlate")]
    for i, d in enumerate(BORES):
        x = 9 + i * 16
        cmds.append(c("solid.cylinder", diameter=f"{d} mm", height=f"{T} mm",
                      base=[f"{x} mm", "9 mm", "0 mm"], operation="cut", targets=[name],
                      name=f"Bore{i}"))
    for i, d in enumerate(POCKETS):
        x = 12 + i * 19
        cmds.append(c("solid.cylinder", diameter=f"{d} mm", height="4 mm",
                      base=[f"{x} mm", "24 mm", f"{T - 4} mm"], operation="cut", targets=[name],
                      name=f"Pocket{i}"))
        cmds.append(c("solid.cylinder", diameter="6.5 mm", height=f"{T} mm",
                      base=[f"{x} mm", "24 mm", "0 mm"], operation="cut", targets=[name],
                      name=f"PocketThru{i}"))
    cmds.append(c("sketch.create", plane="XY", offset=f"{T} mm", name="Labels"))
    for i, d in enumerate(BORES):
        cmds.append(c("sketch.text", text=f"{d:.1f}", at=[f"{5.5 + i * 16} mm", "1.8 mm"],
                      height=2.6))
    for i, d in enumerate(POCKETS):
        cmds.append(c("sketch.text", text=f"{d:.1f}", at=[f"{8.5 + i * 19} mm", "30 mm"],
                      height=2.6))
    cmds += [c("sketch.finish"),
             c("solid.extrude", distance="0.5 mm", direction="negative", profiles="all",
               operation="cut", targets=[name], name="LabelCut")]
    return cmds


# ---------------------------------------------------------------------------
# Montaj kontrolü: düz ray + şasi + 4 tekerlek + 2 aks
# ---------------------------------------------------------------------------
# Tekerlek temas noktasında yuvarlanma yarıçapı (ray ekseni tekerlek ekseninde)
# Konik tekerlekte en büyük yarıçap ray başı düz üst yüzünün iç (gauge) kenarına denk gelir
CONTACT_AXIAL = "(track_gauge/2 + rail_top_ch - back_to_back/2)"
CONTACT_R = f"(wheel_d/2 - ({CONTACT_AXIAL} - flange_t - root_ch) * tread_taper)"
AXLE_Z = f"(tie_t + rail_h + {CONTACT_R} + 0.05 mm)"   # 0.05 mm görünür boşluk


def assembly():
    cmds = straight_track("Track") + frame("Frame") + wheel("Wheel")
    xc = "track_len/2"
    cmds.append(c("solid.move", bodies=["Frame"], translate=[xc, "0 mm", AXLE_Z]))
    # Wheel: arka yüz z=0, +z dışa. Sol (y>0) için X etrafında -90°: +z -> +y
    names = []
    for k, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        nm = "Wheel" if k == 0 else f"Wheel ({k + 1})"
        if k > 0:
            cmds.append(c("solid.move", bodies=["Wheel"], copy=True))
        names.append((nm, sx, sy))
    for nm, sx, sy in names:
        cmds.append(c("solid.move", bodies=[nm], axis=[1, 0, 0],
                      angle="-90 deg" if sy > 0 else "90 deg"))
        cmds.append(c("solid.move", bodies=[nm],
                      translate=[f"{xc} + {sx} * wheelbase/2", f"{sy} * back_to_back/2", AXLE_Z]))
    for sx, nm in ((1, "AxleF"), (-1, "AxleB")):
        cmds.append(c("solid.cylinder", diameter="axle_d", height="back_to_back + 2*wheel_w",
                      base=[f"{xc} + {sx} * wheelbase/2", "-back_to_back/2 - wheel_w", AXLE_Z],
                      axis="Y", operation="new", body_name=nm, name=nm))
    return cmds


def print_orient(body, rot_axis=None, angle=None):
    """Baskı yönüne çevir ve yatağa (z=0) oturt."""
    out = []
    if rot_axis:
        out.append(c("solid.move", bodies=[body], axis=rot_axis, angle=angle))
    return out


# ---------------------------------------------------------------------------
# Faz 2: sonsuz vida aktarması
# ---------------------------------------------------------------------------
def gear_outline(z, m, alpha_deg, backlash=0.1, n_inv=5):
    """Düz involüt dişlinin kapalı çokgeni (merkez orijinde). backlash: bölüm dairesinde
    diş kalınlığından düşülen toplam boşluk [mm]."""
    a = math.radians(alpha_deg)
    rp = z * m / 2
    rb, ra, rf = rp * math.cos(a), rp + m, rp - 1.25 * m
    inv = lambda t: math.tan(t) - t
    half = math.pi / (2 * z) - backlash / (2 * rp) + inv(a)
    r0 = max(rb, rf)
    flank = []                                     # +y yanağı, tabandan tepeye (r, açı)
    if rf < r0:
        flank.append((rf, half))
    for i in range(n_inv + 1):
        r = r0 + (ra - r0) * i / n_inv
        flank.append((r, half - inv(math.acos(min(1.0, rb / r)))))
    tooth = [(r, -t) for r, t in flank] + [(r, t) for r, t in reversed(flank)]
    pts = []
    step = 2 * math.pi / z
    for k in range(z):
        phi = k * step
        pts += [(r * math.cos(t + phi), r * math.sin(t + phi)) for r, t in tooth]
        t0, t1 = flank[0][1] + phi, -flank[0][1] + phi + step
        pts += [(rf * math.cos(t0 + (t1 - t0) * j / 3), rf * math.sin(t0 + (t1 - t0) * j / 3))
                for j in (1, 2)]
    return [[round(x, 4), round(y, 4)] for x, y in pts]


def worm_wheel(name="WormWheel"):
    """Sonsuz vida karşı dişlisi: düz involüt dişli (vida kurşun açısı 5.7°; dişli
    genişliği boyunca helis sapması ~0.24 mm, geri boşlukla karşılanır).
    Arka yüz z=0, göbek +z. Delik dişli çizimine dahil (tek extrude)."""
    z, m = int(V["z_wheel"]), V["gear_m"]
    return [
        c("sketch.create", plane="XY", name=f"{name}Teeth"),
        c("sketch.line", points=gear_outline(z, m, V["pressure_ang"]), closed=True),
        c("sketch.circle.center", center=[0, 0], diameter="gear_bore"),
        c("sketch.finish"),
        c("solid.extrude", distance="gear_w", operation="new", body_name=name,
          name=f"{name}Body"),
        c("sketch.create", plane="XY", offset="gear_w", name=f"{name}HubSk"),
        c("sketch.circle.center", center=[0, 0], diameter="gear_hub_d"),
        c("sketch.circle.center", center=[0, 0], diameter="gear_bore"),
        c("sketch.finish"),
        c("solid.extrude", distance="gear_hub_len", operation="join", targets=[name],
          name=f"{name}Hub"),
        c("sketch.create", plane="XZ", name=f"{name}GrubSk"),
        c("sketch.circle.center", center=["0 mm", "-(gear_w + gear_hub_len/2)"],
          diameter="grub_tap"),
        c("sketch.finish"),
        c("solid.extrude", distance="gear_hub_d", direction="symmetric", operation="cut",
          targets=[name], name=f"{name}Grub"),
    ]


def worm(name="Worm"):
    """Tek ağızlı sonsuz vida (eksenel modül gear_m), eksen Z, göbek altta (z=0)."""
    p = "(pi * gear_m)"
    hw_root = f"({p}/4 + 1.25 * gear_m * tan(pressure_ang) - 0.05 mm)"
    hw_tip = f"({p}/4 - gear_m * tan(pressure_ang) - 0.05 mm)"
    r_root, r_tip = "(worm_pd/2 - 1.25 * gear_m)", "(worm_pd/2 + gear_m)"
    z0 = f"(worm_hub_len - {p})"                    # helis bir hatve önce başlar
    # XZ düzleminde sketch y = -z
    sec = [(r_root, f"-({z0} - {hw_root})"), (r_tip, f"-({z0} - {hw_tip})"),
           (r_tip, f"-({z0} + {hw_tip})"), (r_root, f"-({z0} + {hw_root})")]
    return [
        c("solid.cylinder", diameter="worm_hub_d", height="worm_hub_len", operation="new",
          body_name=name, name="WormHub"),
        c("solid.cylinder", diameter=f"2 * {r_root} + 0.02 mm", height="worm_len",
          base=["0 mm", "0 mm", "worm_hub_len"], operation="join", targets=[name],
          name="WormCore"),
        c("sketch.create", plane="XZ", name="WormThreadSec"),
        poly(sec),
        c("sketch.finish"),
        c("solid.coil", sketch="WormThreadSec", pitch=p, height=f"worm_len + 2 * {p}",
          operation="new", body_name="WormThread", name="WormCoil"),
        c("solid.cylinder", diameter=f"2 * {r_tip} + 1 mm", height="worm_len",
          base=["0 mm", "0 mm", "worm_hub_len"], operation="new", body_name="WormTrim",
          name="WormTrim"),
        c("solid.combine", target="WormThread", tools=["WormTrim"], operation="intersect"),
        # Helis ile göbeği birleştirmek SolidCraft 0.18.3'te >8 dk sürüyor: iki gövde
        # kesişik bırakılır, dilimleyici (Bambu Studio) baskıda birleştirir.
        c("solid.cylinder", diameter="worm_bore", height="worm_hub_len + worm_len",
          operation="cut", targets=[name], name="WormBore"),
        c("solid.chamfer", edges=[[V['worm_hub_d'] / 2, 0, 0]], distance="0.4 mm", body=name),
    ]


LOCO_AXLES = [("F", "loco_ax_p"), ("B", "-loco_ax_p")]


def motor_frame(name="Frame"):
    """2-4-0 motor bojisi; bütün ölçüler bojinin iki aksı arasındaki merkeze göre.
    Motor, silindir, kızak ve kollar bu şasiyle birlikte döner."""
    cmds = frame(name, plen="lb_frame_l", axles=LOCO_AXLES,
                 xms=(("F", "lb_cross_x"), ("B", "-lb_cross_x")))
    face = "motor_face_x"
    cmds += [
        c("solid.box", length="bulk_t", width=f"2 * {PLATE_YO}", height="fp_z - 0.5 mm - bulk_bottom",
          corner=[face, f"-{PLATE_YO}", "bulk_bottom"], operation="join", targets=[name], name="BulkheadBase"),
        c("solid.box", length="bulk_t", width="lb_bulk_w", height="bulk_top - fp_z + 1 mm",
          corner=[face, "-lb_bulk_w/2", "fp_z - 1 mm"], operation="join", targets=[name], name="Bulkhead"),
    ]
    for s, nm in ((1, "L"), (-1, "R")):
        cmds.append(c("solid.box", length=f"{face} + bulk_t - saddle_x0", width="plate_t / 2",
                      height="cradle_top - plate_above",
                      corner=["saddle_x0", f"{PLATE_YI}" if s > 0 else f"-{PLATE_YI} - plate_t/2",
                              "plate_above"],
                      operation="join", targets=[name], name=f"MotorWall{nm}"))
    cmds += [
        c("solid.box", length="saddle_len", width=f"2 * {PLATE_YI} + 1 mm", height="plate_above - saddle_z0",
          corner=["saddle_x0", f"-{PLATE_YI} - 0.5 mm", "saddle_z0"], operation="join",
          targets=[name], name="MotorSaddle"),
        c("solid.cylinder", diameter="motor_d + 0.3 mm", height=f"{face} - saddle_x0 + 1 mm",
          base=["saddle_x0 - 1 mm", "0 mm", "motor_z"], axis="X", operation="cut",
          targets=[name], name="MotorPocket"),
        c("solid.cylinder", diameter="motor_boss_d + 0.4 mm", height="bulk_t + 2 mm",
          base=[f"{face} - 1 mm", "0 mm", "motor_z"], axis="X", operation="cut",
          targets=[name], name="MotorBossHole"),
    ]
    for s, nm in ((1, "L"), (-1, "R")):
        cmds.append(c("solid.cylinder", diameter="m25_clear", height="bulk_t + 2 mm",
                      base=[f"{face} - 1 mm", f"{s} * motor_hole_s/2", "motor_z"], axis="X",
                      operation="cut", targets=[name], name=f"MotorScrew{nm}"))
    cmds += bogie_pivot_mount(name)
    for sign, sn in ((1, "L"), (-1, "R")):
        y = f"{sign} * ({PLATE_YO} - plate_t/2)"
        cmds.append(box("lb_cross_x - 6 mm", "lb_cross_x + 6 mm", f"{y} - plate_t/2", f"{y} + plate_t/2",
                        "plate_above - 0.5 mm", "lb_arm_z", "join", name, f"CarrierPad{sn}"))
        for off, on in ((-3.2, "A"), (3.2, "B")):
            cmds.append(vcyl("m3_tap", f"lb_cross_x + {off} mm", y, "plate_above", "lb_arm_z + 1 mm", "cut",
                             name, f"CarrierTap{sn}{on}"))
    return cmds


def motor_dummy(name="Motor"):
    """370 motor yer tutucu (yalnız montaj kontrolü): eksen X, ön yüz motor_face_x."""
    return [
        c("solid.cylinder", diameter="motor_d", height="motor_len",
          base=["motor_face_x - motor_len", "0 mm", "motor_z"], axis="X", operation="new",
          body_name=name, name="MotorCan"),
        c("solid.cylinder", diameter="motor_boss_d", height="bulk_t",
          base=["motor_face_x", "0 mm", "motor_z"], axis="X", operation="join",
          targets=[name], name="MotorBoss"),
        c("solid.cylinder", diameter="motor_shaft_d", height="motor_shaft_l",
          base=["motor_face_x", "0 mm", "motor_z"], axis="X", operation="new",
          body_name="MotorShaft", name="MotorShaft"),
    ]


def drive_assembly():
    """Motorlu şasi montajı, yerel şasi koordinatında (aks ekseni z=0)."""
    cmds = motor_frame("Frame") + worm_wheel("WormWheel") + worm("Worm") + motor_dummy("Motor")
    # Karşı dişli: eksen Y, ön aksta, y=0 ortalı (dişli + göbek)
    cmds += [
        c("solid.move", bodies=["WormWheel"], translate=["0 mm", "0 mm", "-gear_w/2"]),
        c("solid.move", bodies=["WormWheel"], axis=[1, 0, 0], angle="-90 deg"),
        c("solid.move", bodies=["WormWheel"], translate=["loco_ax_p", "0 mm", "0 mm"]),
        # Sonsuz vida: eksen Z -> +X, göbek motora bakar, aksın üstünde ortalanır
        c("solid.move", bodies=["Worm", "WormThread"], axis=[0, 1, 0], angle="90 deg"),
        c("solid.move", bodies=["Worm", "WormThread"],
          translate=["loco_ax_p - worm_len/2 - worm_hub_len", "0 mm", "motor_z"]),
    ]
    return cmds


def drive_on_track(crank=False):
    """Motor bojisi tek başına, kendi aks ortası ray modülünün ortasında."""
    under, movers = motor_bogie_unit()
    return straight_track("Track") + under + [c("solid.move", bodies=movers,
            translate=["track_len/2", "0 mm", AXLE_Z])]


def motor_bogie_unit():
    """Motor, iki aks, silindir taşıyıcısı ve kollar: birlikte döndürülen tek alt takım."""
    cmds = drive_assembly()
    movers = ["Frame", "WormWheel", "Worm", "WormThread", "Motor", "MotorShaft"]
    names = []
    for an, ax in LOCO_AXLES:
        proto = f"Wheel{an}"
        cmds += loco_wheel(proto)
        for sy in (1, -1):
            nm = proto if sy > 0 else f"{proto} (2)"
            if sy < 0:
                cmds.append(c("solid.move", bodies=[proto], copy=True))
            names.append((nm, ax, sy))
    for nm, ax, sy in names:
        cmds.append(c("solid.move", bodies=[nm], axis=[1, 0, 0],
                      angle="-90 deg" if sy > 0 else "90 deg"))
        phase = V["crank_phase"] + (0.0 if sy > 0 else -90.0)
        cmds.append(c("solid.move", bodies=[nm], axis=[0, 1, 0], angle=f"{-phase:.4f} deg"))
        cmds.append(c("solid.move", bodies=[nm],
                      translate=[ax, f"{sy} * back_to_back/2", "0 mm"]))
    for an, ax in LOCO_AXLES:
        nm = f"Axle{an}"
        cmds.append(c("solid.cylinder", diameter="axle_d", height="back_to_back + 2*wheel_w",
                      base=[ax, "-back_to_back/2 - wheel_w", "0 mm"],
                      axis="Y", operation="new", body_name=nm, name=nm))
        movers.append(nm)
    movers += [n for n, _, _ in names]
    colors = [("Frame", "#202020"), ("WormWheel", "#d8b000"), ("Worm", "#909090"), ("WormThread", "#909090"),
              ("Motor", "#b0b8c0")] + [(n, "#c0201a") for n, _, _ in names]
    for b, col in colors:
        cmds.append(c("appearance.assign", bodies=[b], color=col))
    cmds += cylinder_carrier("Cylinders")
    running, running_names = loco_running_gear()
    cmds += running
    cmds.append(c("appearance.assign", bodies=running_names, color=STEEL))
    cmds.append(c("appearance.assign", bodies=["Cylinders"], color=BLACK))
    return cmds, movers + ["Cylinders"] + running_names


# ---------------------------------------------------------------------------
# Faz 3: lokomotif gövdesi, tender, yolcu vagonu
# Tümü araç yerel çerçevesinde: x hat yönü (+x ön), y aks ekseni, z=0 aks merkezi.
# Lokomotifte bu çerçeve motorlu şasinin çerçevesiyle aynıdır.
# ---------------------------------------------------------------------------
FP_TOP = "(fp_z + fp_t)"
L2 = "(loco_len/2 - buf_len)"            # lokomotif tampon kirişi dış yüzü


def box(x0, x1, y0, y1, z0, z1, op, body, nm):
    kw = {"body_name": body} if op == "new" else {"targets": [body]}
    return c("solid.box", length=f"({x1}) - ({x0})", width=f"({y1}) - ({y0})",
             height=f"({z1}) - ({z0})", corner=[x0, y0, z0], operation=op, name=nm, **kw)


def vcyl(d, x, y, z0, z1, op, body, nm):
    kw = {"body_name": body} if op == "new" else {"targets": [body]}
    return c("solid.cylinder", diameter=d, height=f"({z1}) - ({z0})", base=[x, y, z0], axis="Z",
             operation=op, name=nm, **kw)


def xcyl(d, x0, x1, y, z, op, body, nm):
    kw = {"body_name": body} if op == "new" else {"targets": [body]}
    return c("solid.cylinder", diameter=d, height=f"({x1}) - ({x0})", base=[x0, y, z], axis="X",
             operation=op, name=nm, **kw)


def buffers(body, xface, sx, pre):
    """İki tampon: kiriş dış yüzü xface, sx: +1 öne, -1 arkaya bakar."""
    cmds = []
    for s, sn in ((1, "L"), (-1, "R")):
        y = f"{s} * buf_y"
        if sx > 0:
            a, b = f"{xface} - 1 mm", f"{xface} + buf_len - buf_head_t"
            h0, h1 = b, f"{xface} + buf_len"
        else:
            a, b = f"{xface} - buf_len + buf_head_t", f"{xface} + 1 mm"
            h0, h1 = f"{xface} - buf_len", a
        cmds.append(xcyl("buf_stock_d", a, b, y, "buf_z", "join", body, f"{pre}BufStock{sn}"))
        cmds.append(xcyl("buf_head_d", h0, h1, y, "buf_z", "join", body, f"{pre}BufHead{sn}"))
    return cmds


def fork(body, xface, sx, pre):
    """Çeki çatalı (kiriş dış yüzü xface, sx: dış yön). Pim: alttan M3 vida, alt çenede
    geçiş, üst çene + platformda kılavuz deliği."""
    xin = f"({xface} - {sx} * fork_len)"
    xpin = f"({xface} - {sx} * fork_pin_in)"
    xs0, xs1 = (f"{xface} - fork_len + 2 mm", f"{xface} + 1 mm") if sx > 0 else \
        (f"{xface} - 1 mm", f"{xface} + fork_len - 2 mm")
    x0, x1 = (xin, xface) if sx > 0 else (xface, xin)
    return [
        box(x0, x1, "-fork_w/2", "fork_w/2", "fork_zb", "fp_z + 0.5 mm", "join", body, f"{pre}Fork"),
        box(xs0, xs1, "-fork_slot_w/2", "fork_slot_w/2", "fork_z0", "fork_z1", "cut", body,
            f"{pre}ForkSlot"),
        vcyl("m3_clear", xpin, "0 mm", "fork_zb - 1 mm", "fork_z0 + 0.5 mm", "cut", body,
             f"{pre}PinLow"),
        vcyl("m3_tap", xpin, "0 mm", "fork_z1 - 0.5 mm", f"{FP_TOP} + 1 mm", "cut", body,
             f"{pre}PinTap"),
    ]


def deck(body, x0, x1, half_w, beam_bot, beams, pre):
    """Platform levhası + etekler + tampon kirişleri. beams: [(x_dış, sx)]."""
    cmds = [box(x0, x1, f"-{half_w}", half_w, "fp_z", FP_TOP, "new", body, f"{pre}Plate")]
    for xf, sx in beams:
        bx0, bx1 = (f"{xf} - beam_t", xf) if sx > 0 else (xf, f"{xf} + beam_t")
        cmds.append(box(bx0, bx1, f"-{half_w}", half_w, beam_bot, FP_TOP, "join", body,
                        f"{pre}Beam{'F' if sx > 0 else 'B'}"))
    for s, sn in ((1, "L"), (-1, "R")):
        y0, y1 = (f"{half_w} - valance_t", half_w) if s > 0 else (f"-{half_w}", f"-{half_w} + valance_t")
        cmds.append(box(x0, x1, y0, y1, "fp_z - valance_h", FP_TOP, "join", body, f"{pre}Valance{sn}"))
    return cmds


def clear_holes(body, pts, pre):
    return [vcyl("m3_clear", x, y, "fp_z - 1 mm", f"{FP_TOP} + 1 mm", "cut", body, f"{pre}Hole{i}")
            for i, (x, y) in enumerate(pts)]


def splice_flange(body, front, pre):
    x0, x1 = ("fp_split_x", "fp_split_x + jflange_t") if front else \
        ("fp_split_x - jflange_t", "fp_split_x")
    cmds = [box(x0, x1, "-jflange_w/2", "jflange_w/2", "jflange_bot", "fp_z + 0.5 mm", "join",
                body, f"{pre}Flange")]
    for s, sn in ((1, "L"), (-1, "R")):
        cmds.append(xcyl("m3_clear", f"{x0} - 1 mm", f"{x1} + 1 mm", f"{s} * jbolt_y", "jbolt_z",
                         "cut", body, f"{pre}FlangeBolt{sn}"))
    return cmds


def loco_footplate_front(name="FootplateF"):
    """Sabit gövde platformu: silindirler ve kızaklar artık motor bojisindedir.
    Motor ve ön araba için ayrı Z pimleri, motor açıklığı ve silindir süpürme kemerleri."""
    cmds = deck(name, "fp_split_x", L2, "loco_w/2", "beam_bot", [(L2, 1)], "FF")
    cmds += buffers(name, L2, 1, "FF")
    cmds.append(box(f"{L2} - 1 mm", f"{L2} + 4 mm", "-4 mm", "4 mm", "buf_z - 3 mm", "buf_z + 3 mm",
                    "join", name, "FFHook"))
    cmds += splice_flange(name, True, "FF")
    cmds.append(box("fp_open_x0", "fp_open_x1", "-fp_open_w/2", "fp_open_w/2", "fp_z - 1 mm",
                    f"{FP_TOP} + 1 mm", "cut", name, "FFOpening"))
    for x, radius, angle, pre in (("lb_pivot_world", "lb_stop_r", "lb_stop_deg", "Drive"),
                                  ("lt_pin_x", "10 mm", "lt_stop_deg", "Pilot")):
        cmds.append(vcyl("m3_clear", x, "0 mm", "fp_z - 1 mm", f"{FP_TOP} + 1 mm", "cut", name, f"FF{pre}Pivot"))
        cmds += yaw_slot(name, x, f"-({radius})" if pre == "Drive" else radius, angle, f"FF{pre}")
    # Silindir ve taşıyıcının iki yöne salınımı: eteği bu bölgede platform altına kadar kaldır.
    # Üst plaka ve gövde vida delikleri yerinde kalır; silindir üstü z=22, plaka altı z=26.
    for sign, sn in ((1, "L"), (-1, "R")):
        y0, y1 = ("loco_w/2 - valance_t - 1 mm", "loco_w/2 + 1 mm") if sign > 0 else (
            "-loco_w/2 - 1 mm", "-loco_w/2 + valance_t + 1 mm")
        cmds.append(box("lb_x + 20 mm", "lb_x + cyl_x0 + cyl_len + 12 mm", y0, y1,
                        "fp_z - valance_h - 1 mm", "fp_z", "cut", name, f"FFCylinderArch{sn}"))
    pts = [(x, f"{s} * {y}") for x, y in (("boil_hole_xf", "boil_hole_y"),
                                           ("boil_hole_xr", "boil_hole_y"),
                                           ("cab_hole_xf", "cab_hole_y")) for s in (1, -1)]
    cmds += clear_holes(name, pts, "FF")
    for x in ("tank_hole_x0", "tank_hole_x1"):
        for sign in (1, -1):
            cmds.append(vcyl("m3_clear", x, f"{sign} * tank_hole_y", "fp_z - 1 mm", f"{FP_TOP} + 1 mm",
                             "cut", name, f"TankMount{x}{sign}"))
    return cmds


def loco_footplate_rear(name="FootplateR"):
    """Arka platform modülü: kabin tabanı, arka tampon kirişi + tamponlar, çeki çatalı."""
    cmds = deck(name, "cab_x0", "fp_split_x", "loco_w/2", "beam_bot", [("cab_x0", -1)], "FR")
    cmds += buffers(name, "cab_x0", -1, "FR")
    cmds += splice_flange(name, False, "FR")
    cmds += fork(name, "cab_x0", -1, "FR")
    cmds += clear_holes(name, [("cab_hole_xr", f"{s} * cab_hole_y") for s in (1, -1)], "FR")
    return cmds


def boiler(name="Boiler"):
    """Kazan + duman kutusu + etek (altı ve arkası açık kabuk), kuşaklar, duman kutusu
    kapağı, ön fener (5 mm LED), iç vida kaburgaları, dom/baca yuvaları."""
    v = V
    fpt = v["fp_z"] + v["fp_t"]
    cmds = [
        xcyl("boil_d", "boil_x0", "sb_x0", "0 mm", "boil_z", "new", name, "Barrel"),
        xcyl("sb_d", "sb_x0", "sb_x1", "0 mm", "boil_z", "join", name, "Smokebox"),
        box("boil_x0", "sb_x0", "-skirt_w/2", "skirt_w/2", FP_TOP, "boil_z", "join", name, "Skirt"),
        box("sb_x0", "sb_x1", "-saddle_w/2", "saddle_w/2", FP_TOP, "boil_z", "join", name, "Saddle"),
        c("solid.shell", faces=[[0, 0, fpt], [(v["sb_x0"] + v["sb_x1"]) / 2, 0, fpt],
                                [v["boil_x0"], 0, v["boil_z"]], [v["boil_x0"], 0, fpt + 3]],
          thickness="wall_t", body=name),
    ]
    for k, bx in enumerate(("band_x1", "band_x2")):
        cmds += [
            c("sketch.create", plane="YZ", offset=f"{bx} - band_w/2", name=f"Band{k}Sk"),
            c("sketch.circle.center", center=["0 mm", "boil_z"], diameter="band_d"),
            c("sketch.circle.center", center=["0 mm", "boil_z"], diameter="boil_d - 1 mm"),
            c("sketch.finish"),
            c("solid.extrude", distance="band_w", operation="join", targets=[name], name=f"Band{k}"),
            box(f"{bx} - band_w", f"{bx} + band_w", "-(skirt_w/2 - wall_t)", "skirt_w/2 - wall_t",
                f"{FP_TOP} - 1 mm", "boil_z - 17 mm", "cut", name, f"Band{k}Trim"),
        ]
    # Duman kutusu ön bileziği + 45° konik kapak (XZ çizimi: y = -z)
    xr = "(sb_x1 + sb_ring_w)"
    xd = f"({xr} + door_t)"
    cmds += [
        c("sketch.create", plane="XZ", name="DoorSk"),
        poly([("sb_x1 - 1 mm", "-boil_z"), ("sb_x1 - 1 mm", "-(boil_z + sb_ring_d/2)"),
              (xr, "-(boil_z + sb_ring_d/2)"), (xr, "-(boil_z + sb_d/2 - 1 mm)"),
              (xd, "-(boil_z + door_d/2)"), (xd, "-boil_z")]),
        c("sketch.finish"),
        c("solid.revolve", axis={"origin": [0, 0, v["boil_z"]], "dir": [1, 0, 0]},
          operation="join", targets=[name], name="Door"),
        xcyl("lamp_d", f"{xd} - 1 mm", f"{xd} + lamp_len", "0 mm", "lamp_z", "join", name, "Lamp"),
        xcyl("led_d", "sb_x1 - wall_t - 1 mm", f"{xd} + lamp_len + 1 mm", "0 mm", "lamp_z", "cut",
             name, "LedBore"),
        xcyl("lens_d", f"{xd} + lamp_len - lens_depth", f"{xd} + lamp_len + 1 mm", "0 mm", "lamp_z",
             "cut", name, "LensSeat"),
    ]
    for hx in ("boil_hole_xf", "boil_hole_xr"):
        for s, sn in ((1, "L"), (-1, "R")):
            y0, y1 = (f"boil_hole_y - rib_w/2", "skirt_w/2 - wall_t + 0.5 mm")
            if s < 0:
                y0, y1 = f"-({y1})", f"-({y0})"
            # alt yüz kazanın alt yüzünden 0.02 mm yukarıda: SolidCraft 0.30'da çakışık yüzle birleştirme çöküyor
            cmds.append(box(f"{hx} - 3.5 mm", f"{hx} + 4 mm", y0, y1, f"{FP_TOP} + 0.02 mm", f"{FP_TOP} + rib_h",
                            "join", name, f"Rib{hx}{sn}"))
            cmds.append(vcyl("m3_tap", hx, f"{s} * boil_hole_y", FP_TOP, f"{FP_TOP} + rib_h", "cut",
                             name, f"RibTap{hx}{sn}"))
    seats = [("Dome", "dome_x", "boil_d"), ("Sand", "sand_x", "boil_d"),
             ("Valve", "valve_x", "boil_d"), ("Chim", "chim_x", "sb_d")]
    for k, (nm, x, top) in enumerate(seats):
        cmds.append(vcyl("spig_od + 2*fit_clear", x, "0 mm", f"boil_z + {top}/2 - 6 mm",
                         f"boil_z + {top}/2 + 1 mm", "new", f"Seat{nm}", f"{nm}Seat"))
    cmds.append(c("solid.combine", target=name, tools=[f"Seat{s[0]}" for s in seats],
                  operation="cut"))
    return cmds


def fitting(name, x, prof, surf_d):
    """Kazan/duman kutusu üstü döner parça (dom, baca, ventil): YZ'de (r, z) profili,
    Z etrafında döner; taban kazan silindiriyle kesilir (semer), altına yerleştirme pimi."""
    return [
        c("sketch.create", plane="YZ", name=f"{name}Sk"),
        poly(prof),
        c("sketch.finish"),
        c("solid.revolve", axis="Z", operation="new", body_name=name, name=f"{name}Rev"),
        c("solid.move", bodies=[name], translate=[x, "0 mm", "0 mm"]),
        xcyl(surf_d, f"{x} - 30 mm", f"{x} + 30 mm", "0 mm", "boil_z", "cut", name, f"{name}Saddle"),
        vcyl("spig_od", x, "0 mm", f"boil_z + {surf_d}/2 - spig_h - 1 mm",
             f"boil_z + {surf_d}/2", "join", name, f"{name}Spigot"),
    ]


def chimney(name="Chimney"):
    top = "(loco_h - axle_h - chimney_shortening)"
    prof = [("0 mm", "seat_base"), ("chim_seat_d/2", "seat_base"), ("chim_seat_d/2", "chim_seat_top"),
            ("8 mm", "chim_seat_top + chim_seat_d/2 - 8 mm"), ("8 mm", f"{top} - 9 mm"),
            ("10.5 mm", f"{top} - 3 mm"), ("10.5 mm", top), ("chim_bore/2", top),
            ("chim_bore/2", f"{top} - 15 mm"), ("0 mm", f"{top} - 15 mm")]
    return fitting(name, "chim_x", prof, "sb_d")


def steam_dome(name="SteamDome"):
    r, t = "dome_seat_d/2", "boil_z + boil_d/2"
    prof = [("0 mm", "seat_base"), (r, "seat_base"), (r, f"{t} + 8 mm"),
            (f"{r} - 5 mm", f"{t} + 13 mm"), ("0 mm", f"{t} + 13 mm")]
    return fitting(name, "dome_x", prof, "boil_d")


def sand_dome(name="SandDome"):
    r, t = "sand_seat_d/2", "boil_z + boil_d/2"
    prof = [("0 mm", "seat_base"), (r, "seat_base"), (r, f"{t} + 6 mm"),
            (f"{r} - 4 mm", f"{t} + 10 mm"), ("0 mm", f"{t} + 10 mm")]
    return fitting(name, "sand_x", prof, "boil_d")


def safety_valve(name="SafetyValve"):
    r, t = "valve_seat_d/2", "boil_z + boil_d/2"
    prof = [("0 mm", "seat_base"), (r, "seat_base"), (r, f"{t} + 4 mm"),
            ("4 mm", f"{t} + 4 mm + {r} - 4 mm"), ("4 mm", f"{t} + 16 mm"),
            ("5.5 mm", f"{t} + 17 mm"), ("5.5 mm", f"{t} + 19 mm"), ("0 mm", f"{t} + 19 mm")]
    return fitting(name, "valve_x", prof, "boil_d")


def arch_body(name, x0, x1, half_w, z0, z_side, z_crown, pre):
    """Düz yan duvarlı, üstü yay kesitli gövde (YZ'de çizilir, X boyunca uzatılır)."""
    return [
        c("sketch.create", plane="YZ", name=f"{pre}ProfileSk"),
        c("sketch.line", points=[[f"-{half_w}", z_side], [f"-{half_w}", z0], [half_w, z0],
                                 [half_w, z_side]]),
        c("sketch.arc.three_point", start=[half_w, z_side], end=[f"-{half_w}", z_side],
          through=["0 mm", z_crown]),
        c("sketch.finish"),
        c("solid.extrude", distance=f"({x1}) - ({x0})", start_offset=x0, operation="new",
          body_name=name, name=f"{pre}Extrude"),
    ]


def side_ribs(name, xs, y_expr, half_in, z0, h, pre):
    """Duvara yapışık vida kaburgaları + M3 kılavuz delikleri (alttan vidalanır)."""
    cmds = []
    for i, x in enumerate(xs):
        for s, sn in ((1, "L"), (-1, "R")):
            y0, y1 = f"{y_expr} - cab_rib_w/2", f"{half_in} + 0.5 mm"
            if s < 0:
                y0, y1 = f"-({y1})", f"-({y0})"
            cmds.append(box(f"{x} - 4 mm", f"{x} + 4 mm", y0, y1, z0, f"{z0} + {h}", "join", name,
                            f"{pre}Rib{i}{sn}"))
            cmds.append(vcyl("m3_tap", x, f"{s} * {y_expr}", z0, f"{z0} + {h}", "cut", name,
                             f"{pre}RibTap{i}{sn}"))
    return cmds


def cab(name="Cab"):
    v = V
    xm = (v["cab_x0"] + v["cab_x1"]) / 2
    cmds = arch_body(name, "cab_x0", "cab_x1", "cab_w/2", FP_TOP, "cab_side_top", "cab_crown", "Cab")
    cmds += [
        c("solid.shell", faces=[[xm, 0, v["fp_z"] + v["fp_t"]], [xm, 0, v["cab_crown"]]],
          thickness="wall_t", body=name),
        box("side_win_x0", "side_win_x1", "-(cab_w/2 + 1 mm)", "cab_w/2 + 1 mm", "side_win_z0",
            "side_win_z1", "cut", name, "CabSideWin"),
        box("cab_x0 - 1 mm", "cab_x0 + wall_t + 1 mm", "-cab_rear_w/2", "cab_rear_w/2",
            "cab_rear_z0", "cab_rear_z1", "cut", name, "CabRearOpen"),
        box("cab_x1 - wall_t - 1 mm", "cab_x1 + 1 mm", "-cable_w/2", "cable_w/2", f"{FP_TOP} - 1 mm",
            f"{FP_TOP} + cable_h", "cut", name, "CabCableOpen"),
    ]
    for s, sn in ((1, "L"), (-1, "R")):
        cmds.append(xcyl("cab_win_d", "cab_x1 - wall_t - 1 mm", "cab_x1 + 1 mm", f"{s} * cab_win_y",
                         "cab_win_z", "cut", name, f"CabFrontWin{sn}"))
    cmds += side_ribs(name, ["cab_hole_xf", "cab_hole_xr"], "cab_hole_y", "(cab_w/2 - wall_t)",
                      FP_TOP, "cab_rib_h", "Cab")
    # Çerçeveler pencereyi kapatmaz; dört ayrı çıta mevcut duvara 0.2 mm gömülür.
    for sign, sn in ((1, "L"), (-1, "R")):
        ya, yb = ("cab_w/2 - 0.2 mm", "cab_w/2 + cab_frame_t") if sign > 0 else (
            "-cab_w/2 - cab_frame_t", "-cab_w/2 + 0.2 mm")
        for x0, x1, z0, z1, tag in (
            ("side_win_x0 - cab_frame_w", "side_win_x0", "side_win_z0 - cab_frame_w", "side_win_z1 + cab_frame_w", "Rear"),
            ("side_win_x1", "side_win_x1 + cab_frame_w", "side_win_z0 - cab_frame_w", "side_win_z1 + cab_frame_w", "Front"),
            ("side_win_x0", "side_win_x1", "side_win_z0 - cab_frame_w", "side_win_z0", "Sill"),
            ("side_win_x0", "side_win_x1", "side_win_z1", "side_win_z1 + cab_frame_w", "Top"),
        ):
            cmds.append(box(x0, x1, ya, yb, z0, z1, "join", name, f"CabFrame{sn}{tag}"))
    return cmds


def side_tank(name="TankL", sign=1):
    """Referans tank lokomotifine benzer yan depo: içi boş, alttan açık dekoratif kabuk.
    Gövdeye iki M3 ile sökülerek bağlanır; döner alt takıma veya kazana sabitlenmez.
    """
    ya, yb = ("tank_y0", "tank_y1") if sign > 0 else ("-tank_y1", "-tank_y0")
    v = V
    cmds = [box("tank_x0", "tank_x1", ya, yb, FP_TOP, "tank_top", "new", name, f"{name}Blank")]
    corners = [[x, sign*y, (v['fp_z']+v['fp_t']+v['tank_top'])/2]
               for x in (v['tank_x0'], v['tank_x1']) for y in (v['tank_y0'], v['tank_y1'])]
    cmds += [c("solid.fillet", body=name, edges=corners, radius="2 mm", name=f"{name}Corners"),
             c("solid.shell", body=name, faces=[[(v['tank_x0']+v['tank_x1'])/2,
                    sign*(v['tank_y0']+v['tank_y1'])/2,v['fp_z']+v['fp_t']]], thickness="tank_wall")]
    for k,x in enumerate(("tank_hole_x0","tank_hole_x1")):
        y0,y1 = ("tank_hole_y - 4 mm", "tank_y1 - tank_wall + 0.5 mm") if sign>0 else (
            "-tank_y1 + tank_wall - 0.5 mm", "-tank_hole_y + 4 mm")
        cmds += [box(f"{x} - 4 mm", f"{x} + 4 mm", y0, y1, FP_TOP, f"{FP_TOP} + 8 mm", "join", name, f"{name}Mount{k}"),
                 vcyl("m3_tap", x, f"{sign} * tank_hole_y", f"{FP_TOP} - 1 mm", f"{FP_TOP} + 7 mm", "cut", name,
                      f"{name}MountTap{k}")]
    cmds += [vcyl("8 mm", "tank_cap_x", f"{sign} * (tank_y0 + tank_y1)/2", "tank_top - 0.5 mm", "tank_top + 1.5 mm",
                  "join", name, f"{name}Filler"),
             vcyl("6 mm", "tank_cap_x", f"{sign} * (tank_y0 + tank_y1)/2", "tank_top + 1 mm", "tank_top + 2 mm",
                  "join", name, f"{name}FillerLid")]
    # Alt süpürgelik ve üst bant, parçanın köşelerinde biten gerçek kabartmalar.
    yo0,yo1 = ("tank_y1 - 0.2 mm","tank_y1 + 0.6 mm") if sign>0 else (
        "-tank_y1 - 0.6 mm","-tank_y1 + 0.2 mm")
    for z,tag in ((f"{FP_TOP} + 3 mm","Lower"),("tank_top - 5 mm","Upper")):
        cmds.append(box("tank_x0 + 2 mm", "tank_x1 - 2 mm", yo0, yo1, z, f"({z}) + 1 mm", "join", name,
                        f"{name}{tag}Band"))
    # Gerçek tutamak: üç kısa ayak ve ekseni X olan tek çubuk, dış y=44.8.
    for k, x in enumerate(("tank_x0 + 10 mm", "(tank_x0 + tank_x1)/2", "tank_x1 - 10 mm")):
        ya,yb = ("tank_y1 - 0.5 mm","tank_y1 + 2.3 mm") if sign>0 else (
            "-tank_y1 - 2.3 mm","-tank_y1 + 0.5 mm")
        cmds.append(box(f"{x} - 1.2 mm", f"{x} + 1.2 mm", ya,yb, "tank_top - 15.2 mm", "tank_top - 12.8 mm",
                        "join",name,f"{name}RailFoot{k}"))
    ya,yb = ("tank_y1 + 1 mm","tank_y1 + 2.6 mm") if sign>0 else (
        "-tank_y1 - 2.6 mm","-tank_y1 - 1 mm")
    cmds.append(box("tank_x0 + 9 mm", "tank_x1 - 9 mm", ya,yb, "tank_top - 14.8 mm", "tank_top - 13.2 mm",
                    "join", name, f"{name}Handrail"))
    return cmds


def arch_roof(name, x0, x1, half_w, z_crown, R, tab_x0, tab_x1, wall_in, pre):
    """Yay çatı plakası (alt yüzü gövde yayına oturur) + iki yerleştirme dili."""
    zr = lambda r: f"({z_crown} - {R} + sqrt(({r})*({r}) - ({half_w})*({half_w})))"
    Ro = f"({R} + roof_t)"
    cmds = [
        c("sketch.create", plane="YZ", name=f"{pre}RoofSk"),
        c("sketch.line", points=[[f"-{half_w}", zr(R)], [f"-{half_w}", zr(Ro)]]),
        c("sketch.arc.three_point", start=[f"-{half_w}", zr(Ro)], end=[half_w, zr(Ro)],
          through=["0 mm", f"{z_crown} + roof_t"]),
        c("sketch.line", points=[[half_w, zr(Ro)], [half_w, zr(R)]]),
        c("sketch.arc.three_point", start=[half_w, zr(R)], end=[f"-{half_w}", zr(R)],
          through=["0 mm", z_crown]),
        c("sketch.finish"),
        c("solid.extrude", distance=f"({x1}) - ({x0})", start_offset=x0, operation="new",
          body_name=name, name=f"{pre}Roof"),
    ]
    for s, sn in ((1, "L"), (-1, "R")):
        y1 = f"{wall_in} - roof_clear"
        y0 = f"{y1} - roof_tab_t"
        if s < 0:
            y0, y1 = f"-({y1})", f"-({y0})"
        cmds.append(box(tab_x0, tab_x1, y0, y1, f"{z_crown} - {R} + sqrt({R}*{R} - {wall_in}*{wall_in}) - roof_tab_h",
                        f"{z_crown} - {R} + sqrt({R}*{R} - {wall_in}*{wall_in}) + 1 mm", "join", name,
                        f"{pre}RoofTab{sn}"))
    return cmds


def cab_roof(name="CabRoof"):
    return arch_roof(name, "cab_x0 - roof_over", "cab_x1 + roof_over", "(cab_w/2 + roof_over)",
                     "cab_crown", "cab_R", "cab_x0 + wall_t + roof_clear",
                     "cab_x1 - wall_t - roof_clear", "(cab_w/2 - wall_t)", "Cab")


def drawbar(name="Drawbar"):
    return [
        box("-(db_pitch + db_w)/2", "(db_pitch + db_w)/2", "-db_w/2", "db_w/2", "0 mm", "db_t",
            "new", name, "DrawbarBar"),
        vcyl("m3_clear + 0.2 mm", "-db_pitch/2", "0 mm", "-1 mm", "db_t + 1 mm", "cut", name, "DbHoleA"),
        vcyl("m3_clear + 0.2 mm", "db_pitch/2", "0 mm", "-1 mm", "db_t + 1 mm", "cut", name, "DbHoleB"),
    ]


# --- Araçlar arası aksesuar hattı: yalnız mekanik hazırlık -------------------------
def conn_holder(body, xf, sx, pre):
    """Uç duvara (dış yüzü xf, sx: dış yön) 2-pin kutuplu konnektör yuvası. Yuva dıştan
    conn_d derin; arkasında omuz ve tel çıkışı (konnektör içeri itilemez). Üst kenardaki
    kanal kutuplama içindir. Konnektör seçilmedi: ölçüler VARSAYIM (params → wiring)."""
    inner = f"({xf} - {sx} * (wall_t + hold_d))"
    over = f"({xf} - {sx} * (wall_t - 0.5 mm))"
    out_ = f"({xf} + {sx} * 1 mm)"
    deep = f"({xf} - {sx} * conn_d)"
    back = f"({xf} - {sx} * (wall_t + hold_d + 1 mm))"
    rng = lambda a, b: (a, b) if sx > 0 else (b, a)
    zc = "conn_z"
    return [
        box(*rng(inner, over), "conn_y - conn_w/2 - hold_wall", "conn_y + conn_w/2 + hold_wall",
            f"{zc} - conn_h/2 - hold_wall", f"{zc} + conn_h/2 + conn_key_h + hold_wall", "join", body,
            f"{pre}ConnHolder"),
        box(*rng(deep, out_), "conn_y - conn_w/2", "conn_y + conn_w/2", f"{zc} - conn_h/2",
            f"{zc} + conn_h/2", "cut", body, f"{pre}ConnPocket"),
        box(*rng(deep, out_), "conn_y - conn_key_w/2", "conn_y + conn_key_w/2", f"{zc} + conn_h/2 - 0.5 mm",
            f"{zc} + conn_h/2 + conn_key_h", "cut", body, f"{pre}ConnKey"),
        box(*rng(back, f"({deep} + {sx} * 0.5 mm)"), "conn_y - conn_wire_w/2", "conn_y + conn_wire_w/2",
            f"{zc} - conn_wire_h/2", f"{zc} + conn_wire_h/2", "cut", body, f"{pre}ConnWire"),
    ] + gusset_x(body, over, inner, f"{zc} - conn_h/2 - hold_wall", "conn_y",
                  "conn_w + 2*hold_wall", pre + "Conn")


def gusset_x(body, x_wall, x_tip, z_top, yc, width, pre):
    """Duvardan X yönünde çıkan çıkıntının altına 45° destek (desteksiz baskı için).
    XZ çizimi: sketch (x, y) → dünya (X, −Z)."""
    depth = f"abs(({x_tip}) - ({x_wall}))"
    return [
        c("sketch.create", plane="XZ", offset=yc, name=f"{pre}GussetSk"),
        poly([(x_wall, f"-({z_top} + 0.5 mm)"), (x_tip, f"-({z_top} + 0.5 mm)"),
              (x_wall, f"-({z_top} - {depth})")]),
        c("sketch.finish"),
        c("solid.extrude", distance=width, direction="symmetric", operation="join", targets=[body],
          name=f"{pre}Gusset"),
    ]


def gusset_y(body, y_wall, y_tip, z_top, xc, length, pre):
    """+y duvarından −y yönünde çıkan çıkıntının altına 45° destek. YZ çizimi: (Y, Z)."""
    depth = f"abs(({y_tip}) - ({y_wall}))"
    return [
        c("sketch.create", plane="YZ", name=f"{pre}GussetSk"),
        poly([(y_wall, f"{z_top} + 0.5 mm"), (y_tip, f"{z_top} + 0.5 mm"),
              (y_wall, f"{z_top} - {depth}")]),
        c("sketch.finish"),
        c("solid.extrude", distance=length, start_offset=f"{xc} - ({length})/2", operation="join",
          targets=[body], name=f"{pre}Gusset"),
    ]


def wall_clips(body, xs, y_in, pre):
    """+y yan duvarının iç yüzüne kablo kelepçeleri: duvarla birlikte kapalı tünel
    (clip_gap × clip_h). Kablo bağı veya tel buradan geçer; çekme yükünü konnektör
    yerine bu noktalar ve çeki kolu taşır."""
    cmds = []
    for i, x in enumerate(xs):
        cmds += [
            box(f"{x} - clip_len/2", f"{x} + clip_len/2", f"{y_in} - clip_gap - clip_bar", f"{y_in} + 0.5 mm",
                "clip_z - clip_h/2 - clip_bar", "clip_z + clip_h/2 + clip_bar", "join", body,
                f"{pre}Clip{i}"),
        ]
        cmds += gusset_y(body, f"{y_in} + 0.5 mm", f"{y_in} - clip_gap - clip_bar",
                         "clip_z - clip_h/2 - clip_bar", x, "clip_len", f"{pre}Clip{i}")
        cmds.append(box(f"{x} - clip_len/2 - 1 mm", f"{x} + clip_len/2 + 1 mm", f"{y_in} - clip_gap", y_in,
                        "clip_z - clip_h/2", "clip_z + clip_h/2", "cut", body, f"{pre}ClipTunnel{i}"))
    return cmds


# --- Tender ---------------------------------------------------------------
T2 = "(t_len/2)"


def tender_frame(name="TFrame"):
    return frame(name, plen="t_plate_len", wb="wheelbase",
                 xms=(("F", "1 * t_xm_x"), ("B", "-1 * t_xm_x")), hole="m3_clear")


def tender_deck(name="TDeck"):
    cmds = deck(name, f"-{T2}", T2, "t_w/2", "beam_bot", [(T2, 1), (f"-{T2}", -1)], "TD")
    cmds += buffers(name, T2, 1, "TDF") + buffers(name, f"-{T2}", -1, "TDB")
    # Önde lokomotif çeki kolu çatalı; arkada ilk 250 vagonun kancasına düşen halka (Faz 4d)
    cmds += fork(name, T2, 1, "TDF") + ring_mount(name, f"-{T2}", -1, "TDB")
    for s, sn in ((1, "F"), (-1, "B")):
        cmds.append(vcyl("mount_boss_d", f"{s} * t_xm_x", "0 mm", "plate_above", "fp_z + 0.5 mm",
                         "join", name, f"TDBoss{sn}"))
        cmds.append(vcyl("m3_tap", f"{s} * t_xm_x", "0 mm", "plate_above", "fp_z + fp_t - 1 mm",
                         "cut", name, f"TDBossTap{sn}"))
    cmds += clear_holes(name, [(f"{sx} * t_hole_x", f"{sy} * t_hole_y") for sx in (1, -1)
                               for sy in (1, -1)], "TD")
    return cmds


def tender_tank(name="TTank"):
    v = V
    cmds = [
        box("t_tank_x0", "t_tank_x1", "-t_tank_w/2", "t_tank_w/2", FP_TOP, "t_tank_top", "new", name,
            "TankBox"),
        c("solid.shell", faces=[[0, 0, v["fp_z"] + v["fp_t"]]], thickness="wall_t", body=name),
        box("coal_open_x0", "coal_open_x1", "-coal_open_w/2", "coal_open_w/2", "t_tank_top - wall_t - 1 mm",
            "t_tank_top + 1 mm", "cut", name, "CoalOpening"),
    ]
    cmds += side_ribs(name, ["t_hole_x", "-t_hole_x"], "t_hole_y", "(t_tank_w/2 - wall_t)", FP_TOP,
                      "t_tank_top - wall_t + 0.5 mm - fp_z - fp_t", "TT")
    # Ana güç (pil → lokomotif motoru) kablosu: Ø8 delik, TrenBus yuvasının yanında (y = cable_y).
    cmds.append(xcyl("cable_d", "t_tank_x1 - wall_t - 1 mm", "t_tank_x1 + 1 mm", "cable_y",
                     f"{FP_TOP} + 12 mm", "cut", name, "CableHole"))
    # Faz 4b: 2-pin aksesuar yuvaları yerine 250 vagonlarla aynı 4 pinli TrenBus yuvası
    cmds += bus_socket(name, "t_tank_x1", 1, "TTF") + bus_socket(name, "t_tank_x0", -1, "TTB")
    cmds += wall_clips(name, ["-clip_xs_tender", "0 mm", "clip_xs_tender"], "(t_tank_w/2 - wall_t)", "TT")
    return cmds


def tender_lid(name="TLid"):
    return [
        box("lid_x0", "lid_x1", "-lid_w/2", "lid_w/2", "t_tank_top", "t_tank_top + lid_t", "new", name,
            "LidPlate"),
        box("coal_open_x0 + lid_clear", "coal_open_x1 - lid_clear", "-(coal_open_w/2 - lid_clear)",
            "coal_open_w/2 - lid_clear", "t_tank_top - lid_plug_h", "t_tank_top + 0.5 mm", "join",
            name, "LidPlug"),
        c("sketch.create", plane="XY", offset="t_tank_top + lid_t", name="CoalSk"),
        poly([("lid_x0 + 3 mm", "-(lid_w/2 - 3 mm)"), ("lid_x1 - 3 mm", "-(lid_w/2 - 3 mm)"),
              ("lid_x1 - 3 mm", "lid_w/2 - 3 mm"), ("lid_x0 + 3 mm", "lid_w/2 - 3 mm")]),
        c("sketch.finish"),
        c("solid.extrude", distance="lid_board_h", taper="-40 deg", operation="join", targets=[name],
          name="CoalHeap"),
    ]


# --- Yolcu vagonu ------------------------------------------------------------
C2 = "(c_len/2 - buf_len)"          # vagon tampon kirişi dış yüzü


def bogie(name="Bogie"):
    return frame(name, plen="bogie_len", wb="bogie_wb", xms=(("C", "0 mm"),), hole="m3_clear")


def single_axle_truck(name="Bogie"):
    """Kısa iki akslı boji yerine tek akslı döner taşıyıcı. Aynı M3 platform pivotuna oturur.
    Her uçta iki tekerlek; tüm vagonda dört tekerlek, iki aks, dört rulman.
    Sınırlayıcı pim platformdaki kavisli yuva içinde ±10° yönlenir; süspansiyon değildir.
    """
    return frame(name, plen="car_axle_frame_l", xms=(("C", "0 mm"),), hole="m3_tap",
                 axles=[("C", "0 mm")]) + [
        box("xm_size/2 - 1 mm", "car_axle_stop_r + 2 mm", "-3 mm", "3 mm",
            "plate_above - 2 mm", "plate_above", "join", name, "AxleTruckStopArm"),
        vcyl("3 mm", "car_axle_stop_r", "0 mm", "plate_above - 0.5 mm", "plate_above + 6 mm",
             "join", name, "AxleTruckStopPin")]


def coach_deck(name="CDeck"):
    cmds = deck(name, f"-{C2}", C2, "c_w/2", "c_beam_bot", [(C2, 1), (f"-{C2}", -1)], "CD")
    cmds += buffers(name, C2, 1, "CDF") + buffers(name, f"-{C2}", -1, "CDB")
    cmds += fork(name, C2, 1, "CDF") + fork(name, f"-{C2}", -1, "CDB")
    for s, sn in ((1, "F"), (-1, "B")):
        cmds.append(vcyl("mount_boss_d", f"{s} * bogie_x", "0 mm", "plate_above", "fp_z + 0.5 mm",
                         "join", name, f"CDPivot{sn}"))
        cmds.append(vcyl("m3_tap", f"{s} * bogie_x", "0 mm", "plate_above", "fp_z + fp_t - 1 mm",
                         "cut", name, f"CDPivotTap{sn}"))
    cmds += clear_holes(name, [(f"{sx} * c_hole_x", f"{sy} * c_hole_y") for sx in (1, -1)
                               for sy in (1, -1)], "CD")
    return cmds


def coach_body(name="CBody"):
    v = V
    cmds = arch_body(name, "-c_body_l/2", "c_body_l/2", "c_w/2", FP_TOP, "c_wall_top", "c_crown", "CB")
    cmds.append(c("solid.shell", faces=[[0, 0, v["fp_z"] + v["fp_t"]], [0, 0, v["c_crown"]]],
                  thickness="wall_t", body=name))
    n = int(V["c_win_n"])
    for i in range(n):
        xc = f"({i} - ({n} - 1)/2) * c_win_pitch"
        cmds.append(box(f"{xc} - c_win_w/2", f"{xc} + c_win_w/2", "-(c_w/2 + 1 mm)", "c_w/2 + 1 mm",
                        "c_win_z0", "c_win_z1", "cut", name, f"CBWin{i}"))
    cmds.append(box("-(c_body_l/2 + 1 mm)", "c_body_l/2 + 1 mm", "-c_door_w/2", "c_door_w/2",
                    f"{FP_TOP} - 1 mm", "c_door_z1", "cut", name, "CBDoors"))
    cmds += side_ribs(name, ["c_hole_x", "-c_hole_x"], "c_hole_y", "(c_w/2 - wall_t)", FP_TOP,
                      "cab_rib_h", "CB")
    cmds += conn_holder(name, "c_body_l/2", 1, "CBF") + conn_holder(name, "-c_body_l/2", -1, "CBB")
    cmds += wall_clips(name, ["-clip_xs_coach", "0 mm", "clip_xs_coach"], "(c_w/2 - wall_t)", "CB")
    return cmds


def coach_roof(name="CRoof"):
    """Vagon çatısı + iç tepe boyunca LED şerit oturma yüzeyi (düz, led_pad_w) ve +y dilinde
    LED kablosunun duvar içine inmesi için çentik. Şerit/LED gerilimi seçilmedi."""
    return arch_roof(name, "-(c_body_l/2 + roof_over)", "c_body_l/2 + roof_over",
                     "(c_w/2 + roof_over)", "c_crown", "c_R", "-(c_body_l/2 - wall_t - roof_clear)",
                     "c_body_l/2 - wall_t - roof_clear", "(c_w/2 - wall_t)", "CR") + led_pad(
        name, "-(c_body_l/2 - wall_t - roof_clear)", "c_body_l/2 - wall_t - roof_clear", "c_crown",
        "(c_w/2 - wall_t)", "c_R", "CR")


def led_pad(body, x0, x1, z_crown, wall_in, R, pre):
    """Çatı iç yayının tepesine düz şerit yüzeyi (yay tepesinden led_pad_t aşağıda biter;
    şerit yapışkanı düz yüze yapışır) + +y çatı dilinde kablo çentiği (dil ortasında)."""
    hw = "led_pad_w/2"
    zb = f"({z_crown} - led_pad_t)"
    za = f"({z_crown} - {R} + sqrt({R}*{R} - ({hw})*({hw})) + 0.3 mm)"
    ytab = f"({wall_in} - roof_clear)"
    ztab = f"({z_crown} - {R} + sqrt({R}*{R} - {wall_in}*{wall_in}))"
    return [
        box(x0, x1, f"-{hw}", hw, zb, za, "join", body, f"{pre}LedPad"),
        box("-roof_notch_w/2", "roof_notch_w/2", f"{ytab} - roof_tab_t - 1 mm", f"{ytab} + 1 mm",
            f"{ztab} - roof_tab_h - 1 mm", f"{ztab} - 1 mm", "cut", body, f"{pre}LedNotch"),
    ]


# --- Montajlar -----------------------------------------------------------------
LOCO_BODY = [("FootplateF", loco_footplate_front), ("FootplateR", loco_footplate_rear),
             ("Boiler", boiler), ("Cab", cab), ("CabRoof", cab_roof), ("Chimney", chimney),
             ("SteamDome", steam_dome), ("SandDome", sand_dome), ("SafetyValve", safety_valve),
             ("TankL", lambda nm="TankL": side_tank(nm, 1)), ("TankR", lambda nm="TankR": side_tank(nm, -1))]
BLACK, RED, BRASS = "#1b1b1b", "#c0201a", "#b8892c"
STEEL = "#9aa3ab"


# --- Motor bojisi kol mekanizması: tekerlek dış yüzünde krank göbeği + M2 krank pimi,
# iki tekerleği bağlayan yan kol, ön krank piminden kroshede biyel ve piston kolu.
# Sonsuz vida ön aksı tahrik eder; yan kol arka aksa kuvvet taşır. Biyel dekoratif pistonu sürer.
# Yerel çerçeve: kol düzlemi XZ (+y dışa), x = 0 pim ekseni.
WHEEL_OUT = "(back_to_back/2 + wheel_w)"
SROD_Y0 = f"({WHEEL_OUT} + rod_gap)"
MROD_Y0 = f"({SROD_Y0} + srod_t + rod_gap)"


def loco_wheel(name="LocoWheel", flanged=True):
    """Lokomotif tahrik tekerleği: standart tekerlek + dış yüzde krank_r'de krank göbeği (jant ile
    göbek arasındaki çukuru doldurur) ve M2 krank pimi kılavuzu. flanged=False: orta aks için
    flanşsız (R750'de üç rijit aks sıkışmasın; yuvarlanma yüzeyi aynı). Arka yüz yatakta basılır."""
    return wheel(name, flanged) + [
        vcyl("crank_boss_d", "crank_r", "0 mm", "web_t - 0.2 mm", "wheel_w", "join", name, f"{name}CrankBoss"),
        vcyl("crank_tap", "crank_r", "0 mm", "wheel_w - crank_tap_depth", "wheel_w + 1 mm", "cut", name,
             f"{name}CrankTap"),
    ]


def yaw_slot(body, xp, radius, angle, pre):
    """Dönüş sınırlayıcı pimi için kavisli yuva; 0.2 mm pim/radyal montaj payı.
    Parametreli kesiciler ±angle boyunca üst plakayı keser, en uç kesici nominal sınırı belirler."""
    return [vcyl("3.4 mm", f"{xp} + {radius} * cos({angle} * {i}/8)",
                 f"{radius} * sin({angle} * {i}/8)", "fp_z - 1 mm", f"{FP_TOP} + 2 mm",
                 "cut", body, f"{pre}StopSlot{i + 8}") for i in range(-8, 9)]


def bogie_pivot_mount(name):
    """Motorun arkasında, bojinin kuyruğunda geniş baskı yatağı. Üstü platformdan 0.5 mm aşağıda;
    M3 cıvata + pul + kontra somun dönmeyi tutar, sıkılıp kilitlenmez."""
    return [
        box("lb_pin_x - 8 mm", "lb_pin_x + 8 mm", f"-{PLATE_YI} - 0.5 mm", f"{PLATE_YI} + 0.5 mm",
            "plate_above - 2 mm", "plate_above + 1 mm", "join", name, "BogiePivotBridge"),
        vcyl("14 mm", "lb_pin_x", "0 mm", "plate_above", "lb_bearing_z", "join", name, "BogiePivotTower"),
        box("lb_pin_x - lb_stop_r - 4 mm", "lb_pin_x + 8 mm", "-12 mm", "12 mm",
            "lb_bearing_z - 2.5 mm", "lb_bearing_z", "join", name, "BogieThrustPlate"),
        vcyl("m3_clear", "lb_pin_x", "0 mm", "plate_above - 3 mm", "lb_bearing_z + 1 mm", "cut", name,
             "BogiePivotHole"),
        vcyl("3 mm", "lb_pin_x - lb_stop_r", "0 mm", "lb_bearing_z - 0.5 mm", f"{FP_TOP} + 1 mm", "join", name,
             "BogieStopPin"),
    ]


def cylinder_carrier(name="Cylinders"):
    """İki silindir + kızaklar, motor bojisine dört M3 ile bağlanan tek parça taşıyıcı.
    Yerel x=0 iki tahrik aksının ortasıdır. Sabit platforma bağlantısı YOK."""
    cmds = [box("lb_cross_x - 6 mm", "lb_cross_x + 6 mm", "-lb_arm_y - lb_arm_w", "lb_arm_y + lb_arm_w",
                "lb_arm_z", "lb_arm_z + lb_arm_t", "new", name, "CylinderCrossbar")]
    for sign, sn in ((1, "L"), (-1, "R")):
        ya, yb = ("lb_arm_y", "lb_arm_y + lb_arm_w") if sign > 0 else (
            "-lb_arm_y - lb_arm_w", "-lb_arm_y")
        cmds.append(box("lb_cross_x - 5 mm", "cyl_x0 + cyl_len", ya, yb, "lb_arm_z", "lb_arm_z + lb_arm_t",
                        "join", name, f"CylinderArm{sn}"))
        cmds.append(box("cyl_x0", "cyl_x0 + cyl_len", f"{sign} * cyl_y - cyl_d/2 + 2 mm",
                        f"{sign} * cyl_y + cyl_d/2 - 2 mm", "cyl_z + cyl_d/2 - 2 mm", "lb_arm_z + 1 mm",
                        "join", name, f"CylinderSaddle{sn}"))
        cmds.append(xcyl("cyl_d", "cyl_x0", "cyl_x0 + cyl_len", f"{sign} * cyl_y", "cyl_z", "join", name,
                         f"Cylinder{sn}"))
        cmds.append(box("slide_x0", "cyl_x0 + 1 mm", f"{sign} * cyl_y - xh_w/2", f"{sign} * cyl_y + xh_w/2",
                        "cyl_z + xh_h/2 + 0.4 mm", "cyl_z + xh_h/2 + 0.4 mm + slide_t", "join", name,
                        f"CrossheadSlide{sn}"))
        cmds.append(box("slide_x0", "slide_x0 + 3 mm", f"{sign} * cyl_y - xh_w/2", f"{sign} * cyl_y + xh_w/2",
                        "cyl_z + xh_h/2 + 0.4 mm", "lb_arm_z + 0.5 mm", "join", name, f"SlideHanger{sn}"))
        cmds.append(xcyl("prod_bore", "cyl_x0 - 1 mm", "cyl_x0 + prod_bore_depth", f"{sign} * cyl_y", "cyl_z",
                         "cut", name, f"PistonGuide{sn}"))
        # İki pad / taraf: çapraz kirişin uçları şasinin yan levhalarına oturur.
        for off, on in ((-3.2, "A"), (3.2, "B")):
            cmds.append(vcyl("m3_clear", f"lb_cross_x + {off} mm", f"{sign} * ({PLATE_YO} - plate_t/2)",
                             "lb_arm_z - 1 mm", "lb_arm_z + lb_arm_t + 1 mm", "cut", name, f"CarrierHole{sn}{on}"))
    return cmds


def pilot_wheel(name="PilotWheel"):
    """Küçük ön tekerlek; standart ray/aks ölçüleri aynı, yalnız yuvarlanma çapı 28 mm."""
    cmds = wheel(name)
    def scale_expr(value):
        if isinstance(value, str):
            return value.replace("wheel_d", "lt_wheel_d")
        if isinstance(value, list):
            return [scale_expr(v) for v in value]
        if isinstance(value, dict):
            return {k: scale_expr(v) for k, v in value.items()}
        return value
    return scale_expr(cmds)


def pilot_frame(name="PilotFrame"):
    """Tek akslı ön döner araba; x=0 pim, x=12 aks, kendi aks merkezi z=0.
    Pim yatağı tekerleğin üstünde; iki yan levha ve dört rulman değil iki rulman."""
    cmds = frame(name, plen="lt_frame_l", xms=(("P", "0 mm"),),
                 axles=[("P", "0 mm")])
    cmds += [c("solid.move", bodies=[name], translate=["lt_axle_x - lt_pin_x", "0 mm", "0 mm"])]
    cmds += [box("-7 mm", "lt_axle_x - lt_pin_x + 6 mm", "-10 mm", "10 mm", "plate_above", "plate_above + 3 mm",
                 "join", name, "PilotPivotBridge"),
             vcyl("14 mm", "0 mm", "0 mm", "plate_above", "lb_bearing_z + (wheel_d - lt_wheel_d)/2",
                  "join", name, "PilotPivotTower"),
             box("-9 mm", "14 mm", "-10 mm", "10 mm", "lb_bearing_z + (wheel_d - lt_wheel_d)/2 - 2.5 mm",
                 "lb_bearing_z + (wheel_d - lt_wheel_d)/2", "join", name, "PilotThrustPlate"),
             vcyl("m3_clear", "0 mm", "0 mm", "plate_above - 1 mm", "lb_bearing_z + (wheel_d - lt_wheel_d)/2 + 1 mm",
                  "cut", name, "PilotPivotHole"),
             vcyl("3 mm", "10 mm", "0 mm", "lb_bearing_z + (wheel_d - lt_wheel_d)/2 - 0.5 mm",
                  f"{FP_TOP} + (wheel_d - lt_wheel_d)/2 + 1 mm", "join", name, "PilotStopPin")]
    return cmds


def side_rod(name="SideRod"):
    """Yan kol: motor bojisinin arka ve ön krank pimini bağlar; gözler x = 0, 2p. M2 geçiş
    delikleri. Düz basılır (kalınlık z)."""
    cmds = [box("0 mm", "2 * loco_ax_p", "-srod_w/2", "srod_w/2", "0 mm", "srod_t", "new", name, f"{name}Bar")]
    for k, x in enumerate(("0 mm", "2 * loco_ax_p")):
        cmds.append(vcyl("rod_eye_d", x, "0 mm", "0 mm", "srod_t", "join", name, f"{name}Eye{k}"))
        cmds.append(vcyl("rod_hole", x, "0 mm", "-1 mm", "srod_t + 1 mm", "cut", name, f"{name}Hole{k}"))
    return cmds


def main_rod(name="MainRod"):
    """Biyel: ön krank pimi (x = 0) → kroshed pimi (x = mrod_len). Ön krank piminde yan kolun
    dışında durur. Düz basılır."""
    return [
        box("0 mm", "mrod_len", "-mrod_w/2", "mrod_w/2", "0 mm", "mrod_t", "new", name, f"{name}Bar"),
        vcyl("rod_eye_d", "0 mm", "0 mm", "0 mm", "mrod_t", "join", name, f"{name}EyeA"),
        vcyl("rod_eye_d - 1.5 mm", "mrod_len", "0 mm", "0 mm", "mrod_t", "join", name, f"{name}EyeB"),
        vcyl("rod_hole", "0 mm", "0 mm", "-1 mm", "mrod_t + 1 mm", "cut", name, f"{name}HoleA"),
        vcyl("rod_hole - 0.3 mm", "mrod_len", "0 mm", "-1 mm", "mrod_t + 1 mm", "cut", name, f"{name}HoleB"),
    ]


def crosshead(name="Crosshead"):
    """Kroshed + piston kolu (tek parça). Kroshed merkezi orijinde, piston kolu +x'e uzanır,
    arka yarıda biyel için yarık, Y ekseninde pim deliği. Yan yatırılıp basılır."""
    return [
        box("-xh_len/2", "xh_len/2", "-xh_w/2", "xh_w/2", "-xh_h/2", "xh_h/2", "new", name, f"{name}Block"),
        xcyl("prod_d", "xh_len/2 - 0.5 mm", "xh_len/2 + prod_len", "0 mm", "0 mm", "join", name, f"{name}Rod"),
        box("-xh_len/2 - 1 mm", "-xh_len/4 + rod_eye_d/2", "-xh_slot/2", "xh_slot/2", "-xh_h/2 - 1 mm", "xh_h/2 + 1 mm", "cut",
            name, f"{name}Slot"),
        c("solid.cylinder", diameter="xh_pin", height="xh_w + 2 mm", base=["-xh_len/4", "-xh_w/2 - 1 mm", "0 mm"],
          axis="Y", operation="cut", targets=[name], name=f"{name}Pin"),
    ]


def rod_kinematics(phase_deg):
    """Krank açısından (0 = pim önde, + yukarı, yandan +y'den bakınca) arka ve ön krank
    pimleri, kroshed pimi X'i ve biyel açısı; değerler aks ekseninden mm."""
    v = V
    t = math.radians(phase_deg)
    r, p = v["crank_r"], v["loco_ax_p"]
    pins = [(ax + r * math.cos(t), r * math.sin(t)) for ax in (-p, p)]
    mid = pins[1]
    L, zc = v["mrod_len"], v["cyl_z"]
    xh = mid[0] + math.sqrt(L * L - (zc - mid[1]) ** 2)
    ang = math.degrees(math.atan2(zc - mid[1], xh - mid[0]))
    return pins, xh, ang


def loco_running_gear():
    """Lokomotif yan kol takımı (iki taraf), araç yerel çerçevesinde. Sağ taraf 90° geride."""
    v = V
    cmds, names = [], []
    for side, sn, dphase in ((1, "L", 0.0), (-1, "R", -90.0)):
        pins, xh, ang = rod_kinematics(v["crank_phase"] + dphase)
        rear, mid = pins[0], pins[1]
        y_sr = v["back_to_back"] / 2 + v["wheel_w"] + v["rod_gap"]
        y_mr = y_sr + v["srod_t"] + v["rod_gap"]
        sr, mr, ch = f"SideRod{sn}", f"MainRod{sn}", f"Crosshead{sn}"
        # Yan kol: XY'de çizildi (kalınlık +z) -> X etrafında döndür: kalınlık ±y dışa
        cmds += side_rod(sr) + [
            c("solid.move", bodies=[sr], axis=[1, 0, 0], angle="-90 deg" if side > 0 else "90 deg"),
            c("solid.move", bodies=[sr], translate=[f"{rear[0]:.4f} mm", f"{side * y_sr:.4f} mm",
                                                    f"{rear[1]:.4f} mm"])]
        # Biyel: ön krank piminden kroshede (başka bir krank pimini çapraz geçmez)
        cmds += main_rod(mr) + [
            c("solid.move", bodies=[mr], axis=[1, 0, 0], angle="-90 deg" if side > 0 else "90 deg"),
            c("solid.move", bodies=[mr], axis=[0, 1, 0], angle=f"{-ang:.4f} deg"),
            c("solid.move", bodies=[mr], translate=[f"{mid[0]:.4f} mm", f"{side * y_mr:.4f} mm",
                                                    f"{mid[1]:.4f} mm"])]
        # Kroshed + piston kolu: pim biyel ucunda
        cmds += crosshead(ch) + [
            c("solid.move", bodies=[ch], translate=[f"{xh:.4f} mm + xh_len/4", f"{side} * cyl_y", "cyl_z"])]
        # Krank pimleri (M2 vida; önde yan kol + biyel, arkada yalnız yan kol) ve başları
        for k, (px, pz) in enumerate(pins):
            pn = f"CrankPin{sn}{k}"
            head_y = f"({MROD_Y0} + mrod_t)" if k == 1 else f"({SROD_Y0} + srod_t)"
            h = f"({head_y} - {WHEEL_OUT})"
            y0 = WHEEL_OUT if side > 0 else f"-{head_y}"
            cmds.append(c("solid.cylinder", diameter="rod_hole - 0.3 mm", height=h,
                          base=[f"{px:.4f} mm", y0, f"{pz:.4f} mm"], axis="Y", operation="new",
                          body_name=pn, name=pn))
            hy0 = head_y if side > 0 else f"-({head_y} + 0.8 mm)"
            cmds.append(c("solid.cylinder", diameter="3.6 mm", height="0.8 mm",
                          base=[f"{px:.4f} mm", hy0, f"{pz:.4f} mm"], axis="Y", operation="join",
                          targets=[pn], name=f"{pn}Head"))
            names.append(pn)
        names += [sr, mr, ch]
    return cmds, names


def wheels_on(xc, axle_xs, start=0, first=True):
    """4·n tekerlek + aks, araç merkezi xc (dünya X ifadesi), aks konumları axle_xs (yerel)."""
    cmds = wheel("Wheel") if first else []
    names = []
    k = start
    for ax in axle_xs:
        for sy in (1, -1):
            nm = "Wheel" if k == 0 else f"Wheel ({k + 1})"
            if k > 0:
                cmds.append(c("solid.move", bodies=["Wheel"], copy=True))
            names.append((nm, ax, sy))
            k += 1
    for nm, ax, sy in names:
        cmds.append(c("solid.move", bodies=[nm], axis=[1, 0, 0],
                      angle="-90 deg" if sy > 0 else "90 deg"))
        cmds.append(c("solid.move", bodies=[nm],
                      translate=[f"{xc} + {ax}", f"{sy} * back_to_back/2", AXLE_Z]))
    for i, ax in enumerate(axle_xs):
        nm = f"Axle{start // 2 + i}"
        cmds.append(c("solid.cylinder", diameter="axle_d", height="back_to_back + 2*wheel_w",
                      base=[f"{xc} + {ax}", "-back_to_back/2 - wheel_w", AXLE_Z],
                      axis="Y", operation="new", body_name=nm, name=nm))
    cols = [c("appearance.assign", bodies=[n for n, _, _ in names], color=RED)]
    return cmds + cols, [n for n, _, _ in names]


def tracks(copies):
    cmds = straight_track("Track")
    for k, dx in enumerate(copies):
        cmds.append(c("solid.move", bodies=["Track"], copy=True))
        cmds.append(c("solid.move", bodies=[f"Track ({k + 2})"], translate=[f"{dx} * track_len", "0 mm", "0 mm"]))
    return cmds


def loco_assembly():
    cmds = tracks([1, -1])
    xc = "track_len/2"
    drive, drive_names = motor_bogie_unit()
    cmds += drive
    # Motor/silindir/kolların hepsi aynı Z pimi etrafında döner. Gövde bu grupta yok.
    cmds += [c("solid.move", bodies=drive_names, translate=["-lb_pin_x", "0 mm", "0 mm"]),
             c("solid.move", bodies=drive_names, axis=[0, 0, 1], angle="lb_yaw"),
             c("solid.move", bodies=drive_names, translate=[f"{xc} + lb_pivot_world", "0 mm", AXLE_Z])]
    pilot, pilot_names = pilot_unit()
    cmds += pilot
    cmds += [c("solid.move", bodies=pilot_names, axis=[0, 0, 1], angle="lt_yaw"),
             c("solid.move", bodies=pilot_names, translate=[f"{xc} + lt_pin_x", "0 mm",
                          f"{AXLE_Z} - (wheel_d - lt_wheel_d)/2"])]
    names = []
    for nm, fn in LOCO_BODY:
        cmds += fn(nm)
        names.append(nm)
    cmds.append(c("solid.move", bodies=names, translate=[xc, "0 mm", AXLE_Z]))
    for nm in names:
        col = BRASS if nm == "SafetyValve" else RED if nm in ("FootplateF", "FootplateR") else "#292d30" if nm == "CabRoof" else BLACK
        cmds.append(c("appearance.assign", bodies=[nm], color=col))
    cmds.append(c("appearance.assign", bodies=["Frame"], color=RED))
    return cmds + beam_colours(V["track_len"] / 2, [("FootplateF", V["loco_len"] / 2 - V["buf_len"]),
                                                     ("FootplateR", V["cab_x0"])])


def pilot_unit():
    cmds = pilot_frame("PilotFrame") + pilot_wheel("PilotWheelL") + pilot_wheel("PilotWheelR")
    names = ["PilotFrame", "PilotWheelL", "PilotWheelR", "PilotAxle"]
    for nm, sign in (("PilotWheelL", 1), ("PilotWheelR", -1)):
        cmds += [c("solid.move", bodies=[nm], axis=[1, 0, 0], angle="-90 deg" if sign > 0 else "90 deg"),
                 c("solid.move", bodies=[nm], translate=["lt_axle_x - lt_pin_x", f"{sign} * back_to_back/2", "0 mm"])]
    cmds.append(c("solid.cylinder", diameter="axle_d", height="back_to_back + 2*wheel_w",
                  base=["lt_axle_x - lt_pin_x", "-back_to_back/2 - wheel_w", "0 mm"], axis="Y",
                  operation="new", body_name="PilotAxle", name="PilotAxle"))
    cmds += [c("appearance.assign", bodies=["PilotWheelL", "PilotWheelR"], color=RED),
             c("appearance.assign", bodies=["PilotFrame"], color=BLACK),
             c("appearance.assign", bodies=["PilotAxle"], color=STEEL)]
    return cmds, names


def beam_colours(xc, beams):
    az = V["tie_t"] + V["rail_h"] + V["axle_h"]
    zb = V["beam_bot"] + 2 + az
    cmds = []
    for body, xf in beams:
        cmds.append(c("appearance.assign", faces=[[xc + xf, 20, zb]], body=body, color=RED))
    return cmds


def tender_assembly():
    xc = "track_len/2"
    cmds = straight_track("Track") + tender_frame("TFrame")
    w, _ = wheels_on(xc, ["wheelbase/2", "-wheelbase/2"])
    cmds += w
    parts = [("TDeck", tender_deck), ("TTank", tender_tank), ("TLid", tender_lid)]
    for nm, fn in parts:
        cmds += fn(nm)
    movers = ["TFrame"] + [p for p, _ in parts]
    cmds.append(c("solid.move", bodies=movers, translate=[xc, "0 mm", AXLE_Z]))
    # Arkada ilk 250 vagonun kancasına düşen halka
    cmds += coupler_ring("KRingT") + place_rear_ring("KRingT", f"{xc} - {T2}")
    cmds.append(c("solid.move", bodies=["KRingT"], translate=["0 mm", "0 mm", AXLE_Z]))
    cmds += [c("appearance.assign", bodies=["TFrame"], color="#202020"),
             c("appearance.assign", bodies=["TDeck", "TTank", "TLid"], color=BLACK),
             c("appearance.assign", bodies=["KRingT"], color="#d8b000")]
    cmds += beam_colours(V["track_len"] / 2, [("TDeck", V["t_len"] / 2), ("TDeck", -V["t_len"] / 2)])
    return cmds


def coach_assembly():
    xc = "track_len"
    cmds = tracks([1])
    cmds += bogie("Bogie")
    cmds.append(c("solid.move", bodies=["Bogie"], copy=True))
    w, _ = wheels_on(xc, ["bogie_x + bogie_wb/2", "bogie_x - bogie_wb/2",
                          "-bogie_x + bogie_wb/2", "-bogie_x - bogie_wb/2"])
    cmds += w
    cmds += [c("solid.move", bodies=["Bogie"], translate=["bogie_x", "0 mm", "0 mm"]),
             c("solid.move", bodies=["Bogie (2)"], translate=["-bogie_x", "0 mm", "0 mm"])]
    parts = [("CDeck", coach_deck), ("CBody", coach_body), ("CRoof", coach_roof)]
    for nm, fn in parts:
        cmds += fn(nm)
    movers = ["Bogie", "Bogie (2)"] + [p for p, _ in parts]
    cmds.append(c("solid.move", bodies=movers, translate=[xc, "0 mm", AXLE_Z]))
    cmds += [c("appearance.assign", bodies=["Bogie", "Bogie (2)"], color="#202020"),
             c("appearance.assign", bodies=["CDeck"], color=BLACK),
             c("appearance.assign", bodies=["CBody"], color="#2f5a2a"),
             c("appearance.assign", bodies=["CRoof"], color="#8a8a8a")]
    return cmds


UPSIDE_DOWN = lambda b: [c("solid.move", bodies=[b], axis=[1, 0, 0], angle="180 deg")]
ON_END = lambda b: [c("solid.move", bodies=[b], axis=[0, 1, 0], angle="90 deg")]
REAR_DOWN = lambda b: [c("solid.move", bodies=[b], axis=[0, 1, 0], angle="-90 deg")]
ON_SIDE = lambda b: [c("solid.move", bodies=[b], axis=[1, 0, 0], angle="-90 deg")]


# --- 250 vagon ailesi: ortak şasi + kanca/halka ---------------------------------------
# Yerel eksen: x araç boyu, y yan (+y sol, istasyon tarafı), z = 0 aks ekseni (diğer
# araçlar gibi). docs/standart.md §1-2, params → car, coupler, car_family.
# Bağlantı (Faz 4d): her 250 vagonun önünde sabit kanca, arkasında menteşeli düşen halka
# (tender arkasında da halka). Arkadaki araç itilince öndekinin halkası kancanın rampasından
# kayıp dişin arkasına düşer; ayırmak için halka elle kaldırılır. Güç + veri (TrenBus) gövde
# alın duvarındaki 4 pinli yuvadan ara kabloyla geçer.
K2 = "(car_len/2)"                   # 250 vagon kiriş dış yüzü
CPL_ZT = "(car_beam_bot - cpl_fit)"  # kanca üstü, kiriş altında
RING_PIN_Z = "(cpl_z + cpl_block_h/2)"
EAR_YI = "(cpl_tongue_w/2 + 0.5 mm)"
EAR_YO = f"({EAR_YI} + cpl_ear_t)"


def _ux(xf, sx, u):
    """Kirişten dışarı u mesafesindeki X (xf: kiriş dış yüzü, sx: dış yön)."""
    return f"({xf} + {sx} * ({u}))"


def _xs(xf, sx, u0, u1):
    a, b = _ux(xf, sx, u0), _ux(xf, sx, u1)
    return (a, b) if sx > 0 else (b, a)


def hook_mount(body, xf, sx, pre, beam_bot="car_beam_bot"):
    """Kanca vida göbeği (platform altında, M3 kılavuz). Kanca kirişi önden yaka, arkadan dudakla kavrar."""
    x = _ux(xf, sx, "-cpl_screw_in")
    return [vcyl("cpl_boss_d", x, "0 mm", beam_bot, "fp_z + 0.5 mm", "join", body, f"{pre}HookBoss"),
            vcyl("m3_tap", x, "0 mm", f"{beam_bot} - 1 mm", f"{FP_TOP} - 1 mm", "cut", body, f"{pre}HookTap")]


def ring_mount(body, xf, sx, pre):
    """Halka mafsalı: platformdan inen iki kulak (pim deliği Y ekseninde), kuyruk tavanı (halka
    yatayın altına sarkmaz) ve kirişte dil çentiği (halka elle kaldırılabilir)."""
    cmds = []
    for t, tn in ((1, "L"), (-1, "R")):
        y0, y1 = (EAR_YI, EAR_YO) if t > 0 else (f"-{EAR_YO}", f"-{EAR_YI}")
        cmds.append(box(*_xs(xf, sx, "-cpl_ear_in", "-beam_t + 0.5 mm"), y0, y1, "cpl_ear_bot", "fp_z + 0.5 mm",
                        "join", body, f"{pre}RingEar{tn}"))
    cmds.append(box(*_xs(xf, sx, "-cpl_ear_in", "-(cpl_pivot_in + 1 mm)"), f"-{EAR_YI} - 0.5 mm",
                    f"{EAR_YI} + 0.5 mm", "cpl_slot_top", "fp_z + 0.5 mm", "join", body, f"{pre}RingStop"))
    cmds.append(c("solid.cylinder", diameter="cpl_pin_d", height=f"2 * {EAR_YO} + 2 mm",
                  base=[_ux(xf, sx, "-cpl_pivot_in"), f"-{EAR_YO} - 1 mm", RING_PIN_Z], axis="Y",
                  operation="cut", targets=[body], name=f"{pre}RingPin"))
    cmds.append(box(*_xs(xf, sx, "-beam_t - 1 mm", "1 mm"), "-(cpl_tongue_w/2 + 0.5 mm)",
                    "cpl_tongue_w/2 + 0.5 mm", "cpl_ear_bot - 1 mm", "cpl_notch_top", "cut", body,
                    f"{pre}RingNotch"))
    return cmds


def car_deck(name="KDeck"):
    """250 vagon platformu: levha, etekler, iki kiriş, boji pivot göbekleri, gövde delikleri,
    önde kanca vida göbeği, arkada halka mafsalı, tampon pim delikleri, TrenBus kablo geçişleri.
    Tamponlar (car_buffer), kanca (coupler_hook) ve halka (coupler_ring) ayrı basılır."""
    cmds = deck(name, f"-{K2}", K2, "car_w/2", "car_beam_bot", [(K2, 1), (f"-{K2}", -1)], "KD")
    cmds += hook_mount(name, K2, 1, "KDF") + ring_mount(name, f"-{K2}", -1, "KDB")
    for s, sn in ((1, "F"), (-1, "B")):
        cmds.append(vcyl("mount_boss_d", f"{s} * car_bogie_x", "0 mm", "plate_above", "fp_z + 0.5 mm",
                         "join", name, f"KDPivot{sn}"))
        # Tek akslı araba için yatay sınırlayıcı flanş. Merkez göbeğine bağlı; tekerlekler |y|>=20'de.
        xp = f"{s} * car_bogie_x"
        cmds.append(vcyl("28 mm", xp, "0 mm", "plate_above + 2 mm", "plate_above + 4 mm",
                         "join", name, f"KDAxleStopFlange{sn}"))
        cmds.append(vcyl("m3_clear", xp, "0 mm", "plate_above - 0.5 mm", f"{FP_TOP} + 1 mm",
                         "cut", name, f"KDAxlePivotReopen{sn}"))
        # Tek kapalı annüler profil: üst üste 17 silindir kesmek eş yüzeyli booleanda kırılgandı.
        # Uçta pimin yarıçapını karşılayan 12° pay var; nominal hareket yaklaşık ±10°.
        slot = []
        for radius, indices in (("car_axle_stop_r + 1.8 mm", range(-8,9)),
                                ("car_axle_stop_r - 1.8 mm", range(8,-9,-1))):
            for i in indices:
                a = f"(car_axle_swing + 12 deg) * {i}/8"
                slot.append((f"{xp} + ({radius}) * cos({a})", f"({radius}) * sin({a})"))
        cmds += [c("sketch.create", plane="XY", offset="plate_above + 1 mm", name=f"AxleSlot{sn}Sk"),
                 poly(slot), c("sketch.solve"), c("sketch.finish"),
                 c("solid.extrude", distance="6 mm", operation="cut", targets=[name], name=f"AxleStopSlot{sn}")]
        xf = f"{s} * {K2}"
        for t, tn in ((1, "L"), (-1, "R")):
            cmds.append(xcyl("cbuf_hole_d", f"{xf} - {s} * (beam_t + 1 mm)", f"{xf} + {s} * 1 mm",
                             f"{t} * car_buf_y", "car_buf_z", "cut", name, f"KDBufHole{sn}{tn}")
                        if s > 0 else
                        xcyl("cbuf_hole_d", f"{xf} - 1 mm", f"{xf} + beam_t + 1 mm", f"{t} * car_buf_y",
                             "car_buf_z", "cut", name, f"KDBufHole{sn}{tn}"))
        cmds.append(vcyl("car_bus_d", f"{s} * car_bus_x", "car_bus_y", "fp_z - 1 mm", f"{FP_TOP} + 1 mm",
                         "cut", name, f"KDBus{sn}"))
    cmds += clear_holes(name, [(f"{sx} * car_hole_x", f"{sy} * car_hole_y") for sx in (1, -1)
                               for sy in (1, -1)], "KD")
    return cmds


def car_buffer(name="KBuffer"):
    """Ayrı basılan tampon: pim kirişteki deliğe girer (yapıştırılır). Eksen X, kiriş yüzü x=0."""
    return [
        xcyl("cbuf_spig_d", "-beam_t", "0 mm", "0 mm", "0 mm", "new", name, "KBufSpigot"),
        xcyl("cbuf_stock_d", "0 mm", "cbuf_len - buf_head_t", "0 mm", "0 mm", "join", name, "KBufStock"),
        xcyl("cbuf_head_d", "cbuf_len - buf_head_t", "cbuf_len", "0 mm", "0 mm", "join", name, "KBufHead"),
    ]


def coupler_hook(name="KHook"):
    """Kanca (kiriş dış yüzü x = 0, dışarı +x): sap, rampalı diş, halka cebi, kirişi önden saran
    yaka ve arkadan dudak; platform altındaki göbeğe alttan M3×12. Yan profil XZ'de (çizim y = -z),
    cpl_hook_w genişlikte simetrik. Yan yatırılıp desteksiz basılır."""
    zb, zt = "(cpl_z - cpl_shank_t)", CPL_ZT
    lip0, lip1 = "-(beam_t + cpl_fit)", "-(beam_t + cpl_fit + cpl_lip_t)"
    pts = [("-cpl_hook_in", zb), ("cpl_hook_tip", zb), ("cpl_hook_tip", "cpl_z - cpl_tip_drop"),
           ("cpl_tooth_u + cpl_tooth_top", "cpl_z + cpl_tooth_h"), ("cpl_tooth_u", "cpl_z + cpl_tooth_h"),
           ("cpl_tooth_u", "cpl_z"), ("cpl_collar_u", "cpl_z"), ("cpl_collar_u", "cpl_collar_top"),
           ("cpl_fit", "cpl_collar_top"), ("cpl_fit", zt), (lip0, zt), (lip0, "cpl_collar_top"),
           (lip1, "cpl_collar_top"), (lip1, zt), ("-cpl_hook_in", zt)]
    return [
        c("sketch.create", plane="XZ", name=f"{name}Sk"),
        poly([(u, f"-({z})") for u, z in pts]),
        c("sketch.finish"),
        c("solid.extrude", distance="cpl_hook_w", direction="symmetric", operation="new", body_name=name,
          name=f"{name}Profile"),
        vcyl("m3_clear", "-cpl_screw_in", "0 mm", f"{zb} - 1 mm", f"{zt} + 1 mm", "cut", name, f"{name}Screw"),
    ]


def validate_adapter():
    """Reject impossible parameter sets before any CAD commands are emitted."""
    v = V
    if not v['ka_height_min'] <= v['ka_height'] <= v['ka_height_max']:
        raise ValueError('ka_height must lie inside ka_height_min..ka_height_max')
    if v['ka_height_min'] >= v['ka_height_max']:
        raise ValueError('Adapter needs a positive adjustment range')
    if v['ka_bolt_pitch']/2 - 3.5 < v['cpl_hook_w']/2 + .4:
        raise ValueError('M3 washer would strike the reference hook')
    if v['ka_bolt_pitch']/2 + 3.5 > v['ka_stand_w']/2 - 2:
        raise ValueError('Adapter needs 2 mm edge margin outside the M3 washers')
    if v['ka_stand_x'] - 3.5 < v['cpl_fit']:
        raise ValueError('M3 screw head would strike the vehicle beam')
    if v['ka_bolt_l'] < v['ka_stand_t'] + v['ka_plate_t'] + v['ka_face_gap'] + 1 + 2.4 + 1:
        raise ValueError('M3 screw is too short for the two plates, two washers and nut')
    if v['ka_slot_z1'] + v['m3_clear']/2 + 2 > v['ka_stand_h']:
        raise ValueError('Upper slot end needs 2 mm material above it')


def adapter_base(name="AdapterBase"):
    """Ön kancanın yerine takılan sökülebilir ayar ayağı; kiriş x=0, dışarı +x.

    Gövdeye yeni delik açmaz. Eski kancanın M3 göbeği, yaka ve iç dudak konumları aynıdır.
    Dikmede iki M3 uzun delik vardır; kartuş ray üstünden 26–38 mm ayarlanır.
    Bu *proje içi* bağlantıdır, bir üreticinin kuplör yuvası olarak sunulmaz.
    """
    validate_adapter()
    z0, zt = "cpl_z - cpl_shank_t", CPL_ZT
    lip0, lip1 = "-(beam_t + cpl_fit + cpl_lip_t)", "-(beam_t + cpl_fit)"
    cmds = [box("-cpl_hook_in", "ka_stand_x + ka_stand_t", "-cpl_hook_w/2", "cpl_hook_w/2",
                z0, zt, "new", name, f"{name}Foot"),
            box(lip0, lip1, "-cpl_hook_w/2", "cpl_hook_w/2", z0, "cpl_collar_top", "join", name,
                f"{name}InnerLip"),
            box("cpl_fit", "ka_stand_x + ka_stand_t", "-cpl_hook_w/2", "cpl_hook_w/2", z0,
                "cpl_collar_top", "join", name, f"{name}BeamJaw"),
            # En düşük ayarda M3 ekseni eski kanca tabanından aşağıdadır. Dikmeyi 2 mm kenar eti
            # kalacak kadar aşağı uzat; aksi hâlde 26 mm ayarı malzemenin dışında kalırdı.
            box("ka_stand_x", "ka_stand_x + ka_stand_t", "-ka_stand_w/2", "ka_stand_w/2",
                "ka_slot_z0 - m3_clear/2 - 2 mm", "ka_stand_h", "join", name, f"{name}Adjuster"),
            vcyl("m3_clear", "-cpl_screw_in", "0 mm", f"({z0}) - 1 mm", f"{zt} + 1 mm", "cut", name,
                 f"{name}MountHole")]
    for sign, sn in ((1, "L"), (-1, "R")):
        y = f"{sign} * ka_bolt_pitch/2"
        cmds += [box("ka_stand_x - 1 mm", "ka_stand_x + ka_stand_t + 1 mm", f"{y} - m3_clear/2",
                     f"{y} + m3_clear/2", "ka_slot_z0", "ka_slot_z1", "cut", name, f"{name}Slot{sn}"),
                 xcyl("m3_clear", "ka_stand_x - 1 mm", "ka_stand_x + ka_stand_t + 1 mm", y, "ka_slot_z0",
                      "cut", name, f"{name}SlotBottom{sn}"),
                 xcyl("m3_clear", "ka_stand_x - 1 mm", "ka_stand_x + ka_stand_t + 1 mm", y, "ka_slot_z1",
                      "cut", name, f"{name}SlotTop{sn}")]
    return cmds


def adapter_head(name="AdapterHead"):
    """Ayar ayağına iki yatay M3 ile takılan referans kartuş (OEM kuplörü değildir).
    Karşı vagondaki kanca/halka ölçülene kadar kendi 8 mm kanca profilimizi taşır.
    OEM kafaya özel bir yuva gerektiğinde yalnız bu kartuş değiştirilir.
    """
    validate_adapter()
    plate0 = "ka_stand_x + ka_stand_t + ka_face_gap"
    root = "ka_face_x - 0.5 mm"
    pts = [(root, "ka_z - cpl_shank_t"), ("ka_tip_x", "ka_z - cpl_shank_t"),
           ("ka_tip_x", "ka_z - cpl_tip_drop"), ("ka_tooth_x + cpl_tooth_top", "ka_z + cpl_tooth_h"),
           ("ka_tooth_x", "ka_z + cpl_tooth_h"), ("ka_tooth_x", "ka_z"),
           ("ka_stop_x", "ka_z"), ("ka_stop_x", "ka_z + cpl_tooth_h"), (root, "ka_z + cpl_tooth_h")]
    cmds = [box(plate0, "ka_face_x", "-ka_stand_w/2", "ka_stand_w/2",
                "ka_z - ka_plate_h/2", "ka_z + ka_plate_h/2", "new", name, f"{name}Backplate"),
            c("sketch.create", plane="XZ", name=f"{name}HookSk"),
            poly([(x, f"-({z})") for x, z in pts]), c("sketch.solve"), c("sketch.finish"),
            c("solid.extrude", distance="cpl_hook_w", direction="symmetric", operation="join", targets=[name],
              name=f"{name}ReferenceHook")]
    for sign, sn in ((1, "L"), (-1, "R")):
        cmds.append(xcyl("m3_clear", f"({plate0}) - 1 mm", "ka_face_x + 1 mm", f"{sign} * ka_bolt_pitch/2",
                         "ka_z", "cut", name, f"{name}Bolt{sn}"))
    return cmds


def coupler_height_gauge(name="CouplerGauge"):
    """Ray üstlerine oturan 24×68 taban, merkezi ölçüm direği ve ayarlanmış referans rafı.
    Alt yüz ray üstü datumudur; kg_reading rafın *üst* yüzüdür. Raf raydan beslenmez.
    Yüzde 24–42 mm arasındaki 1 mm aralıklı çizgiler ve her 5 mm'de büyük çentik bulunur.
    Sayı kazınmaz: basılı ölçek takılmaz; kg_reading değeri dosya/JSON'dan okunur.
    """
    if not V['kg_min'] <= V['kg_reading'] <= V['kg_max']:
        raise ValueError('kg_reading must lie inside the marked gauge range')
    cmds = [box("-kg_base_l/2", "kg_base_l/2", "-kg_base_w/2", "kg_base_w/2", "0 mm", "kg_base_t",
                "new", name, "GaugeBridge"),
            box("-3 mm", "1 mm", "-10 mm", "10 mm", "kg_base_t - 0.5 mm", "kg_mast_h", "join", name,
                "GaugeMast"),
            box("0 mm", "12 mm", "-7 mm", "7 mm", "kg_reading - 3 mm", "kg_reading", "join", name,
                "GaugeShelf")]
    # Çizgiler mastarın iki kenarında, rafla temas etmeyen bölgede.
    for h in range(int(V['kg_min']), int(V['kg_max']) + 1):
        length = 5 if h % 5 == 0 else 3
        for sign, sn in ((1, "L"), (-1, "R")):
            y0, y1 = (f"10 mm - {length} mm", "11 mm") if sign > 0 else ("-11 mm", f"-10 mm + {length} mm")
            cmds.append(box("0.5 mm", "2 mm", y0, y1, f"{h} mm - 0.2 mm", f"{h} mm + 0.2 mm", "cut", name,
                            f"GaugeTick{h}{sn}"))
    # İki uçtaki ray üzeri çentik sadece yerleştirme işareti: alt yüz düz kalır.
    for sign, sn in ((1, "L"), (-1, "R")):
        cmds.append(box("-kg_base_l/2 - 1 mm", "-kg_base_l/2 + 2 mm", f"{sign} * track_gauge/2 - 0.4 mm",
                        f"{sign} * track_gauge/2 + 0.4 mm", "kg_base_t - 0.5 mm", "kg_base_t + 1 mm",
                        "cut", name, f"GaugeRailMark{sn}"))
    return cmds


def adapter_review():
    """Kontrol montajı: 250 platform, tamponlar, ayar ayağı ve referans kartuş.
    Standart KHook yok: adaptör onun yerine geçer; karşı hazır kuplör geometrisi modellenmez.
    """
    cmds = car_deck("KDeck")
    for k, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        nm = f"KBuffer{k}"
        cmds += car_buffer(nm)
        if sx < 0:
            cmds.append(c("solid.move", bodies=[nm], axis=[0, 0, 1], angle="180 deg"))
        cmds.append(c("solid.move", bodies=[nm], translate=[f"{sx} * {K2}", f"{sy} * car_buf_y", "car_buf_z"]))
    cmds += adapter_base() + adapter_head()
    hardware, hardware_names = adapter_hardware()
    cmds += hardware
    cmds.append(c("solid.move", bodies=["AdapterBase", "AdapterHead"] + hardware_names,
                  translate=[K2, "0 mm", "0 mm"]))
    cmds += [c("appearance.assign", bodies=["KDeck"] + [f"KBuffer{k}" for k in range(4)], color=BLACK),
             c("appearance.assign", bodies=["AdapterBase"], color=STEEL),
             c("appearance.assign", bodies=["AdapterHead"], color=BRASS)]
    return cmds


def adapter_hardware():
    """İki M3×12 + 4 pul + 2 somun zarfı; dişler/somun altıgenleri modellenmez.
    Boşluk denetimi için gerçekçi dış zarflar, Ø3 sap / Ø3.4 geçiş delikleri kullanılır.
    Proje kancasından kalan alttaki M3×12 montaj vidası bu grupta değildir.
    """
    cmds, names = [], []
    for sign, sn in ((1, "L"), (-1, "R")):
        y = f"{sign} * ka_bolt_pitch/2"
        screw, wa, wb, nut = (f"Adapter{p}{sn}" for p in ("Screw", "WasherBack", "WasherFront", "Nut"))
        names += [screw, wa, wb, nut]
        cmds += [xcyl("3 mm", "ka_stand_x - 0.5 mm", "ka_stand_x - 0.5 mm + ka_bolt_l", y, "ka_z",
                       "new", screw, f"{screw}Shank"),
                 xcyl("5.5 mm", "ka_stand_x - 3.5 mm", "ka_stand_x - 0.5 mm", y, "ka_z", "join", screw,
                      f"{screw}Head")]
        for nm, x0, x1, od in ((wa, "ka_stand_x - 0.5 mm", "ka_stand_x", "7 mm"),
                                (wb, "ka_face_x", "ka_face_x + 0.5 mm", "7 mm"),
                                (nut, "ka_face_x + 0.5 mm", "ka_face_x + 2.9 mm", "6.4 mm")):
            cmds += [xcyl(od, x0, x1, y, "ka_z", "new", nm, f"{nm}Outer"),
                     xcyl("3.2 mm", f"({x0}) - 0.1 mm", f"({x1}) + 0.1 mm", y, "ka_z", "cut", nm,
                          f"{nm}Bore")]
        cmds.append(c("appearance.assign", bodies=[screw, wa, wb, nut], color=STEEL))
    return cmds, names


def coupler_ring(name="KRing"):
    """Düşen halka (kiriş dış yüzü x = 0, dışarı +x): kiriş altındaki çentikten geçen dil, içte
    pim deliği ve kuyruk dayanağı olan mafsal bloğu, dışta kancayı alan çerçeve. Düz basılır."""
    ro = "(cpl_ring_yi + cpl_ring_arm)"
    ci, co = "cpl_ring_inner", "(cpl_ring_inner + cpl_ring_bar)"
    n, tw, ch = "cpl_ring_neck", "(cpl_tongue_w/2)", "cpl_ring_ch"
    outer = [("-cpl_tail_in", f"-{tw}"), (n, f"-{tw}"), (n, f"-{ro}"), (f"{co} - {ch}", f"-{ro}"),
             (co, f"-({ro} - {ch})"), (co, f"{ro} - {ch}"), (f"{co} - {ch}", ro), (n, ro), (n, tw),
             ("-cpl_tail_in", tw)]
    inner = [(f"{n} + 3 mm", "cpl_ring_yi - 2 mm"), (f"{n} + 5 mm", "cpl_ring_yi"), (ci, "cpl_ring_yi"),
             (ci, "-cpl_ring_yi"), (f"{n} + 5 mm", "-cpl_ring_yi"), (f"{n} + 3 mm", "-(cpl_ring_yi - 2 mm)")]
    return [
        c("sketch.create", plane="XY", offset="cpl_z", name=f"{name}Sk"),
        poly(outer), poly(inner),
        c("sketch.finish"),
        c("solid.extrude", distance="cpl_ring_t", operation="new", body_name=name, name=f"{name}Frame"),
        box("-cpl_tail_in", "-beam_t - 0.5 mm", f"-{tw}", tw, "cpl_z", "cpl_z + cpl_block_h", "join", name,
            f"{name}Block"),
        c("solid.cylinder", diameter="cpl_ring_hole", height="cpl_tongue_w + 2 mm",
          base=["-cpl_pivot_in", f"-{tw} - 1 mm", RING_PIN_Z], axis="Y", operation="cut", targets=[name],
          name=f"{name}Hole"),
    ]


def place_rear_ring(name, xf):
    """Halkayı arka kirişe (dış yüzü xf, dış yön -x) yerleştir."""
    return [c("solid.move", bodies=[name], axis=[0, 0, 1], angle="180 deg"),
            c("solid.move", bodies=[name], translate=[xf, "0 mm", "0 mm"])]


def bus_socket(body, xf, sx, pre):
    """Gövde alın duvarında 4 pinli TrenBus yuvası (conn_holder gibi: dıştan yuva, arkada omuz
    ve tel çıkışı, üstte kutuplama kanalı; ölçüler bus_conn_*). Tutucu platformdan yükselir.
    Konnektör seçilmedi: JST-XH 4P sınıfı VARSAYIM."""
    inner = f"({xf} - {sx} * (wall_t + hold_d))"
    over = f"({xf} - {sx} * (wall_t - 0.5 mm))"
    out_ = f"({xf} + {sx} * 1 mm)"
    deep = f"({xf} - {sx} * bus_conn_d)"
    back = f"({xf} - {sx} * (wall_t + hold_d + 1 mm))"
    rng = lambda a, b: (a, b) if sx > 0 else (b, a)
    zc = "bus_conn_z"
    return [
        # tutucu blok platform üstünden yükselir (gövde baskıda tabanı yatakta: desteksiz)
        box(*rng(inner, over), "-bus_conn_w/2 - hold_wall", "bus_conn_w/2 + hold_wall",
            FP_TOP, f"{zc} + bus_conn_h/2 + conn_key_h + hold_wall", "join", body, f"{pre}BusHolder"),
        box(*rng(deep, out_), "-bus_conn_w/2", "bus_conn_w/2", f"{zc} - bus_conn_h/2", f"{zc} + bus_conn_h/2",
            "cut", body, f"{pre}BusPocket"),
        box(*rng(deep, out_), "-conn_key_w/2", "conn_key_w/2", f"{zc} + bus_conn_h/2 - 0.5 mm",
            f"{zc} + bus_conn_h/2 + conn_key_h", "cut", body, f"{pre}BusKey"),
        box(*rng(back, f"({deep} + {sx} * 0.5 mm)"), "-conn_wire_w/2", "conn_wire_w/2",
            f"{zc} - conn_wire_h/2", f"{zc} + conn_wire_h/2", "cut", body, f"{pre}BusWire"),
    ]


# --- 250 vagon gövdeleri (Faz 4c) --------------------------------------------------------
# Hepsi ortak 250 platformuna 4× M3 (car_hole_x/y) ile alttan vidalanır, iki alın duvarında 4 pinli
# TrenBus yuvası taşır, yay çatı ayrı basılır (car250_roof). Ölçüler params → car_family.
CW = "(car_body_w/2)"
CWI = "(car_body_w/2 - wall_t)"


def _shell(name, wall, crown, pre, x0, x1, xm):
    v = V
    cmds = arch_body(name, x0, x1, CW, FP_TOP, wall, crown, pre)
    cmds.append(c("solid.shell", faces=[[xm, 0, v["fp_z"] + v["fp_t"]], [xm, 0, v[crown]]],
                  thickness="wall_t", body=name))
    return cmds


def car250_roof(name, crown, R, pre, x0="-car_body_l/2", x1="car_body_l/2", led=False):
    cmds = arch_roof(name, f"({x0}) - roof_over", f"({x1}) + roof_over", f"({CW} + roof_over)", crown, R,
                     f"({x0}) + wall_t + roof_clear", f"({x1}) - wall_t - roof_clear", CWI, pre)
    if led:
        cmds += led_pad(name, f"({x0}) + wall_t + roof_clear", f"({x1}) - wall_t - roof_clear", crown, CWI, R, pre)
    return cmds


def window_band(name, z_groove, z_top, x_half, pre, xc="0 mm"):
    """Şeffaf pencere bandı oluğu: iki yan duvarın içinde, pencerelerin arkasında. Band (band_t
    şeffaf PETG) üstten oluğa indirilir, çatı dili üstünden tutar. Dış et band_ledge kalır."""
    cmds = []
    for s, sn in ((1, "L"), (-1, "R")):
        yo = f"{s} * ({CW} - band_ledge)"
        yi = f"{s} * ({CW} - band_ledge - band_t - 2*band_gap)"
        y0, y1 = (yi, yo) if s > 0 else (yo, yi)
        # oluk: dış et ile iç dudak arası, z_groove'tan yukarı
        cmds.append(box(f"{xc} - {x_half}", f"{xc} + {x_half}", y0, y1, z_groove, f"{z_top} + 1 mm", "cut", name,
                        f"{pre}Groove{sn}"))
        # iç dudak: oluğun altında band oturur, iç yüzde band_lip yüksek
        ylip0 = f"{s} * ({CW} - band_ledge - band_t - 2*band_gap - 1.2 mm)"
        ya, yb = (ylip0, yi) if s > 0 else (yi, ylip0)
        cmds.append(box(f"{xc} - {x_half}", f"{xc} + {x_half}", ya, yb, z_groove, f"{z_groove} + band_lip", "join",
                        name, f"{pre}Lip{sn}"))
    return cmds


def side_cut(name, x0, x1, z0, z1, pre, both=True, r=None):
    """Yan duvar(lar)da dikdörtgen açıklık (pencere, kapı camı, hoparlör)."""
    ys = (f"-({CW} + 1 mm)", f"{CW} + 1 mm") if both else (f"{CWI} - 1 mm", f"{CW} + 1 mm")
    return [box(x0, x1, ys[0], ys[1], z0, z1, "cut", name, pre)]


def yolcu_body(name="Y5Body"):
    """Yolcu 250: 8 pencere (y5_win_*), iki uçta yan kapı (y5_door_*), şeffaf pencere bandı oluğu,
    iç kablo kelepçeleri, alın kapıları."""
    cmds = _shell(name, "y5_wall_top", "y5_crown", "Y5", "-car_body_l/2", "car_body_l/2", 0)
    cmds += side_ribs(name, ["car_hole_x", "-car_hole_x"], "car_hole_y", CWI, FP_TOP, "cab_rib_h", "Y5")
    for i in range(8):
        xc = f"({i} - 3.5) * y5_win_pitch"
        cmds += side_cut(name, f"{xc} - y5_win_w/2", f"{xc} + y5_win_w/2", "y5_win_z0", "y5_win_z1", f"Y5Win{i}")
    for s, sn in ((1, "F"), (-1, "B")):
        x = f"{s} * y5_door_x"
        cmds += side_cut(name, f"{x} - y5_door_w/2 + 2 mm", f"{x} + y5_door_w/2 - 2 mm", "y5_win_z0 + 6 mm",
                         "y5_win_z1 - 2 mm", f"Y5DoorWin{sn}")
        cmds += [box(f"{x} - y5_door_w/2", f"{x} + y5_door_w/2", f"{CW} - 0.6 mm", f"{CW} + 1 mm",
                     f"{FP_TOP} + 2 mm", "y5_win_z1 + 4 mm", "cut", name, f"Y5DoorL{sn}"),
                 box(f"{x} - y5_door_w/2", f"{x} + y5_door_w/2", f"-({CW} + 1 mm)", f"-({CW} - 0.6 mm)",
                     f"{FP_TOP} + 2 mm", "y5_win_z1 + 4 mm", "cut", name, f"Y5DoorR{sn}")]
    cmds += window_band(name, "y5_groove_z", "y5_band_z1", "y5_band_xh", "Y5")
    cmds += bus_socket(name, "car_body_l/2", 1, "Y5F") + bus_socket(name, "-car_body_l/2", -1, "Y5B")
    for s, sn in ((1, "F"), (-1, "B")):
        xf = f"{s} * car_body_l/2"
        x0, x1 = (f"{xf} - wall_t - 1 mm", f"{xf} + 1 mm") if s > 0 else (f"{xf} - 1 mm", f"{xf} + wall_t + 1 mm")
        cmds.append(box(x0, x1, "-10 mm", "10 mm", "bus_conn_z + 12 mm", "y5_wall_top - 4 mm", "cut", name,
                        f"Y5EndDoor{sn}"))
    cmds += wall_clips(name, ["-70 mm", "0 mm", "70 mm"], CWI, "Y5")
    return cmds


def enerji_body(name="EnBody"):
    """Enerji 250: kapalı yük vagonu. İç bölmede 2S paket + BMS rafı, yan duvarda 5 kademeli
    gösterge yarığı, iki yanda panjur yarıkları (ısı), çatıda servis kapağı (ayrı parça değil:
    açıklık + kapak oturma çıkıntısı)."""
    cmds = _shell(name, "en_wall_top", "en_crown", "EN", "-car_body_l/2", "car_body_l/2", 0)
    cmds += side_ribs(name, ["car_hole_x", "-car_hole_x"], "car_hole_y", CWI, FP_TOP, "cab_rib_h", "EN")
    for cx, cn in (("-60 mm", "A"), ("60 mm", "B")):
        for i in range(5):
            z = f"{FP_TOP} + 12 mm + {i} * 6 mm"
            cmds += side_cut(name, f"{cx} - 14 mm", f"{cx} + 14 mm", z, f"{z} + 2.2 mm", f"ENLouvre{cn}{i}")
    cmds += [box("-12 mm", "12 mm", f"{CWI} - 1 mm", f"{CW} + 1 mm", f"{FP_TOP} + 22 mm", f"{FP_TOP} + 30 mm",
                 "cut", name, "ENGauge")]
    cmds += bus_socket(name, "car_body_l/2", 1, "ENF") + bus_socket(name, "-car_body_l/2", -1, "ENB")
    # pil rafı: iki yan duvara bağlı köprü (desteksiz basılamaz: gövde ters basılırsa tavan olur;
    # baskıda 45° köşebentlerle), 2S paket altına girer
    cmds += [box("-40 mm", "40 mm", f"-({CWI} + 0.5 mm)", f"{CWI} + 0.5 mm", f"{FP_TOP} + 26 mm",
                 f"{FP_TOP} + 28 mm", "join", name, "ENShelf")]
    cmds += wall_clips(name, ["-90 mm", "90 mm"], CWI, "EN")
    return cmds


def ses_body(name="SsBody"):
    """Ses 250: posta/bagaj vagonu. İki yanda Ø40 hoparlör açıklığı (ızgara kesikleri), içte
    hoparlör halkası (ss_spk_d + 1, 2 mm derin) ve amfi kartı kızağı; kayar kapı izleri."""
    cmds = _shell(name, "ss_wall_top", "ss_crown", "SS", "-car_body_l/2", "car_body_l/2", 0)
    cmds += side_ribs(name, ["car_hole_x", "-car_hole_x"], "car_hole_y", CWI, FP_TOP, "cab_rib_h", "SS")
    for cx, cn in (("-80 mm", "A"), ("80 mm", "B")):
        for s, sn in ((1, "L"), (-1, "R")):
            y0, y1 = (f"{CWI} - 2 mm", CWI) if s > 0 else (f"-{CWI}", f"-({CWI} - 2 mm)")
            cmds.append(c("solid.cylinder", diameter="ss_spk_d + 5 mm", height="2 mm",
                          base=[cx, (f"{CWI} - 2 mm" if s > 0 else f"-{CWI}"), "ss_spk_z"], axis="Y",
                          operation="join", targets=[name], name=f"SSRing{cn}{sn}"))
            del y0, y1
        for i, dz in enumerate((-12, -6, 0, 6, 12)):
            w = {0: 14, 1: 17, 2: 18, 3: 17, 4: 14}[i]
            cmds += side_cut(name, f"{cx} - {w} mm", f"{cx} + {w} mm", f"ss_spk_z + {dz} mm - 1.1 mm",
                             f"ss_spk_z + {dz} mm + 1.1 mm", f"SSGrille{cn}{i}")
    for s, sn in ((1, "A"), (-1, "B")):
        x = f"{s} * 30 mm"
        cmds += [box(f"{x} - 22 mm", f"{x} + 22 mm", f"{CW} - 0.5 mm", f"{CW} + 1 mm", f"{FP_TOP} + 2 mm",
                     "ss_wall_top - 6 mm", "cut", name, f"SSDoorL{sn}"),
                 box(f"{x} - 22 mm", f"{x} + 22 mm", f"-({CW} + 1 mm)", f"-({CW} - 0.5 mm)", f"{FP_TOP} + 2 mm",
                     "ss_wall_top - 6 mm", "cut", name, f"SSDoorR{sn}")]
    cmds += [box("-ss_card_w/2 - 2 mm", "ss_card_w/2 + 2 mm", "-2 mm", "2 mm", FP_TOP, f"{FP_TOP} + 6 mm",
                 "join", name, "SSCardRail"),
             box("-ss_card_w/2 - 1 mm", "ss_card_w/2 + 1 mm", "-0.9 mm", "0.9 mm", f"{FP_TOP} + 2 mm",
                 f"{FP_TOP} + 7 mm", "cut", name, "SSCardSlot")]
    cmds += bus_socket(name, "car_body_l/2", 1, "SSF") + bus_socket(name, "-car_body_l/2", -1, "SSB")
    cmds += wall_clips(name, ["-40 mm", "40 mm"], CWI, "SS")
    return cmds


def gozlem_body(name="GzBody"):
    """Gözlem 250: kapalı gövde x = gz_x0 .. car_body_l/2, arkası balkon (platform üstünde
    korkuluk). 5 geniş pencere (gz_win_*) ve pencere bandı oluğu, balkon tarafı cam alın duvarı
    açıklığı. Kubbe ayrı parça (gozlem_kubbe)."""
    cmds = _shell(name, "gz_wall_top", "gz_crown", "GZ", "gz_x0", "car_body_l/2", 30)
    cmds += side_ribs(name, ["car_hole_x", "car_aux2_x"], "car_hole_y", CWI, FP_TOP, "cab_rib_h", "GZ")
    for i in range(5):
        xc = f"gz_win_xc + ({i} - 2) * gz_win_pitch"
        cmds += side_cut(name, f"{xc} - gz_win_w/2", f"{xc} + gz_win_w/2", "gz_win_z0", "gz_win_z1", f"GZWin{i}")
    cmds += window_band(name, "gz_groove_z", "gz_band_z1", "(gz_band_x1 - gz_band_x0)/2", "GZ",
                        xc="(gz_band_x0 + gz_band_x1)/2")
    # balkona bakan alın duvarında geniş cam açıklığı (kapı)
    cmds.append(box("gz_x0 - 1 mm", "gz_x0 + wall_t + 1 mm", "-12 mm", "12 mm", "bus_conn_z + 10 mm",
                    "gz_wall_top - 4 mm", "cut", name, "GZRearDoor"))
    # kubbe açıklığı: kubbe tabanı buraya oturur
    cmds.append(box("gz_dome_x - gz_dome_l + 2 mm", "gz_dome_x + gz_dome_l - 2 mm", "-(gz_dome_w - 2 mm)",
                    "gz_dome_w - 2 mm", "gz_crown - 20 mm", "gz_crown + 5 mm", "cut", name, "GZDomeOpen"))
    cmds += bus_socket(name, "car_body_l/2", 1, "GZF") + bus_socket(name, "gz_x0", -1, "GZB")
    # balkon korkuluğu: platform kenarında üç dikme + tırabzan (aynı parça, gövdeye bağlı taban)
    cmds += [box("-car_body_l/2", "gz_x0 + 0.5 mm", f"-{CW}", f"-({CW} - 2 mm)", FP_TOP, f"{FP_TOP} + gz_rail_h",
                 "join", name, "GZRailR"),
             box("-car_body_l/2", "gz_x0 + 0.5 mm", f"{CW} - 2 mm", CW, FP_TOP, f"{FP_TOP} + gz_rail_h",
                 "join", name, "GZRailL"),
             box("-car_body_l/2", "-car_body_l/2 + 2 mm", f"-{CW}", "-12 mm", FP_TOP, f"{FP_TOP} + gz_rail_h",
                 "join", name, "GZRailEndR"),
             box("-car_body_l/2", "-car_body_l/2 + 2 mm", "12 mm", CW, FP_TOP, f"{FP_TOP} + gz_rail_h",
                 "join", name, "GZRailEndL"),
             box("-car_body_l/2", "gz_x0 + 0.5 mm", f"-({CW} - 2 mm)", f"{CW} - 2 mm", FP_TOP, f"{FP_TOP} + 2 mm",
                 "join", name, "GZBalconyFloor")]
    for s, sn in ((1, "L"), (-1, "R")):
        for k, x in enumerate(("-car_body_l/2 + 5 mm", "(-car_body_l/2 + gz_x0)/2")):
            cmds.append(box(f"{x} - 3 mm", f"{x} + 3 mm", (f"{CW} - 1 mm" if s > 0 else f"-{CW}"),
                            (CW if s > 0 else f"-({CW} - 1 mm)"), f"{FP_TOP} + 6 mm", f"{FP_TOP} + gz_rail_h - 4 mm",
                            "cut", name, f"GZRailGap{sn}{k}"))
    cmds += wall_clips(name, ["-40 mm", "40 mm"], CWI, "GZ")
    return cmds


def gozlem_dome(name="GzDome"):
    """Gözlem kubbesi: gövde çatısındaki açıklığa oturan kesik piramit, içi boş, ön ve yanları
    açık (şeffaf band yerine ayrı şeffaf baskı önerilir), tepede kamera yuvası Ø10."""
    zb, zt = "gz_crown - 4 mm", "gz_dome_top"
    return [
        c("sketch.create", plane="XY", offset=zb, name="GzDomeSk"),
        poly([("gz_dome_x - gz_dome_l", "-gz_dome_w"), ("gz_dome_x + gz_dome_l", "-gz_dome_w"),
              ("gz_dome_x + gz_dome_l", "gz_dome_w"), ("gz_dome_x - gz_dome_l", "gz_dome_w")]),
        c("sketch.finish"),
        c("solid.extrude", distance=f"({zt}) - ({zb})", taper="-15 deg", operation="new", body_name=name,
          name="GzDomeBody"),
        c("solid.shell", faces=[[V["gz_dome_x"], 0, V["gz_crown"] - 4]], thickness="wall_t", body=name),
        vcyl("10 mm", "gz_dome_x", "0 mm", f"{zt} - wall_t - 1 mm", f"{zt} + 1 mm", "cut", name, "GzCam"),
        box("gz_dome_x - gz_dome_l + 2 mm", "gz_dome_x + gz_dome_l - 2 mm", "-(gz_dome_w - 2 mm)",
            "gz_dome_w - 2 mm", f"{zb} - 6 mm", f"{zb} + 0.5 mm", "join", name, "GzDomeSpigot"),
        box("gz_dome_x - gz_dome_l + 2 mm + wall_t", "gz_dome_x + gz_dome_l - 2 mm - wall_t",
            "-(gz_dome_w - 2 mm - wall_t)", "gz_dome_w - 2 mm - wall_t", f"{zb} - 7 mm", f"{zb} + 1 mm", "cut",
            name, "GzDomeSpigotIn"),
    ]


def radar_body(name="RdBody"):
    """Radar 250: kısa kabin (−car_body_l/2 .. rd_cab_x1) + açık platform. Kabinde 3 pencere,
    ön duvarda kapı; platformda tabla kaidesi (car_aux_x vidalarıyla). Tabla/anten ayrı."""
    cmds = _shell(name, "rd_wall_top", "rd_crown", "RD", "-car_body_l/2", "rd_cab_x1", -80)
    cmds += side_ribs(name, ["-car_hole_x", "rd_cab_x1 - wall_t - cab_rib_w/2"], "car_hole_y", CWI, FP_TOP,
                      "cab_rib_h", "RD")
    for i, xc in enumerate(("-92 mm", "-70 mm", "-48 mm")):
        cmds += side_cut(name, f"{xc} - 8 mm", f"{xc} + 8 mm", "56 mm", "78 mm", f"RDWin{i}")
    cmds.append(box("rd_cab_x1 - wall_t - 1 mm", "rd_cab_x1 + 1 mm", "-9 mm", "9 mm", "bus_conn_z + 10 mm",
                    "rd_wall_top - 4 mm", "cut", name, "RDFrontDoor"))
    cmds += bus_socket(name, "-car_body_l/2", -1, "RDB")
    return cmds


def radar_base(name="RdBase"):
    """Radar kaidesi: platforma 2× M3 (car_aux_x, car_hole_y) ile vidalı, altı açık kutu. Üstünde
    tabla göbeği (rd_spig_d) ve kablo deliği; içinde N20 motor cebi (motor üst plakaya M1.6 ile,
    pinyon üstte). Tabla göbeğin üstünde döner."""
    v = V
    top = "rd_plate_top"
    cmds = [
        box("rd_x - rd_k_x", "rd_x + rd_k_x", "-rd_k_y", "rd_k_y", FP_TOP, top, "new", name, "RdBaseBox"),
        c("solid.shell", faces=[[v["rd_x"], 0, v["fp_z"] + v["fp_t"]]], thickness="wall_t", body=name),
        # sabit göbek: tabla dişlisinin deliğinde döner, diskin altında biter (disk üstüne oturur)
        vcyl("rd_spig_d", "rd_x", "0 mm", f"{top} - 0.5 mm", f"{top} + 0.5 mm + rd_gear_w - 0.2 mm", "join", name,
             "RdSpigot"),
        vcyl("rd_bore", "rd_x", "0 mm", f"{FP_TOP} - 1 mm", f"{top} + rd_gear_w + 2 mm", "cut", name,
             "RdSpigotBore"),
    ]
    # N20 pinyon mili: kaide üst plakasından geçer (tabla dişlisine rd_cd mesafede, 45° köşegende)
    mx = f"rd_x + rd_cd * 0.7071"
    my = "rd_cd * 0.7071"
    cmds += [vcyl("n20_shaft + 1 mm", mx, my, f"{top} - wall_t - 1 mm", f"{top} + 1 mm", "cut", name, "RdShaftHole")]
    for s_, sn in ((1, "A"), (-1, "B")):
        cmds.append(vcyl("1.6 mm", f"{mx} + {s_} * n20_screw_s/2 * 0.7071", f"{my} - {s_} * n20_screw_s/2 * 0.7071",
                         f"{top} - wall_t - 1 mm", f"{top} + 1 mm", "cut", name, f"RdN20Screw{sn}"))
    # vida tırnakları: kaidenin iki yanında, platformdaki gövde deliği hizasında değil; kaide kendi
    # iki M3 vidasıyla alttan platforma bağlanır (platformda delik montajda delinir, VARSAYIM)
    for s_, sn in ((1, "A"), (-1, "B")):
        x = f"rd_x + {s_} * (rd_k_x + 4 mm)"
        cmds += [box(f"{x} - 4 mm", f"{x} + 4 mm", "-5 mm", "5 mm", FP_TOP, f"{FP_TOP} + 3 mm", "join", name, f"RdTab{sn}"),
                 vcyl("m3_tap", x, "0 mm", f"{FP_TOP} - 1 mm", f"{FP_TOP} + 4 mm", "cut", name, f"RdTabTap{sn}")]
    return cmds


def radar_parts(name="RdTable"):
    """Radar tablası: Ø60 disk + m1 z56 dişli + merkez göbek deliği + kablo kanalı."""
    z0 = "rd_plate_top + 0.5 mm"
    return [
        c("sketch.create", plane="XY", offset=z0, name="RdGearSk"),
        c("sketch.line", points=gear_outline(int(V["rd_z_gear"]), 1.0, V["pressure_ang"]), closed=True),
        c("sketch.circle.center", center=[0, 0], diameter="rd_tab_bore"),
        c("sketch.finish"),
        c("solid.extrude", distance="rd_gear_w", operation="new", body_name=name, name="RdGear"),
        vcyl("rd_tab_d", "0 mm", "0 mm", f"{z0} + rd_gear_w", f"{z0} + rd_gear_w + rd_disc_t", "join", name,
             "RdDisc"),
        vcyl("rd_bore", "0 mm", "0 mm", f"{z0} - 1 mm", f"{z0} + rd_gear_w + rd_disc_t + 1 mm", "cut", name,
             "RdBore"),
        c("solid.move", bodies=[name], translate=["rd_x", "0 mm", "0 mm"]),
    ]


def body250_assembly(body_fn, body, roof_fn, extra=()):
    """250 vagon inceleme montajı: ortak alt takım + gövde + çatı (+ ekler)."""
    xc = "track_len"
    cmds = tracks([1])
    under, movers = car_underframe(xc)
    cmds += under + body_fn(body) + roof_fn()
    names = [body, "Roof250"]
    for nm, fn in extra:
        cmds += fn(nm)
        names.append(nm)
    movers += names
    cmds.append(c("solid.move", bodies=movers, translate=[xc, "0 mm", AXLE_Z]))
    cmds += [c("appearance.assign", bodies=["Bogie", "Bogie (2)"], color="#202020"),
             c("appearance.assign", bodies=["KDeck"] + [f"KBuffer{k}" for k in range(4)], color=BLACK),
             c("appearance.assign", bodies=["KHook", "KRing"], color="#d8b000"),
             c("appearance.assign", bodies=["Roof250"], color="#8a8a8a")]
    return cmds


ROOFS = {
    "yolcu": lambda nm="Roof250": car250_roof(nm, "y5_crown", "y5_R", "Y5R", led=True),
    "enerji": lambda nm="Roof250": car250_roof(nm, "en_crown", "en_R", "ENR"),
    "ses": lambda nm="Roof250": car250_roof(nm, "ss_crown", "ss_R", "SSR", led=True),
    "gozlem": lambda nm="Roof250": car250_roof(nm, "gz_crown", "gz_R", "GZR", x0="gz_x0", led=True) + [
        box("gz_dome_x - gz_dome_l - 0.3 mm", "gz_dome_x + gz_dome_l + 0.3 mm", "-(gz_dome_w + 0.3 mm)",
            "gz_dome_w + 0.3 mm", "gz_crown - 20 mm", "gz_crown + roof_t + 5 mm", "cut", nm, "GZRDomeOpen")],
    "radar": lambda nm="Roof250": car250_roof(nm, "rd_crown", "rd_R", "RDR", x1="rd_cab_x1"),
}


def radar_dish(name="RdDish"):
    """Çanak anten: Ø rd_dish_d, derinlik rd_dish_sag, et rd_dish_t (konik kabuk), arkada boru
    sapı (çatal pimine), önde besleme çubuğu. Yerel: ağız +z, tepe orijinde."""
    R, sag = "(rd_dish_d/2)", "rd_dish_sag"
    return [
        c("sketch.create", plane="XZ", name=f"{name}Sk"),
        poly([("0 mm", "0 mm"), (R, f"-{sag}"), (R, f"-({sag} + rd_dish_t)"), ("0 mm", "-rd_dish_t")]),
        c("sketch.finish"),
        c("solid.revolve", axis="Z", operation="new", body_name=name, name=f"{name}Rev"),
        vcyl("6 mm", "0 mm", "0 mm", "-12 mm", "0.5 mm", "join", name, f"{name}Boom"),
        vcyl("1.6 mm", "0 mm", "0 mm", "rd_dish_t - 1 mm", f"{sag} + 4 mm", "join", name, f"{name}Feed"),
    ]


def radar_mast(name="RdMast"):
    """Anten direği: tabla diskinin üstüne yapıştırılan boru (tablayla döner), içinden kablo geçer;
    tepede çanak sapını tutan çatal ve Ø2 eğim pimi deliği."""
    z0 = "(rd_plate_top + 0.5 mm + rd_gear_w + rd_disc_t)"
    pz = "(rd_dish_pin_z + 2 mm)"
    return [
        vcyl("12 mm", "rd_x", "0 mm", z0, f"{z0} + 2 mm", "new", name, "RdMastFoot"),
        vcyl("8 mm", "rd_x", "0 mm", f"{z0} + 2 mm", f"{pz} - 3 mm", "join", name, "RdMastTube"),
        box("rd_x - 4 mm", "rd_x + 4 mm", "-5 mm", "5 mm", f"{pz} - 5 mm", f"{pz} + 7 mm", "join", name, "RdMastFork"),
        box("rd_x - 5 mm", "rd_x + 5 mm", "-3.3 mm", "3.3 mm", f"{pz} - 4.5 mm", f"{pz} + 8 mm", "cut", name,
            "RdMastForkSlot"),
        c("solid.cylinder", diameter="2.2 mm", height="12 mm", base=["rd_x", "-6 mm", pz], axis="Y",
          operation="cut", targets=[name], name="RdMastPin"),
        vcyl("rd_bore - 0.4 mm", "rd_x", "0 mm", f"{z0} - 1 mm", f"{pz} - 4 mm", "cut", name, "RdMastBore"),
    ]


def radar_dish_placed(name="RdDish"):
    """Çanak, direk çatalına Ø2 pimle takılı: ağız +x'e, pim ekseni etrafında rd_tilt eğik."""
    return radar_dish(name) + [
        c("solid.cylinder", diameter="2.2 mm", height="10 mm", base=["0 mm", "-5 mm", "-8 mm"], axis="Y",
          operation="cut", targets=[name], name=f"{name}Pin"),
        c("solid.move", bodies=[name], translate=["0 mm", "0 mm", "8 mm"]),
        c("solid.move", bodies=[name], axis=[0, 1, 0], angle="90 deg"),
        c("solid.move", bodies=[name], axis=[0, 1, 0], angle="rd_tilt"),
        c("solid.move", bodies=[name], translate=["rd_x", "0 mm", "rd_dish_pin_z + 2 mm"]),
    ]


CAR250_BODIES = {
    # ad: (gövde fonksiyonu, gövde adı, çatı anahtarı, ekler, renk)
    "yolcu250_montaj": (yolcu_body, "Y5Body", "yolcu", (), "#2f5a2a"),
    "enerji250_montaj": (enerji_body, "EnBody", "enerji", (), "#5f6f4c"),
    "ses250_montaj": (ses_body, "SsBody", "ses", (), "#7a4f3a"),
    "gozlem250_montaj": (gozlem_body, "GzBody", "gozlem", (("GzDome", gozlem_dome),), "#3f5a73"),
    "radar250_montaj": (radar_body, "RdBody", "radar", (("RdBase", radar_base), ("RdTable", radar_parts),
                                                       ("RdMast", radar_mast), ("RdDish", radar_dish_placed)),
                        "#8c3a2e"),
}


def car250_body_assembly(key):
    fn, body, roof, extra, colour = CAR250_BODIES[key]
    cmds = body250_assembly(fn, body, ROOFS[roof], extra)
    cmds.append(c("appearance.assign", bodies=[body], color=colour))
    for nm, _ in extra:
        cmds.append(c("appearance.assign", bodies=[nm], color="#d8b000" if nm in ("RdTable", "RdDish") else "#bcd3dc" if nm == "GzDome" else "#202020"))
    return cmds


# --- Şarj 250 ---------------------------------------------------------------------
def sj_body(name="SjBody"):
    """Şarj 250 alçak kasası: yay çatılı kabuk, +y yan duvarında kol cebi (göbek cep
    tavanındaki yuvaya yandan kaydırılır), servo kolu için cep tabanında açıklık,
    ışık çubuğu yarığı, alın kapısı ve vida kaburgaları."""
    v = V
    hw = "car_body_w/2"
    wi = "(car_body_w/2 - wall_t)"
    cmds = arch_body(name, "-car_body_l/2", "car_body_l/2", hw, FP_TOP, "sj_wall_top", "sj_crown", "SJ")
    cmds.append(c("solid.shell", faces=[[0, 0, v["fp_z"] + v["fp_t"]], [0, 0, v["sj_crown"]]],
                  thickness="wall_t", body=name))
    cmds += side_ribs(name, ["car_hole_x", "-car_hole_x"], "car_hole_y", wi, FP_TOP, "cab_rib_h", "SJ")
    # Cep: duvar kesilir, içine kapalı bir kutu (taban, tavan, dip, iki yan) eklenir
    cmds += [
        box("sj_pk_x0 - wall_t", "sj_pk_x1 + wall_t", "sj_pk_y - wall_t", f"{wi} + 0.5 mm",
            "sj_pk_z0 - wall_t", "sj_pk_z1 + wall_t", "join", name, "SJPocketBox"),
        box("sj_pk_x0", "sj_pk_x1", "sj_pk_y", f"{hw} + 1 mm", "sj_pk_z0", "sj_pk_z1", "cut", name,
            "SJPocket"),
        # tavanda göbek yuvası (dışarı açık U), tabanda göbek + servo kolu dönüş açıklığı
        box("sj_px - sj_slot_w/2", "sj_px + sj_slot_w/2", "sj_py", f"{hw} + 1 mm", "sj_pk_z1 - 1 mm",
            "sj_pk_z1 + wall_t + 1 mm", "cut", name, "SJHubSlotTop"),
        vcyl("sj_slot_w", "sj_px", "sj_py", "sj_pk_z1 - 1 mm", "sj_pk_z1 + wall_t + 1 mm", "cut", name,
             "SJHubSlotTopEnd"),
        vcyl("2 * sj_horn_r + 1 mm", "sj_px", "sj_py", "sj_pk_z0 - wall_t - 1 mm", "sj_pk_z0 + 1 mm", "cut",
             name, "SJHornOpen"),
        # kol açıkken pabuç teli: tavanın arkasından gövdeye küçük delik
        vcyl("3 mm", "sj_px", "sj_pk_y - wall_t - 2 mm", f"{FP_TOP} - 1 mm", "sj_pk_z0 - wall_t + 0.5 mm",
             "cut", name, "SJWire"),
        # ışık çubuğu yarığı (4 mm ışık borusu)
        box("sj_lb_x0", "sj_lb_x1", f"{wi} - 1 mm", f"{hw} + 1 mm", "sj_lb_z - sj_lb_h/2", "sj_lb_z + sj_lb_h/2",
            "cut", name, "SJLightBar"),
        # alın kapısı (arka uç), TrenBus yuvasının üstünde
        box("-car_body_l/2 - 1 mm", "-car_body_l/2 + wall_t + 1 mm", "-12 mm", "12 mm", "bus_conn_z + 12 mm",
            "sj_wall_top - 4 mm", "cut", name, "SJEndDoor"),
    ]
    cmds += bus_socket(name, "car_body_l/2", 1, "SJF") + bus_socket(name, "-car_body_l/2", -1, "SJB")
    return cmds


def sj_roof(name="SjRoof"):
    return arch_roof(name, "-(car_body_l/2 + roof_over)", "car_body_l/2 + roof_over",
                     "(car_body_w/2 + roof_over)", "sj_crown", "sj_R",
                     "-(car_body_l/2 - wall_t - roof_clear)", "car_body_l/2 - wall_t - roof_clear",
                     "(car_body_w/2 - wall_t)", "SJ")


def sj_arm(name="SjArm"):
    """Tek parça döner kol: dikey göbek (Ø sj_hub_d) + alt (−) ve üst (+) kol, uçlarda pabuç
    tutucusu ve yaprak yay şerit yuvası, kol üstünde tel kanalı; göbek altında servo kolu
    yuvası. Açık (dışarı, +y) konumda modellenir; yerel mil ekseni (0, 0)."""
    cmds = [vcyl("sj_hub_d", "0 mm", "0 mm", "sj_hub_z0", "sj_hub_z1", "new", name, "SjHub"),
            vcyl("sj_hub_bore", "0 mm", "0 mm", "sj_hub_z0 + sj_horn_t + 1 mm", "sj_hub_z1 + 1 mm", "cut", name,
                 "SjHubBore")]
    for z, zn in (("sj_lo_z", "Lo"), ("sj_up_z", "Up")):
        tip = "sj_arm_len"
        cmds += [
            box("-sj_arm_w/2", "sj_arm_w/2", "0 mm", f"{tip} - sj_hold_l", z, f"{z} + sj_arm_t", "join", name,
                f"SjArm{zn}"),
            box("-sj_hold_w/2", "sj_hold_w/2", f"{tip} - sj_hold_l", tip, f"{z} + sj_arm_t/2 - sj_hold_h/2",
                f"{z} + sj_arm_t/2 + sj_hold_h/2", "join", name, f"SjHold{zn}"),
            # yaprak yay şeridi yuvası: uçtan içeri, düşey yarık
            box("-sj_strip_w/2 - 0.1 mm", "sj_strip_w/2 + 0.1 mm", f"{tip} - sj_strip_in", f"{tip} + 1 mm",
                f"{z} + sj_arm_t/2 - sj_strip_slot/2", f"{z} + sj_arm_t/2 + sj_strip_slot/2", "cut", name,
                f"SjStrip{zn}"),
            # tel kanalı: kol üstünde, göbek deliğine iner
            box("-sj_groove/2", "sj_groove/2", "0 mm", f"{tip} - sj_strip_in", f"{z} + sj_arm_t - sj_groove",
                f"{z} + sj_arm_t + 1 mm", "cut", name, f"SjGroove{zn}"),
        ]
    cmds.append(box("-sj_horn_w/2", "sj_horn_w/2", "-sj_horn_r", "sj_horn_r", "sj_hub_z0 - 1 mm",
                    "sj_hub_z0 + sj_horn_t", "cut", name, "SjHornSlot"))
    return cmds


def sj_servo_dummy(name="SjServo"):
    """Mikro servo yer tutucusu (BASILMAZ, montaj kontrolü). Mil (x = 0, y = 0) yukarı."""
    zb = "(fp_z - sv_drop - sv_tab_t - sv_tab_z)"
    x0 = "-sv_shaft_off"
    return [
        box(x0, f"{x0} + sv_len", "-sv_w/2", "sv_w/2", zb, f"{zb} + sv_h", "new", name, "SvBody"),
        box(f"{x0} + sv_len/2 - sv_tab_span/2", f"{x0} + sv_len/2 + sv_tab_span/2", "-sv_w/2", "sv_w/2",
            f"{zb} + sv_tab_z", f"{zb} + sv_tab_z + sv_tab_t", "join", name, "SvTabs"),
        vcyl("4.8 mm", "0 mm", "0 mm", f"{zb} + sv_h", "sj_hub_z0", "join", name, "SvShaft"),
    ]


def sj_deck(name="SjDeck"):
    """Şarj 250 platformu: ortak 250 platformu + servo kulak pedleri (platform altında,
    kulaklar alttan M2 ile) ve servo gövdesi/göbek için platform açıklığı."""
    cmds = car_deck(name)
    sx, sy = "sj_px", "sj_py"
    cx = f"({sx} - sv_shaft_off + sv_len/2)"
    cmds.append(box(f"{sx} - sv_shaft_off - 0.5 mm", f"{sx} - sv_shaft_off + sv_len + 0.5 mm",
                    f"{sy} - sv_w/2 - 0.5 mm", f"{sy} + sv_w/2 + 0.5 mm", "fp_z - valance_h - 1 mm",
                    f"{FP_TOP} + 1 mm", "cut", name, "SjServoOpen"))
    for s, sn in ((1, "A"), (-1, "B")):
        x = f"{cx} + {s} * sv_hole_s/2"
        cmds.append(vcyl("sv_pad_d", x, sy, "fp_z - sv_drop", "fp_z + 0.5 mm", "join", name, f"SjSvPad{sn}"))
        cmds.append(vcyl("m2_tap", x, sy, "fp_z - sv_drop - 1 mm", "fp_z - 1 mm", "cut", name, f"SjSvTap{sn}"))
    return cmds


def sj_station(name="SjStation"):
    """İstasyon kontak tutucusu: taban plakası (traverslerle aynı zeminde, 2× M3 ile bahçeye) +
    iki direk + üst üste iki yalıtkan taşıyıcı; taşıyıcıların ray tarafı yüzünde pirinç lama
    cebi, direklerde lama uçlarını büken yarık, arkada tel kanalı. Ray ekseni y = 0, zemin
    z = 0, +y tarafına konur. Arka yüzü yatakta basılır. Lamalar ayrı (satın alınır)."""
    face = "sj_st_face"
    back = f"({face} + sj_st_bar_t)"
    L2s = "(sj_st_len/2)"
    cmds = [
        box(f"-{L2s} - sj_st_post_w", f"{L2s} + sj_st_post_w", "sj_st_base_y0", back, "0 mm",
            "sj_st_base_t", "new", name, "StBase"),
    ]
    for s, sn in ((1, "A"), (-1, "B")):
        x0, x1 = (L2s, f"{L2s} + sj_st_post_w") if s > 0 else (f"-{L2s} - sj_st_post_w", f"-{L2s}")
        cmds.append(box(x0, x1, face, back, "sj_st_base_t - 0.5 mm", "sj_st_z_up + sj_st_bar_h/2 + 3 mm",
                        "join", name, f"StPost{sn}"))
        cmds.append(vcyl("m3_clear", f"{s} * ({L2s} - 8 mm)", f"(sj_st_base_y0 + {face})/2", "-1 mm",
                         "sj_st_base_t + 1 mm", "cut", name, f"StBaseHole{sn}"))
    for z, zn in (("sj_st_z_lo", "Lo"), ("sj_st_z_up", "Up")):
        cmds += [
            box(f"-{L2s} - 0.5 mm", f"{L2s} + 0.5 mm", face, back, f"{z} - sj_st_bar_h/2", f"{z} + sj_st_bar_h/2",
                "join", name, f"StBar{zn}"),
            box(f"-{L2s} - 1 mm", f"{L2s} + 1 mm", f"{face} - 1 mm", f"{face} + sj_st_strip_t - sj_st_proud",
                f"{z} - sj_st_strip_w/2 - 0.1 mm", f"{z} + sj_st_strip_w/2 + 0.1 mm", "cut", name,
                f"StStripPocket{zn}"),
            xcyl("2.2 mm", f"-{L2s} - sj_st_post_w - 1 mm", f"-{L2s} + 4 mm", f"{back} - 2.5 mm", z, "cut", name,
                 f"StWire{zn}"),
        ]
    # Lama uçlarını kıvırıp sıkıştırmak için direklerde yarık (lama ucu 90° bükülür)
    for s, sn in ((1, "A"), (-1, "B")):
        for z, zn in (("sj_st_z_lo", "Lo"), ("sj_st_z_up", "Up")):
            x0, x1 = (L2s, f"{L2s} + 1.2 mm") if s > 0 else (f"-{L2s} - 1.2 mm", f"-{L2s}")
            cmds.append(box(x0, x1, f"{face} - 1 mm", f"{face} + 5 mm", f"{z} - sj_st_strip_w/2 - 0.1 mm",
                            f"{z} + sj_st_strip_w/2 + 0.1 mm", "cut", name, f"StBend{sn}{zn}"))
    return cmds


def car_underframe(xc, deck_fn=car_deck, deck_name="KDeck"):
    """250 vagon alt takımı (tek akslı taşıyıcı ×2, tekerlek ×4, aks ×2, platform, tampon ×4, önde kanca, arkada
    düşen halka), dünyada araç merkezi xc'de. Dönüş: (komutlar, gövde adları)."""
    bx = "car_bogie_x"
    cmds = single_axle_truck("Bogie")
    cmds.append(c("solid.move", bodies=["Bogie"], copy=True))
    w, _ = wheels_on(xc, [bx, f"-{bx}"])
    cmds += w
    cmds += [c("solid.move", bodies=["Bogie"], translate=[bx, "0 mm", "0 mm"]),
             c("solid.move", bodies=["Bogie (2)"], translate=[f"-{bx}", "0 mm", "0 mm"])]
    cmds += deck_fn(deck_name)
    pivot_hardware = []
    for i, sign in enumerate((1,-1)):
        xp = f"{sign} * {bx}"
        screw, washer = f"AxlePivotScrew{i}", f"AxlePivotWasher{i}"
        pivot_hardware += [screw,washer]
        cmds += [vcyl("3 mm", xp, "0 mm", f"{FP_TOP} + 0.5 mm - 25 mm", f"{FP_TOP} + 0.5 mm",
                       "new", screw, f"{screw}Shaft"),
                 vcyl("5.5 mm", xp, "0 mm", f"{FP_TOP} + 0.5 mm", f"{FP_TOP} + 3.5 mm", "join", screw,
                      f"{screw}Head"),
                 vcyl("7 mm", xp, "0 mm", FP_TOP, f"{FP_TOP} + 0.5 mm", "new", washer, f"{washer}Outer"),
                 vcyl("3.2 mm", xp, "0 mm", f"{FP_TOP} - 0.1 mm", f"{FP_TOP} + 0.6 mm", "cut", washer,
                      f"{washer}Bore")]
    bufs = []
    for k, (s, t) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        nm = f"KBuffer{k}"
        cmds += car_buffer(nm)
        if s < 0:
            cmds.append(c("solid.move", bodies=[nm], axis=[0, 0, 1], angle="180 deg"))
        cmds.append(c("solid.move", bodies=[nm], translate=[f"{s} * {K2}", f"{t} * car_buf_y", "car_buf_z"]))
        bufs.append(nm)
    # Önde kanca, arkada düşen halka (öndeki aracın halkası bu vagonun kancasına düşer)
    cmds += coupler_hook("KHook")
    cmds.append(c("solid.move", bodies=["KHook"], translate=[K2, "0 mm", "0 mm"]))
    cmds += coupler_ring("KRing") + place_rear_ring("KRing", f"-{K2}")
    cmds.append(c("appearance.assign", bodies=pivot_hardware, color=STEEL))
    movers = ["Bogie", "Bogie (2)", deck_name] + bufs + ["KHook", "KRing"] + pivot_hardware
    return cmds, movers


def car250_underframe():
    """250 vagon ailesinin ortak alt takımı (inceleme montajı): gövdesi henüz modellenmemiş
    vagonlar sitede bunun üstünde ölçülü taslak gövdeyle gösterilir."""
    xc = "track_len"
    cmds = tracks([1])
    under, movers = car_underframe(xc)
    cmds += under
    cmds.append(c("solid.move", bodies=movers, translate=[xc, "0 mm", AXLE_Z]))
    cmds += [c("appearance.assign", bodies=["Bogie", "Bogie (2)"], color="#202020"),
             c("appearance.assign", bodies=["KDeck"] + [f"KBuffer{k}" for k in range(4)], color=BLACK),
             c("appearance.assign", bodies=["KHook", "KRing"], color="#d8b000")]
    return cmds


def sarj_assembly():
    """Şarj 250 inceleme montajı: düz ray üstünde vagon, kollar açık, istasyon tutucusu ile
    (istasyon dünya koordinatında, ray zemini z = 0)."""
    xc = "track_len"
    cmds = tracks([1])
    under, movers = car_underframe(xc, sj_deck, "SjDeck")
    cmds += under
    parts = [("SjBody", sj_body), ("SjRoof", sj_roof)]
    for nm, fn in parts:
        cmds += fn(nm)
    cmds += sj_arm("SjArm") + sj_servo_dummy("SjServo")
    cmds += [c("solid.move", bodies=["SjArm", "SjServo"], translate=["sj_px", "sj_py", "0 mm"])]
    movers += [p for p, _ in parts] + ["SjArm", "SjServo"]
    cmds.append(c("solid.move", bodies=movers, translate=[xc, "0 mm", AXLE_Z]))
    cmds += sj_station("SjStation")
    cmds.append(c("solid.move", bodies=["SjStation"], translate=[f"{xc} + sj_px", "0 mm", "0 mm"]))
    cmds += [c("appearance.assign", bodies=["Bogie", "Bogie (2)", "SjServo"], color="#202020"),
             c("appearance.assign", bodies=["SjDeck"], color=BLACK),
             c("appearance.assign", bodies=["SjBody"], color="#d9cba0"),
             c("appearance.assign", bodies=["SjRoof"], color="#8a8a8a"),
             c("appearance.assign", bodies=["SjArm"], color=BRASS),
             c("appearance.assign", bodies=["SjStation"], color="#e9b824"),
             c("appearance.assign", bodies=["KHook", "KRing"], color="#d8b000")]
    cmds += [c("appearance.assign", bodies=[f"KBuffer{k}" for k in range(4)], color=BLACK)]
    return cmds


PARTS = {
    # ad: (komutlar, gövdeler, baskı yönü komutları)
    "ray_duz_200": (straight_track, "Track", []),
    "ray_viraj_r750_15": (curve_track, "Curve", []),
    "tekerlek_test_d42": (wheel, "Wheel", []),
    "pul_aks_4mm": (spacer, "Spacer", []),
    "sasi_test_040": (frame, "Frame",
                      [c("solid.move", bodies=["Frame"], axis=[1, 0, 0], angle="-90 deg")]),
    "tolerans_kuponu": (coupon, "Coupon", []),
    "montaj_kontrol": (assembly, None, None),
    "sasi_motorlu_040": (motor_frame, "Frame",
                         [c("solid.move", bodies=["Frame"], axis=[1, 0, 0], angle="-90 deg")]),
    "sonsuz_vida_m1": (worm, "Worm", []),
    "karsi_disli_m1_z30": (worm_wheel, "WormWheel", []),
    "montaj_motorlu": (drive_on_track, None, None),
    # Faz 3
    "lok_platform_on": (loco_footplate_front, "FootplateF", UPSIDE_DOWN("FootplateF")),
    "lok_platform_arka": (loco_footplate_rear, "FootplateR", UPSIDE_DOWN("FootplateR")),
    "lok_kazan": (boiler, "Boiler", REAR_DOWN("Boiler")),
    "lok_kabin": (cab, "Cab", []),
    "lok_kabin_cati": (cab_roof, "CabRoof", ON_END("CabRoof")),
    "lok_baca": (chimney, "Chimney", UPSIDE_DOWN("Chimney")),
    "lok_buhar_domu": (steam_dome, "SteamDome", UPSIDE_DOWN("SteamDome")),
    "lok_kum_domu": (sand_dome, "SandDome", UPSIDE_DOWN("SandDome")),
    "lok_emniyet_ventili": (safety_valve, "SafetyValve", UPSIDE_DOWN("SafetyValve")),
    "ceki_kolu": (drawbar, "Drawbar", []),
    "tekerlek_lok_d42": (loco_wheel, "LocoWheel", []),
    # Orta flanşsız tekerlek artık kullanılmıyor (0-6-0 prototipi); dört büyük teker de flanşlı.
    "tekerlek_on_d28": (pilot_wheel, "PilotWheel", []),
    "lok_on_boji": (pilot_frame, "PilotFrame", ON_SIDE("PilotFrame")),
    "lok_silindir_tasiyici": (cylinder_carrier, "Cylinders", UPSIDE_DOWN("Cylinders")),
    "lok_yan_kol": (side_rod, "SideRod", []),
    "lok_biyel": (main_rod, "MainRod", []),
    "lok_kroshed": (crosshead, "Crosshead", ON_SIDE("Crosshead")),
    "tender_sasi": (tender_frame, "TFrame", ON_SIDE("TFrame")),
    "tender_platform": (tender_deck, "TDeck", UPSIDE_DOWN("TDeck")),
    "tender_depo": (tender_tank, "TTank", UPSIDE_DOWN("TTank")),
    "tender_kapak": (tender_lid, "TLid", []),
    "vagon_boji": (bogie, "Bogie", ON_SIDE("Bogie")),
    "vagon_tek_aks_boji": (single_axle_truck, "Bogie", ON_SIDE("Bogie")),
    "lok_yan_depo_sol": (lambda: side_tank("TankL", 1), "TankL", UPSIDE_DOWN("TankL")),
    "lok_yan_depo_sag": (lambda: side_tank("TankR", -1), "TankR", UPSIDE_DOWN("TankR")),
    "vagon_platform": (coach_deck, "CDeck", UPSIDE_DOWN("CDeck")),
    "vagon_govde": (coach_body, "CBody", []),
    "vagon_cati": (coach_roof, "CRoof", ON_END("CRoof")),
    "lokomotif_montaj": (loco_assembly, None, None),
    "tender_montaj": (tender_assembly, None, None),
    "vagon_montaj": (coach_assembly, None, None),
    # Faz 4: 250 vagon ailesi ortak parçaları + Şarj 250
    "vagon_platform_250": (car_deck, "KDeck", UPSIDE_DOWN("KDeck")),
    "tampon_250": (car_buffer, "KBuffer", ON_END("KBuffer")),
    "kanca_250": (coupler_hook, "KHook", ON_SIDE("KHook")),
    "halka_250": (coupler_ring, "KRing", []),
    "kuplor_ayar_ayagi": (adapter_base, "AdapterBase", ON_SIDE("AdapterBase")),
    "kuplor_referans_kartus": (adapter_head, "AdapterHead", ON_END("AdapterHead")),
    "kuplor_yukseklik_mastari": (coupler_height_gauge, "CouplerGauge", []),
    "kuplor_adapter_montaj": (adapter_review, None, None),
    "sarj_platform": (sj_deck, "SjDeck", UPSIDE_DOWN("SjDeck")),
    "sarj_govde": (sj_body, "SjBody", []),
    "sarj_cati": (sj_roof, "SjRoof", ON_END("SjRoof")),
    "sarj_kol": (sj_arm, "SjArm", REAR_DOWN("SjArm")),
    "sarj_istasyon": (sj_station, "SjStation", ON_SIDE("SjStation")),
    "sarj250_montaj": (sarj_assembly, None, None),
    "sasi250_montaj": (car250_underframe, None, None),
    # Faz 4c: 250 vagon gövdeleri
    "yolcu_govde": (lambda: yolcu_body("Y5Body"), "Y5Body", []),
    "yolcu_cati": (lambda: ROOFS["yolcu"]("Y5Roof"), "Y5Roof", ON_END("Y5Roof")),
    "enerji_govde": (lambda: enerji_body("EnBody"), "EnBody", []),
    "enerji_cati": (lambda: ROOFS["enerji"]("EnRoof"), "EnRoof", ON_END("EnRoof")),
    "ses_govde": (lambda: ses_body("SsBody"), "SsBody", []),
    "ses_cati": (lambda: ROOFS["ses"]("SsRoof"), "SsRoof", ON_END("SsRoof")),
    "gozlem_govde": (lambda: gozlem_body("GzBody"), "GzBody", []),
    "gozlem_cati": (lambda: ROOFS["gozlem"]("GzRoof"), "GzRoof", ON_END("GzRoof")),
    "gozlem_kubbe": (lambda: gozlem_dome("GzDome"), "GzDome", UPSIDE_DOWN("GzDome")),
    "radar_kabin": (lambda: radar_body("RdBody"), "RdBody", []),
    "radar_cati": (lambda: ROOFS["radar"]("RdRoof"), "RdRoof", ON_END("RdRoof")),
    "radar_kaide": (lambda: radar_base("RdBase"), "RdBase", UPSIDE_DOWN("RdBase")),
    "radar_tabla": (lambda: radar_parts("RdTable"), "RdTable", []),
    "radar_direk": (lambda: radar_mast("RdMast"), "RdMast", []),
    "radar_anten": (lambda: radar_dish("RdDish"), "RdDish", UPSIDE_DOWN("RdDish")),
    "yolcu250_montaj": (lambda: car250_body_assembly("yolcu250_montaj"), None, None),
    "enerji250_montaj": (lambda: car250_body_assembly("enerji250_montaj"), None, None),
    "ses250_montaj": (lambda: car250_body_assembly("ses250_montaj"), None, None),
    "gozlem250_montaj": (lambda: car250_body_assembly("gozlem250_montaj"), None, None),
    "radar250_montaj": (lambda: car250_body_assembly("radar250_montaj"), None, None),
}


def _rot(v, axis, deg):
    """Eksen-açı dönüşü (Rodrigues), axis birim vektör."""
    a = math.radians(deg)
    k = axis
    cr = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]
    d = sum(k[i] * v[i] for i in range(3))
    return [v[i] * math.cos(a) + cr[i] * math.sin(a) + k[i] * d * (1 - math.cos(a)) for i in range(3)]


def bed_drop(part, body, orient):
    """Baskı yönündeki parçayı yatağa (z=0) oturt ve XY'de ortala (ölçüm kutusundan)."""
    d = json.loads((ROOT / "out" / f"{part}.measure.json").read_text())
    lo = [min(b["bbox"]["min"][i] for b in d["bodies"]) for i in range(3)]
    hi = [max(b["bbox"]["max"][i] for b in d["bodies"]) for i in range(3)]
    pts = [[(lo, hi)[(n >> i) & 1][i] for i in range(3)] for n in range(8)]
    for cmd in orient:
        prm = cmd["params"]
        if "axis" in prm and "angle" in prm:
            deg = float(str(prm["angle"]).replace("deg", "").strip())
            pts = [_rot(p, prm["axis"], deg) for p in pts]
    mn = [min(p[i] for p in pts) for i in range(3)]
    mx = [max(p[i] for p in pts) for i in range(3)]
    t = [-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]]
    bodies = [b["name"] for b in d["bodies"]]
    return [c("solid.move", bodies=bodies, translate=[f"{v:.4f} mm" for v in t])]


# İnceleme amaçlı (BASILMAZ) renkli montaj 3MF'leri: dünya koordinatında, ray hariç.
# Site 3B görüntüleyicisi için; parts_manifest.py bunları basılacak parça listesine almaz.
REVIEW_3MF = {"lokomotif_montaj": ("Track",), "tender_montaj": ("Track",),
              "vagon_montaj": ("Track",), "sarj250_montaj": ("Track", "SjStation"), "sasi250_montaj": ("Track",),
              "kuplor_adapter_montaj": (),
              **{f"{m}250_montaj": ("Track",) for m in ("yolcu", "enerji", "ses", "gozlem", "radar")}}


def export_review_3mf(part):
    d = json.loads((ROOT / "out" / f"{part}.measure.json").read_text())
    skip = REVIEW_3MF[part]
    bodies = [b["name"] for b in d["bodies"] if not b["name"].startswith(skip)]
    ps = ROOT / "scripts" / f"{part}.review3mf.json"
    ps.write_text(json.dumps({"commands": [c("file.export", path=win(ROOT / "out" / "3mf" / f"{part}.3mf"),
                                             format="3mf", bodies=bodies)]}, indent=1))
    r = subprocess.run([CLI, "run", win(ps), "--in", win(ROOT / "designs" / f"{part}.sc"), "--quiet"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit(f"{part}: inceleme 3MF dışa aktarımı başarısız")


# Tasarım yönünde (dünya koordinatı) ek 3MF: sitede hat önizlemesine yerleştirilen parçalar.
IN_PLACE_3MF = {"sarj_istasyon": "sarj_istasyon_yerinde"}


def export_in_place_3mf(part):
    out = IN_PLACE_3MF[part]
    ps = ROOT / "scripts" / f"{out}.json"
    ps.write_text(json.dumps({"commands": [c("file.export", path=win(ROOT / "out" / "3mf" / f"{out}.3mf"),
                                             format="3mf")]}, indent=1))
    r = subprocess.run([CLI, "run", win(ps), "--in", win(ROOT / "designs" / f"{part}.sc"), "--quiet"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit(f"{part}: yerinde 3MF dışa aktarımı başarısız")


def win(p: Path) -> str:
    """CLI Windows'ta (WSL'den) çalışıyorsa Windows yolu, değilse yerel yol."""
    if CLI.endswith(".exe") and shutil.which("wslpath"):
        return subprocess.check_output(["wslpath", "-w", str(p)], text=True).strip()
    return str(p)


def run(part):
    fn, body, orient = PARTS[part]
    cmds = params_cmds() + fn()
    for d in ("scripts", "designs", "out/step", "out/stl", "out/3mf", "renders"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)
    script = ROOT / "scripts" / f"{part}.json"
    script.write_text(json.dumps({"commands": cmds}, indent=1, ensure_ascii=False))
    args = [CLI, "run", win(script), "--save", win(ROOT / "designs" / f"{part}.sc"),
            "--out", win(ROOT / "out" / "step" / f"{part}.step"),
            "--json-out", win(ROOT / "out" / f"{part}.measure.json")]
    if orient is not None and not orient:
        args += ["--out", win(ROOT / "out" / "stl" / f"{part}.stl"),
                 "--out", win(ROOT / "out" / "3mf" / f"{part}.3mf")]
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-3000:], r.stderr[-3000:])
        raise SystemExit(f"{part}: başarısız")
    if orient is not None:
        orient = orient + bed_drop(part, body, orient)
    if orient:
        ps = ROOT / "scripts" / f"{part}.print.json"
        ps.write_text(json.dumps({"commands": orient}, indent=1))
        r = subprocess.run([CLI, "run", win(ps), "--in", win(ROOT / "designs" / f"{part}.sc"),
                            "--out", win(ROOT / "out" / "stl" / f"{part}.stl"),
                            "--out", win(ROOT / "out" / "3mf" / f"{part}.3mf"), "--quiet"],
                           capture_output=True, text=True)
        if r.returncode != 0:
            print(r.stdout[-3000:], r.stderr[-3000:])
            raise SystemExit(f"{part}: baskı yönü başarısız")
    if part in REVIEW_3MF:
        export_review_3mf(part)
    if part in IN_PLACE_3MF:
        export_in_place_3mf(part)
    subprocess.run([CLI, "snapshot", "--in", win(ROOT / "designs" / f"{part}.sc"),
                    "--out", win(ROOT / "renders" / f"{part}.png"), "--view", "iso",
                    "--width", "1200", "--height", "700"], capture_output=True, text=True)
    print(f"{part}: tamam")


if __name__ == "__main__":
    for p in (sys.argv[1:] or list(PARTS)):
        run(p)
