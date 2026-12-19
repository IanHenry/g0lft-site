"""Modelled pictures for apps/radio-sky: a meteor echo, the Sun crossing a dish's beam, and a Jupiter storm.

    python tools/radio_sky_pictures.py apps/radio-sky

They are drawn from simple sums, with made-up timings, to show what to look for. Each says "Modelled" on the picture.
Replace them with recordings when there are some.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LinearSegmentedColormap

OUT = Path(sys.argv[1])
BG, INK, DIM, CURVE, AMBER = "#0a1833", "#e6eefc", "#a3b8d8", "#39a9d0", "#ffb547"
GLOW = LinearSegmentedColormap.from_list("glow", ["#0a1833", "#123a66", "#267caa", "#8fe3f5", "#ffffff"])
plt.rcParams.update({"font.family": "Bahnschrift", "font.size": 15, "axes.unicode_minus": False, "text.color": INK, "axes.labelcolor": DIM,
                     "xtick.color": DIM, "ytick.color": DIM, "axes.edgecolor": "#35588f", "figure.facecolor": BG, "axes.facecolor": BG})
BOX = {"facecolor": BG, "edgecolor": "none", "pad": 4, "alpha": .85}
rng = np.random.default_rng(1420)


def frame(xlabel, ylabel):
    fig, ax = plt.subplots(figsize=(9.6, 5.4), dpi=100)
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    return fig, ax


def save(fig, name):
    fig.text(0.985, 0.965, "Modelled", ha="right", va="top", color=AMBER, fontsize=15)
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(OUT / name, pil_kwargs={"quality": 88})
    plt.close(fig)


def smooth(a, n):
    k = np.hanning(n + 2)[1:-1]
    return np.apply_along_axis(lambda r: np.convolve(r, k / k.sum(), "same"), 1, a)


def meteors():
    """Waterfall: time across, offset up. A quick sliding head echo, then the trail ringing and fading."""
    t, f = np.linspace(0, 30, 600), np.linspace(-300, 300, 240)
    T, F = np.meshgrid(t, f)
    p = rng.exponential(1.0, T.shape)
    for t0, strength, fade, drift in ((4, 9, .35, 0), (11.5, 40, 3.2, 7), (21, 14, .6, 0), (26.2, 8, .25, 0)):
        on = (T > t0) * np.exp(-np.clip(T - t0, 0, None) / fade)
        p += strength * on * np.exp(-((F - drift * np.sin((T - t0) * 1.3)) / 9) ** 2) * rng.exponential(1, T.shape)
        head = np.clip(1 - np.abs(T - (t0 - .25)) / .3, 0, 1)
        p += strength * .35 * head * np.exp(-((F - (t0 - T) * 520) / 16) ** 2)
    fig, ax = frame("seconds", "Hz from the beacon's frequency")
    ax.imshow(smooth(10 * np.log10(p), 3), aspect="auto", origin="lower", extent=(0, 30, -300, 300), cmap=GLOW, vmin=-4, vmax=17)
    ax.annotate("a bright one, ringing\nfor several seconds", (13.5, 25), (15.5, 170), color=INK, arrowprops={"arrowstyle": "-", "color": DIM})
    ax.annotate("a short ping", (4.1, 20), (1.2, 200), color=INK, arrowprops={"arrowstyle": "-", "color": DIM})
    save(fig, "meteors.jpg")


def sun():
    """Total power as the Sun drifts through a still dish: the beam's own shape, with noise."""
    m = np.linspace(-30, 30, 900)
    deg = m / 4 * np.cos(np.radians(20))                  # the sky turns a degree every four minutes
    beam = 2.4                                            # an 80 cm dish at 11 GHz
    y = np.exp(-2.7726 * (deg / beam) ** 2) + 0.012 * np.exp(-2.7726 * ((np.abs(deg) - 3.6) / 1.3) ** 2)
    y += rng.normal(0, .008, m.size)
    fig, ax = frame("minutes from the middle", "strength")
    ax.fill_between(m, 0, y, color=CURVE, alpha=.16)
    ax.plot(m, y, color=CURVE, lw=2)
    ax.set_xlim(-30, 30)
    ax.set_ylim(-.05, 1.2)
    ax.set_yticks([0, 1], ["empty sky", "Sun in\nthe beam"])
    ax.annotate("width of your dish's beam", (4.9, .5), (12, .72), color=INK, arrowprops={"arrowstyle": "-", "color": DIM})
    save(fig, "sun.jpg")


def jupiter():
    """Spectrum over time: groups of broad, wandering bursts, with steady shortwave stations as level lines."""
    t, f = np.linspace(0, 60, 900), np.linspace(18, 24, 300)
    T, F = np.meshgrid(t, f)
    p = rng.exponential(1.0, T.shape)
    for k in range(26):
        t0 = rng.choice([14, 30, 43]) + rng.normal(0, 4.2)
        mid, wide, long, s = rng.normal(20.6, .5), rng.uniform(.9, 1.8), rng.uniform(.25, .9), rng.uniform(3, 13)
        p += s * np.exp(-((T - t0 - (F - mid) * .12) / long) ** 2 - ((F - mid) / wide) ** 2) * rng.exponential(1, T.shape)
    for f0, s in ((18.9, 10), (21.5, 16), (21.64, 9), (22.6, 6)):
        p += s * np.exp(-((F - f0) / .02) ** 2) * (1 + .3 * np.sin(T * .7 + f0))
    fig, ax = frame("seconds", "MHz")
    ax.imshow(smooth(10 * np.log10(p), 5), aspect="auto", origin="lower", extent=(0, 60, 18, 24), cmap=GLOW, vmin=-3, vmax=13)
    ax.annotate("Jupiter: broad bursts,\na second or so each", (30, 20.9), (2, 22.95), color=INK, arrowprops={"arrowstyle": "-", "color": INK}, bbox=BOX)
    ax.annotate("shortwave stations:\nnarrow and steady", (55.5, 21.5), (42.5, 23.0), color=INK, arrowprops={"arrowstyle": "-", "color": INK}, bbox=BOX)
    save(fig, "jupiter.jpg")


meteors()
sun()
jupiter()
print("written", *(f"{p.name} {p.stat().st_size // 1024} KB" for p in sorted(OUT.glob("*.jpg"))))
