"""Makes the tavern's dice sounds from numbers alone: no recording is used.

    python3 tools/make-sounds.py

writes, next to the mod's hooks:
  sounds/d20-roll-1.wav .. d20-roll-3.wav  a resin d20 dropped on a wooden table,
                                           bouncing, rolling over its facets, settling
  sounds/nat20.wav                         a bright chime for a natural 20
  sounds/nat1.wav                          a dull falling knell for a natural 1

Each roll lasts about as long as the die's tumble on screen (1 s, the number
showing at 0.8 s). Mono 16-bit PCM at 44.1 kHz, small enough for any surface.
"""

import math
import os
import random
import struct
import wave

RATE = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sounds')


def blank(seconds):
    return [0.0] * int(seconds * RATE)


def add_mode(buf, start, freq, amp, tau, phase=0.0, glide=0.0):
    """A damped sine starting at `start` seconds; `glide` bends its pitch by
    that fraction over its life."""
    i0 = int(start * RATE)
    n = min(len(buf) - i0, int(tau * 7 * RATE))
    w = 2 * math.pi / RATE
    ph = phase
    for k in range(n):
        t = k / RATE
        f = freq * (1 + glide * min(1.0, t / (tau * 4)))
        ph += w * f
        buf[i0 + k] += amp * math.exp(-t / tau) * math.sin(ph)


def add_click(buf, start, amp, rng, length=0.003, tau=0.0006):
    """The hard contact: a few milliseconds of high-passed noise."""
    i0 = int(start * RATE)
    n = min(len(buf) - i0, int(length * RATE))
    prev = 0.0
    for k in range(n):
        x = rng.uniform(-1, 1)
        buf[i0 + k] += amp * math.exp(-(k / RATE) / tau) * (x - prev)
        prev = x


def add_thud(buf, start, amp, rng, tau=0.03):
    """Low-passed noise: the table taking the weight."""
    i0 = int(start * RATE)
    n = min(len(buf) - i0, int(tau * 6 * RATE))
    y = 0.0
    for k in range(n):
        y += 0.06 * (rng.uniform(-1, 1) - y)
        buf[i0 + k] += amp * 6 * math.exp(-(k / RATE) / tau) * y


def impact(buf, t, amp, rng, table=True):
    """One facet of the die striking the table."""
    add_click(buf, t, 0.55 * amp, rng)
    # The die's own ring: a small hard solid rings high and briefly.
    for base, a, tau in ((2900, 1.0, 0.018), (4700, 0.55, 0.010), (6900, 0.32, 0.006)):
        add_mode(buf, t, base * rng.uniform(0.9, 1.1), 0.34 * amp * a, tau, rng.uniform(0, 6.28))
    if table:
        # The wooden table answering: a short low knock.
        add_mode(buf, t, 210 * rng.uniform(0.92, 1.08), 0.36 * amp, 0.035, rng.uniform(0, 6.28))
        add_mode(buf, t, 96 * rng.uniform(0.95, 1.05), 0.22 * amp, 0.05, rng.uniform(0, 6.28))
        add_thud(buf, t, 0.25 * amp, rng)


def room(buf, taps=((0.023, 0.17), (0.037, 0.12), (0.053, 0.09), (0.071, 0.06), (0.097, 0.04))):
    """A small timber room: a few soft, darkened echoes."""
    out = buf[:]
    for delay, gain in taps:
        d = int(delay * RATE)
        y = 0.0
        for i in range(len(buf) - d):
            y += 0.35 * (buf[i] - y)
            out[i + d] += gain * y
    return out


def finish(buf, peak, fade=0.08):
    top = max(abs(x) for x in buf) or 1.0
    scale = peak / top
    n = len(buf)
    f = int(fade * RATE)
    for i in range(n):
        g = scale
        if i > n - f:
            g *= (n - i) / f
        buf[i] *= g
    return buf


def write(name, buf):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32767)) for x in buf))
    print(f'{path}: {len(buf) / RATE:.2f} s')


def roll(seed):
    rng = random.Random(seed)
    buf = blank(1.1)

    # The drop and its bounces: each lower and sooner than the last. A d20
    # often lands on two facets at once, so some bounces strike twice.
    t, gap, amp = 0.012, rng.uniform(0.12, 0.15), 1.0
    for _ in range(4):
        impact(buf, t, amp, rng)
        if rng.random() < 0.6:
            impact(buf, t + rng.uniform(0.008, 0.02), amp * rng.uniform(0.3, 0.5), rng, table=False)
        t += gap
        gap *= rng.uniform(0.66, 0.76)
        amp *= rng.uniform(0.6, 0.72)

    # Rolling over its facets, slowing down.
    tick, step = max(amp, 0.3), rng.uniform(0.024, 0.03)
    while t < 0.76:
        impact(buf, t, tick * rng.uniform(0.7, 1.0), rng, table=rng.random() < 0.4)
        t += step
        step *= rng.uniform(1.05, 1.12)
        tick *= 0.94

    # It settles on a face as the number appears, and wobbles once.
    impact(buf, 0.79, 0.34, rng)
    impact(buf, 0.79 + rng.uniform(0.025, 0.035), 0.09, rng, table=False)
    impact(buf, 0.79 + rng.uniform(0.05, 0.065), 0.04, rng, table=False)

    return finish(room(buf), 0.62)


def bell(buf, start, freq, amp, tau, rng):
    # Partials of a small bell, not quite in tune with each other.
    for ratio, a, decay in ((1.0, 1.0, 1.0), (2.0, 0.45, 0.7), (2.76, 0.3, 0.5), (5.4, 0.14, 0.25), (8.93, 0.06, 0.15)):
        add_mode(buf, start, freq * ratio, amp * a, tau * decay, rng.uniform(0, 6.28))


def nat20():
    rng = random.Random(20)
    buf = blank(1.7)
    # A rising D major run, then sparkle.
    for i, f in enumerate((587.33, 739.99, 880.0, 1174.66)):
        bell(buf, 0.01 + i * 0.075, f, 0.22 if i < 3 else 0.3, 0.55, rng)
    for _ in range(14):
        add_mode(buf, rng.uniform(0.25, 0.75), rng.uniform(3000, 6500), 0.05, rng.uniform(0.02, 0.05), rng.uniform(0, 6.28))
    return finish(room(buf), 0.5, fade=0.25)


def nat1():
    rng = random.Random(1)
    buf = blank(1.3)
    add_thud(buf, 0.0, 0.5, rng, tau=0.05)
    # Two low knells, each falling in pitch, the second lower and duller.
    for start, f, amp in ((0.0, 146.83, 0.5), (0.32, 110.0, 0.55)):
        for ratio, a, tau in ((1.0, 1.0, 0.32), (2.0, 0.35, 0.18), (3.0, 0.15, 0.1)):
            add_mode(buf, start, f * ratio, amp * a, tau, rng.uniform(0, 6.28), glide=-0.12)
    return finish(room(buf), 0.55, fade=0.3)


if __name__ == '__main__':
    for seed in (1, 2, 3):
        write(f'd20-roll-{seed}.wav', roll(seed * 7919))
    write('nat20.wav', nat20())
    write('nat1.wav', nat1())
