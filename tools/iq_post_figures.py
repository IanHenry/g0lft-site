"""Draw the figures for the post "What your SDR sees: I and Q in pictures".

Every figure here is a drawing or a simulation, made for the post. None is an
off-air capture: those are in the broadcast FM and repeater posts.

    python tools/iq_post_figures.py

writes SVG files into thinking-posts/2025-12-19-sdr_theory/images/.
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Arc, FancyArrowPatch

OUT = Path(__file__).resolve().parent.parent / "thinking-posts" / "2025-12-19-sdr_theory" / "images"

INK = "#0f2e4f"
SOFT = "#46617c"
RULE = "#c9d5de"
I_COL = "#1f74bd"   # the I shadow, and anything on the I axis
Q_COL = "#c8590a"   # the Q shadow
DOT = "#1f74bd"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 11,
    "text.color": INK,
    "axes.edgecolor": RULE,
    "svg.fonttype": "path",
    "figure.facecolor": "white",
})

TURN = np.linspace(0, 2 * np.pi, 400)


def plane(ax, lim=1.35, labels=True):
    """An empty IQ plane: two axes through the origin, square, no ticks."""
    ax.set_aspect("equal")
    ax.set_xlim(-lim, lim)
    ax.set_ylim(-lim, lim)
    ax.axhline(0, color=RULE, lw=1)
    ax.axvline(0, color=RULE, lw=1)
    ax.set_xticks([])
    ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)
    if labels:
        ax.text(lim * 0.97, -lim * 0.04, "I", ha="right", va="top", color=SOFT, fontsize=11, fontweight="bold")
        ax.text(lim * 0.04, lim * 0.97, "Q", ha="left", va="top", color=SOFT, fontsize=11, fontweight="bold")


def arrow(ax, angle, colour=INK, r=1.0):
    ax.add_patch(FancyArrowPatch((0, 0), (r * np.cos(angle), r * np.sin(angle)),
                                 arrowstyle="-|>", mutation_scale=16, lw=2.2, color=colour, zorder=5))


def spin(ax, anticlockwise=True, r=1.18, colour=SOFT):
    """A curved arrow outside the circle showing which way it turns."""
    a0, a1 = (20, 70) if anticlockwise else (70, 20)
    t0, t1 = np.radians(a0), np.radians(a1)
    ax.add_patch(FancyArrowPatch((r * np.cos(t0), r * np.sin(t0)), (r * np.cos(t1), r * np.sin(t1)),
                                 connectionstyle="arc3,rad=%s" % (0.25 if anticlockwise else -0.25),
                                 arrowstyle="-|>", mutation_scale=13, lw=1.6, color=colour))


def trace(ax, y, colour, label=None, mark=None):
    t = np.linspace(0, 2, len(y))
    ax.plot(t, y, color=colour, lw=2.2)
    ax.axhline(0, color=RULE, lw=1)
    ax.set_xlim(0, 2)
    ax.set_ylim(-1.35, 1.35)
    ax.set_xticks([])
    ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)
    if label:
        ax.text(0.0, 1.28, label, ha="left", va="top", color=colour, fontsize=11, fontweight="bold")
    if mark is not None:
        ax.plot([mark[0]], [mark[1]], "o", color=colour, ms=7, zorder=6)
    ax.text(2.0, -1.3, "time", ha="right", va="bottom", color=SOFT, fontsize=10)


def save(fig, name):
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / name, format="svg", bbox_inches="tight", pad_inches=0.08, dpi=220)
    plt.close(fig)
    print("wrote", name)


# ---- 1. a wave is the shadow of something rotating ----
def fig_shadow():
    ang = np.radians(52)
    fig, (a, b) = plt.subplots(1, 2, figsize=(8.4, 3.3), gridspec_kw={"width_ratios": [1, 1.5]})
    plane(a, labels=False)
    a.plot(np.cos(TURN), np.sin(TURN), color=RULE, lw=1.4)
    arrow(a, ang)
    spin(a)
    a.plot([np.cos(ang), np.cos(ang)], [np.sin(ang), 0], color=I_COL, lw=1.3, ls=(0, (3, 3)))
    a.plot([np.cos(ang)], [0], "o", color=I_COL, ms=8, zorder=6)
    a.text(np.cos(ang), -0.13, "its shadow", ha="center", va="top", color=I_COL, fontsize=10.5)
    a.set_title("an arrow, turning", fontsize=11.5, color=INK, pad=6)
    turns = np.linspace(0, 4 * np.pi, 600)
    trace(b, np.cos(turns), I_COL, mark=(ang / (2 * np.pi), np.cos(ang)))
    b.set_title("where the shadow falls, as time passes", fontsize=11.5, color=INK, pad=6)
    save(fig, "shadow.svg")


# ---- 2. one shadow cannot tell you which way it turns ----
def fig_ambiguity():
    ang = np.radians(52)
    fig, axes = plt.subplots(1, 3, figsize=(9.6, 3.1), gridspec_kw={"width_ratios": [1, 1, 1.5]})
    for ax, way, a in ((axes[0], True, ang), (axes[1], False, -ang)):
        plane(ax, labels=False)
        ax.plot(np.cos(TURN), np.sin(TURN), color=RULE, lw=1.4)
        arrow(ax, a)
        if way:
            spin(ax, True)
        else:
            t0, t1 = np.radians(-20), np.radians(-70)
            ax.add_patch(FancyArrowPatch((1.18 * np.cos(t0), 1.18 * np.sin(t0)), (1.18 * np.cos(t1), 1.18 * np.sin(t1)),
                                         connectionstyle="arc3,rad=-0.25", arrowstyle="-|>", mutation_scale=13, lw=1.6, color=SOFT))
        ax.plot([np.cos(a), np.cos(a)], [np.sin(a), 0], color=I_COL, lw=1.3, ls=(0, (3, 3)))
        ax.plot([np.cos(a)], [0], "o", color=I_COL, ms=8, zorder=6)
        ax.set_title("anticlockwise" if way else "clockwise", fontsize=11.5, color=INK, pad=6)
    turns = np.linspace(0, 4 * np.pi, 600)
    trace(axes[2], np.cos(turns), I_COL)
    axes[2].set_title("the same shadow from both", fontsize=11.5, color=INK, pad=6)
    save(fig, "ambiguity.svg")


# ---- 3. a second shadow, ninety degrees round, settles it ----
def fig_second_shadow():
    ang = np.radians(52)
    turns = np.linspace(0, 4 * np.pi, 600)
    fig = plt.figure(figsize=(9.6, 4.6))
    gs = fig.add_gridspec(2, 3, width_ratios=[1.15, 1.5, 1.5], hspace=0.45, wspace=0.12)
    a = fig.add_subplot(gs[:, 0])
    plane(a)
    a.plot(np.cos(TURN), np.sin(TURN), color=RULE, lw=1.4)
    arrow(a, ang)
    a.plot([np.cos(ang), np.cos(ang)], [np.sin(ang), 0], color=I_COL, lw=1.3, ls=(0, (3, 3)))
    a.plot([np.cos(ang), 0], [np.sin(ang), np.sin(ang)], color=Q_COL, lw=1.3, ls=(0, (3, 3)))
    a.plot([np.cos(ang)], [0], "o", color=I_COL, ms=8, zorder=6)
    a.plot([0], [np.sin(ang)], "o", color=Q_COL, ms=8, zorder=6)
    a.set_title("two shadows of one arrow", fontsize=11.5, color=INK, pad=6)
    for row, (name, sign) in enumerate((("anticlockwise", 1), ("clockwise", -1))):
        b = fig.add_subplot(gs[row, 1])
        trace(b, np.cos(turns), I_COL, label="I")
        b.set_title(name, fontsize=11, color=INK, pad=4, loc="left")
        c = fig.add_subplot(gs[row, 2])
        trace(c, sign * np.sin(turns), Q_COL, label="Q")
    save(fig, "second-shadow.svg")


# ---- 4. reading an IQ plot ----
def fig_reading():
    ang = np.radians(38)
    r = 0.95
    fig, ax = plt.subplots(figsize=(4.6, 4.4))
    plane(ax, lim=1.4)
    x, y = r * np.cos(ang), r * np.sin(ang)
    ax.plot([0, x], [0, y], color=INK, lw=2)
    ax.plot([x], [y], "o", color=DOT, ms=10, zorder=6)
    ax.text(x * 0.42 - 0.07, y * 0.42 + 0.12, "amplitude", rotation=38, ha="center", va="center", color=INK, fontsize=11)
    ax.add_patch(Arc((0, 0), 0.62, 0.62, theta1=0, theta2=38, color=SOFT, lw=1.6))
    ax.text(0.42, 0.10, "phase", ha="left", va="center", color=SOFT, fontsize=11)
    t0, t1 = ang + 0.18, ang + 0.95
    ax.add_patch(FancyArrowPatch((1.18 * np.cos(t0), 1.18 * np.sin(t0)), (1.18 * np.cos(t1), 1.18 * np.sin(t1)),
                                 connectionstyle="arc3,rad=0.28", arrowstyle="-|>", mutation_scale=14, lw=1.8, color=Q_COL))
    ax.text(-0.16, 1.34, "frequency:\nhow fast it turns", ha="right", va="top", color=Q_COL, fontsize=10.5)
    save(fig, "reading.svg")


# ---- 5. the four pictures everything else is built from ----
def fig_vocabulary():
    rng = np.random.default_rng(7)
    n = 900
    noise = lambda s, k=n: (rng.normal(0, s, k) + 1j * rng.normal(0, s, k))
    fig, axes = plt.subplots(1, 4, figsize=(10.4, 2.95))
    panels = []
    panels.append(("no signal", noise(0.16)))
    panels.append(("carrier, tuned exactly", 0.9 + noise(0.045)))
    k = np.arange(n)
    panels.append(("carrier, tuned slightly off", 0.9 * np.exp(1j * 2 * np.pi * k / n * 0.92) + noise(0.035)))
    key = (np.sin(2 * np.pi * k / 150) > -0.2)
    panels.append(("CW: key down, key up", np.where(key, 0.9, 0) + noise(0.06)))
    for ax, (title, z) in zip(axes, panels):
        plane(ax)
        ax.plot(z.real, z.imag, ".", color=DOT, ms=2.6, alpha=0.55, rasterized=True)   # dots as an image, text as vector
        ax.set_title(title, fontsize=10.5, color=INK, pad=6)
    fig.subplots_adjust(wspace=0.08)
    save(fig, "vocabulary.svg")


# ---- 6. every mode has a shape ----
def fig_shapes():
    rng = np.random.default_rng(11)
    n = 1400
    noise = lambda s, k=n: (rng.normal(0, s, k) + 1j * rng.normal(0, s, k))
    k = np.arange(n)

    # FM: constant amplitude, the angle wanders with the audio
    audio = np.cumsum(rng.normal(0, 1, n))
    audio = np.convolve(audio, np.ones(25) / 25, mode="same")
    fm = 0.92 * np.exp(1j * (np.cumsum(audio) * 0.012)) + noise(0.03)

    # AM: the angle is fixed, the length follows the audio
    tone = 0.55 * np.sin(2 * np.pi * k / 90) + 0.2 * np.sin(2 * np.pi * k / 37)
    am = (0.62 * (1 + tone)) * np.exp(1j * np.radians(22)) + noise(0.025)

    # SSB voice: many audio components at once, with a speech-like envelope
    spec = np.zeros(4096, dtype=complex)
    spec[30:300] = rng.normal(0, 1, 270) + 1j * rng.normal(0, 1, 270)   # one sideband only
    voice = np.fft.ifft(spec)[:n]
    env = 0.25 + np.abs(np.convolve(rng.normal(0, 1, n), np.ones(120) / 120, mode="same")) * 9
    ssb = voice / np.abs(voice).max() * env
    ssb = ssb / np.percentile(np.abs(ssb), 99) * 1.05 + noise(0.02)

    def symbols(points, s):
        return rng.choice(points, n) + noise(s)

    bpsk = symbols(np.array([1, -1]) * 0.9, 0.09)
    qpsk = symbols(np.array([1 + 1j, 1 - 1j, -1 + 1j, -1 - 1j]) * 0.66, 0.09)
    grid = np.array([x + 1j * y for x in (-3, -1, 1, 3) for y in (-3, -1, 1, 3)]) * 0.31
    qam = symbols(grid, 0.055)

    panels = [("FM: a ring", fm), ("AM: a line that breathes", am), ("SSB voice: a cloud", ssb),
              ("BPSK: two points", bpsk), ("QPSK: four", qpsk), ("16-QAM: a grid", qam)]
    fig, axes = plt.subplots(2, 3, figsize=(8.6, 5.9))
    for ax, (title, z) in zip(axes.ravel(), panels):
        plane(ax)
        ax.plot(z.real, z.imag, ".", color=DOT, ms=2.4, alpha=0.5, rasterized=True)
        ax.set_title(title, fontsize=10.5, color=INK, pad=6)
    fig.subplots_adjust(wspace=0.08, hspace=0.22)
    save(fig, "shapes.svg")


# ---- 7. many carriers at once ----
def fig_many_carriers():
    """Sixty-four QPSK carriers added together, and one of them picked back out."""
    rng = np.random.default_rng(23)
    n_carriers, n_symbols = 64, 220
    points = np.array([1 + 1j, 1 - 1j, -1 + 1j, -1 - 1j]) / np.sqrt(2)
    sent = rng.choice(points, (n_symbols, n_carriers))
    # each row is one symbol period: an inverse FFT adds the carriers together
    air = np.fft.ifft(sent, axis=1) * np.sqrt(n_carriers)
    air = air + (rng.normal(0, 0.06, air.shape) + 1j * rng.normal(0, 0.06, air.shape))
    # the receiver's FFT separates them again; look at just one carrier
    back = np.fft.fft(air, axis=1) / np.sqrt(n_carriers)
    one = back[:, 17]

    raw = air.ravel()[:2600]
    fig, (a, b) = plt.subplots(1, 2, figsize=(7.2, 3.6))
    plane(a, lim=2.6)
    a.plot(raw.real, raw.imag, ".", color=DOT, ms=2.4, alpha=0.45, rasterized=True)
    a.set_title("all 64 carriers together", fontsize=10.5, color=INK, pad=6)
    plane(b, lim=1.35)
    b.plot(one.real, one.imag, ".", color=DOT, ms=3.2, alpha=0.6, rasterized=True)
    b.set_title("one carrier, picked back out", fontsize=10.5, color=INK, pad=6)
    fig.subplots_adjust(wspace=0.12)
    save(fig, "many-carriers.svg")


if __name__ == "__main__":
    fig_many_carriers()
    fig_shadow()
    fig_ambiguity()
    fig_second_shadow()
    fig_reading()
    fig_vocabulary()
    fig_shapes()
