# FZONE Light Studio

Web configurator for **FZONE / BWT SmartAqua** aquarium lighting (SmartAqua Brite protocol).

**Live demo:** https://bytestalker00.github.io/FZONE-Light-Studio/

It generates a QR code / hex payload that the official app can import, without needing an account or a server. Everything runs in the browser; the configuration is saved locally.

## ✨ Features

- **6 light profiles** (Sun & Moon, Blue Moon, Plant Growth, Day/Night, Full Light, Moon Only) plus one-click reset
- **Up to 6 time slots** (HH:MM) with independent **White / Red / Green / Blue** levels (0–100%)
- **24h chart** with linear interpolation between slots, photoperiod band and hover tooltip
- **PWM anti-flicker protection**: 1–3% values are snapped to the stable 4% minimum (0% stays off)
- **Astronomical sunrise/sunset** from latitude, longitude and date (NOAA formula, DST-aware)
- **Night moon slider** to adjust blue-only night slots without touching daytime values
- **QR code** (SVG preview + PNG download), **copy hex** and **import** with header/checksum validation
- **Automatic local save** of the current configuration (restored on reload)
- **14 languages**, including RTL Arabic
- **Animated aquarium background** with drifting fish (automatically disabled for `prefers-reduced-motion`)
- **Accessible**: keyboard-navigable profiles and language menu, labelled inputs, visible focus

## 🌅 Light Profiles

Values are `W / R / G / B` percentages; interpolation between rows is linear.

### `sunMoon` — Sun & Moon
Natural day/night cycle with residual moonlight.

| Time | W | R | G | B |
|------|----|----|----|----|
| 05:16 | 0 | 0 | 0 | 4 |
| 06:16 | 22 | 18 | 12 | 8 |
| 10:55 | 80 | 42 | 18 | 48 |
| 13:14 | 92 | 48 | 20 | 62 |
| 20:42 | 55 | 36 | 16 | 6 |
| 21:12 | 0 | 0 | 0 | 4 |

### `moonBlue` — Blue Moon
Blue-only night lighting. Off during the day, ramp at moonrise and fade at dawn.

| Time | W | R | G | B |
|------|----|----|----|----|
| 08:00 | 0 | 0 | 0 | 0 |
| 19:00 | 0 | 0 | 0 | 0 |
| 20:00 | 0 | 0 | 0 | 4 |
| 23:00 | 0 | 0 | 0 | 30 |
| 02:00 | 0 | 0 | 0 | 15 |
| 06:00 | 0 | 0 | 0 | 4 |

> At night `19:00 → 08:00` the blue channel ramps smoothly; during the day all channels are off.

### `growth` — Plant Growth
Higher red/white output for demanding plants. Monitor algae and start with the red channel lower if needed.

| Time | W | R | G | B |
|------|----|----|----|----|
| 05:16 | 0 | 0 | 0 | 0 |
| 06:16 | 25 | 28 | 14 | 4 |
| 10:55 | 85 | 48 | 18 | 20 |
| 13:14 | 95 | 58 | 24 | 22 |
| 20:42 | 50 | 40 | 14 | 4 |
| 21:12 | 0 | 0 | 0 | 0 |

### `dayNight` — Day/Night
Balanced community aquarium: all channels rise and fall together.

| Time | W | R | G | B |
|------|----|----|----|----|
| 05:16 | 0 | 0 | 0 | 0 |
| 06:16 | 30 | 24 | 18 | 10 |
| 10:55 | 90 | 50 | 45 | 45 |
| 13:14 | 100 | 55 | 52 | 52 |
| 20:42 | 50 | 30 | 22 | 12 |
| 21:12 | 0 | 0 | 0 | 0 |

### `fullLight` — Full Light
Maximum output (100% = the light's maximum rated power, 36 W / 1950 lm on the reference unit). Use with care.

| Time | W | R | G | B |
|------|----|----|----|----|
| 05:16 | 0 | 0 | 0 | 0 |
| 06:16 | 70 | 35 | 25 | 20 |
| 10:55 | 100 | 100 | 100 | 100 |
| 13:14 | 100 | 100 | 100 | 100 |
| 20:42 | 60 | 35 | 22 | 12 |
| 21:12 | 0 | 0 | 0 | 0 |

### `moonOnly` — Moon Only
Constant 4% blue on all six slots; minimal observation light.

## ⚙️ How to Use

1. Open the [live demo](https://bytestalker00.github.io/FZONE-Light-Studio/) or `index.html` (works also from `file://`).
2. Pick a profile or edit the time slots manually.
3. Optionally set **latitude / longitude / date** and click **Apply sunrise/sunset**, or **My position** (geolocation requires HTTPS or localhost).
4. Scan the QR with the official app (BWT SmartAqua / FZone) or copy/download it.
5. The current configuration is saved in `localStorage`; use **Reset** to restore `sunMoon`.

### Night moon slider
The slider adjusts only *blue-only* slots that are at night (18:00–05:59) or already have a blue level, so it never turns on blue during the day. The same value is used for the two night slots created by the sunrise/sunset sync.

### PWM protection
Values 1–3% are brought to **4%** when the field loses focus and in the encoded payload. This avoids visible flicker on the LED driver. Use 0% to turn a channel off.

## 📦 Payload format

The QR text is `smartaqua_brite` + 136 hex characters (68 bytes):

| Offset | Bytes | Meaning |
|--------|-------|---------|
| 0–1 | `55 AA` | Header |
| 2 | `06` | Slot count (fixed 6) |
| 3 | `00` | Reserved |
| 4 | `3E` | Reserved |
| 5 | `04` | Reserved |
| 6 | `01` | Reserved |
| 7 + i×10 | `h, m, w, g, b, r, 0, 0, 0, 0` | Slot *i* (0–5), time then W/G/B/R order |
| 67 | CRC | Sum of all previous bytes mod 256 |

Import validates the byte count, the checksum, the `55 AA` header and that every slot has a valid time. Values outside 0–100% are clamped; invalid time bytes are rejected.

## 🛠️ Development

No build step and no dependencies (the QR library is vendored). File layout:

- `index.html` — UI
- `assets/js/main.js` — codec, validation, chart, sun calculation, autosave
- `assets/js/presets.js` — light profiles
- `assets/js/i18n.js` — 14-language support
- `assets/css/style.css` — styling
- `assets/js/vendor/qrcode.js` — Kazuhiko Arase QR generator (MIT)

The site is published with GitHub Pages from the `main` branch root.

## ⚠️ Notes & limitations

- The device format supports **6 time slots**, not 24. The chart interpolates the 6 slots to show the full day.
- Fewer than 6 rows are padded with an all-zero `00:00` slot — this can turn the light off at midnight. Add rows to fill the schedule (the UI warns you).
- Sunrise/sunset is a NOAA approximation (±1–2 minutes); geolocation needs a secure context.
- This is an unofficial tool and is not affiliated with FZONE / Kinwayn Tech. Verify important configurations in the official app.

## 📄 License

MIT — see [LICENSE](LICENSE).
