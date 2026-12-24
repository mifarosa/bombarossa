#!/usr/bin/env python3
"""Synthesizes the game's sound effects. Original sounds, no samples, no licensing issues.

Usage: python3 tools/generate-sfx.py [output_dir]
Defaults to apps/mobile/assets/sfx. Output is 22.05 kHz mono 16-bit WAV.
"""
import sys
import wave
from pathlib import Path

import numpy as np

SR = 22050
rng = np.random.default_rng(1234)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def env_exp(t, decay):
    return np.exp(-t * decay)


def fade(x, ms=4):
    n = int(SR * ms / 1000)
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def lowpass(x, cutoff):
    """One-pole low-pass; cutoff may be an array (Hz) to sweep over time."""
    cutoff = np.broadcast_to(cutoff, x.shape)
    a = 1 - np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def sweep(f0, f1, t, curve=1.0):
    """Sine whose frequency glides from f0 to f1 over the length of t."""
    k = (t / t[-1]) ** curve
    freq = f0 + (f1 - f0) * k
    return np.sin(2 * np.pi * np.cumsum(freq) / SR)


def tone(freq, dur, decay=8.0, harmonics=((1, 1.0), (2, 0.25), (3, 0.1))):
    t = t_axis(dur)
    x = sum(a * np.sin(2 * np.pi * freq * h * t) for h, a in harmonics)
    return fade(x * env_exp(t, decay))


def normalize(x, peak=0.8):
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def save(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def place():
    t = t_axis(0.16)
    thump = sweep(220, 70, t, 0.6) * env_exp(t, 22)
    click = lowpass(rng.standard_normal(len(t)), 3500) * env_exp(t, 120) * 0.5
    return normalize(fade(thump + click))


def explosion():
    t = t_axis(0.9)
    noise = rng.standard_normal(len(t))
    cutoff = 5000 * np.exp(-t * 5) + 200
    rumble = lowpass(noise, cutoff) * env_exp(t, 3.2)
    boom = sweep(110, 35, t, 0.5) * env_exp(t, 4.5) * 1.2
    crack = lowpass(noise, 8000) * env_exp(t, 40) * 0.8
    return normalize(fade(rumble * 1.6 + boom + crack), 0.9)


def pickup():
    a = tone(660, 0.09, 14)
    b = tone(990, 0.16, 10)
    return normalize(np.concatenate([a, b]), 0.7)


def death():
    t = t_axis(0.6)
    vib = 1 + 0.03 * np.sin(2 * np.pi * 9 * t)
    s = sweep(520, 110, t, 0.8) * vib * env_exp(t, 3.5)
    buzz = np.sign(sweep(260, 55, t, 0.8)) * 0.25 * env_exp(t, 5)
    return normalize(fade(s + buzz), 0.75)


def win():
    notes = [523.25, 659.25, 783.99, 1046.5]
    parts = [tone(f, 0.14, 7) for f in notes[:-1]] + [tone(notes[-1], 0.5, 3.5)]
    return normalize(np.concatenate(parts), 0.75)


def lose():
    notes = [392.0, 329.63, 261.63]
    parts = [tone(f, 0.18, 6) for f in notes[:-1]] + [tone(notes[-1], 0.55, 3.0)]
    return normalize(np.concatenate(parts), 0.7)


def click():
    t = t_axis(0.05)
    return normalize(fade(sweep(900, 600, t) * env_exp(t, 70), 2), 0.5)


def enemy():
    t = t_axis(0.22)
    return normalize(fade(sweep(300, 900, t, 1.6) * env_exp(t, 9) + lowpass(rng.standard_normal(len(t)), 2500) * env_exp(t, 30) * 0.4), 0.7)


def exit_open():
    parts = [tone(f, 0.1, 9) for f in (587.33, 880.0, 1174.66)] + [tone(1567.98, 0.45, 4)]
    return normalize(np.concatenate(parts), 0.7)


def alarm():
    parts = [tone(f, 0.16, 4, ((1, 1.0), (3, 0.35))) for f in (740, 554, 740, 554)]
    return normalize(np.concatenate(parts), 0.7)


def wall():
    t = t_axis(0.2)
    return normalize(fade(sweep(140, 45, t, 0.5) * env_exp(t, 18) + lowpass(rng.standard_normal(len(t)), 900) * env_exp(t, 25)), 0.8)


def star():
    return normalize(np.concatenate([tone(1046.5, 0.07, 10), tone(1567.98, 0.3, 7)]), 0.6)


def boing():
    t = t_axis(0.35)
    f = 260 + 190 * np.abs(np.sin(2 * np.pi * 5.5 * t)) * np.exp(-t * 4)
    return normalize(fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(t, 6)), 0.7)


def giggle():
    parts = [tone(f, 0.075, 16, ((1, 1.0), (2, 0.5), (4, 0.15))) for f in (620, 760, 640, 800, 900)]
    return normalize(np.concatenate(parts), 0.55)


def reward():
    parts = [tone(f, 0.11, 6) for f in (523.25, 698.46, 880.0, 698.46, 880.0)] + [tone(1174.66, 0.6, 3.5)]
    return normalize(np.concatenate(parts), 0.7)


def peep():
    t = t_axis(0.09)
    chirp = fade(sweep(1500, 2300, t) * env_exp(t, 12))
    return normalize(np.concatenate([chirp, np.zeros(int(SR * 0.04)), chirp]), 0.5)


def thud():
    t = t_axis(0.5)
    return normalize(fade(sweep(95, 32, t, 0.5) * env_exp(t, 7) + lowpass(rng.standard_normal(len(t)), 500) * env_exp(t, 12)), 0.95)


def snip():
    # a piece of fuse fizzling out
    t = t_axis(0.45)
    fizz = np.diff(rng.standard_normal(len(t) + 1)) * env_exp(t, 9) * 0.4
    return normalize(fade(sweep(900, 260, t, 0.7) * env_exp(t, 8) + fizz), 0.7)


def note(i):
    # The ten letter tiles in the menu: two octaves of a scale where any order sounds fine.
    steps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    return lambda: normalize(marimba(392.0 * 2 ** (steps[i] / 12), 0.45), 0.6)


def marimba(freq, dur):
    t = t_axis(dur)
    x = np.sin(2 * np.pi * freq * t) * env_exp(t, 9) + 0.35 * np.sin(2 * np.pi * freq * 3.9 * t) * env_exp(t, 28)
    return fade(x, 3)


def loop(bpm, bars, melody, bass, shaker):
    """Mixes parts into a seamless loop: note tails that run past the end wrap around to the start.

    melody/bass: one string per bar, eight eighth-notes each; a digit is a scale step, '-' a rest.
    """
    eighth = 60 / bpm / 2
    total = int(SR * eighth * 8 * bars)
    out = np.zeros(total)
    scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16]

    def add(at, x, gain):
        i = (int(at * SR) + np.arange(len(x))) % total
        np.add.at(out, i, x * gain)

    for part, root, dur, gain in ((melody, 523.25, 0.5, 0.5), (bass, 130.81, 0.6, 0.55)):
        for b, bar in enumerate(part):
            for k, ch in enumerate(bar):
                if ch != '-':
                    add((b * 8 + k) * eighth, marimba(root * 2 ** (scale[int(ch)] / 12), dur), gain)
    for k in range(bars * 8):
        if shaker[k % 8] == 'x':
            t = t_axis(0.06)
            add(k * eighth, fade(np.diff(rng.standard_normal(len(t) + 1)) * env_exp(t, 70), 2), 0.05)
    return normalize(out, 0.55)


def music_menu():
    return loop(
        100, 8,
        ['4-2-0-2-', '4-4-5---', '3-5-7-5-', '4---2---', '0-2-4-7-', '5-3-5---', '4-2-1-2-', '0---0---'],
        ['0---4---', '0---4---', '3---5---', '0---4---', '0---4---', '3---5---', '4---4---', '0---0---'],
        '--x---x-',
    )


def music_play():
    return loop(
        126, 8,
        ['0-24-2-4', '5-4-2---', '1-35-3-5', '4---2-1-', '0-24-7-4', '5-7-5-4-', '3-2-1-4-', '0---0-4-'],
        ['0-0-4-4-', '3-3-5-5-', '1-1-4-4-', '0-0-4-4-', '0-0-4-4-', '3-3-5-5-', '4-4-4-4-', '0-0-4-0-'],
        'x-xxx-xx',
    )


def music_boss():
    return loop(
        138, 8,
        ['5-5-4-5-', '7-5-4-2-', '5-5-4-5-', '2-4-5---', '3-3-2-3-', '5-3-2-0-', '1-2-4-1-', '5---4-4-'],
        ['5---5-5-', '5---5-5-', '5---5-5-', '4---4-4-', '3---3-3-', '3---3-3-', '4---4-4-', '4-4-4-4-'],
        'x-x-xxx-',
    )


SOUNDS = {
    'place': place,
    'explosion': explosion,
    'pickup': pickup,
    'death': death,
    'win': win,
    'lose': lose,
    'click': click,
    'enemy': enemy,
    'exit': exit_open,
    'alarm': alarm,
    'wall': wall,
    'star': star,
    'boing': boing,
    'giggle': giggle,
    'reward': reward,
    **{f'note{i}': note(i) for i in range(10)},
    'music-menu': music_menu,
    'music-play': music_play,
    'peep': peep,
    'thud': thud,
    'snip': snip,
    'music-boss': music_boss,
}

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'apps/mobile/assets/sfx'
    out.mkdir(parents=True, exist_ok=True)
    for name, fn in SOUNDS.items():
        x = fn()
        save(out / f'{name}.wav', x)
        print(f'{name}.wav  {len(x) / SR:.2f}s')
