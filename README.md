# Switchback

Solar-based dynamic wallpaper switcher for hyprpaper. Automatically changes your wallpaper based on the actual position of the sun at your geographic location.

## Features

- Automatically switches wallpapers based on real sun position (sunrise/sunset)
- Three time periods: night, morning, afternoon
- Smart scheduling (sleeps until next transition instead of polling)
- Minimal resource usage
- Systemd integration for automatic startup

## KDE Plasma: Switchback Sky

`plasma/io.switchback.sky` is a separate Plasma 6 wallpaper plugin. It does not
use hyprpaper or the Python daemon: a shader draws the wallpaper live and follows
the sun at your location.

```bash
kpackagetool6 -t Plasma/Wallpaper -i plasma/io.switchback.sky   # -u to update
```

Then pick **Switchback Sky** under *Configure Desktop and Wallpaper*. Settings
cover style (Landscape or Flow), seed, location (set it: at 0,0 it is only guessed
roughly from your time zone), motion speed, frame rate, logo
and Flow colours. A lower frame rate uses less GPU. Restart Plasma after an update
(`systemctl --user restart plasma-plasmashell`).

After editing the shader, rebuild it (needs `qt6-shadertools`):

```bash
cd plasma/io.switchback.sky/contents/shaders
/usr/lib/qt6/bin/qsb --qt6 -o sky.frag.qsb sky.frag
/usr/lib/qt6/bin/qsb --qt6 -o birds.frag.qsb birds.frag
```

The sun and moon are computed from your location and the clock: position, phase,
and solar and lunar eclipses. Positions are real, but the sky is compressed to fit
the screen and both discs are drawn much larger than life. Eclipses depend on an
accurate latitude and longitude. The Flow style shows no sun or moon.

With **Live weather** on (off by default), cloud cover, rain, snow, fog and wind
come from [Open-Meteo](https://open-meteo.com) (CC BY 4.0, free for
non-commercial use) every 15 minutes. It needs your location to be set, and sends
it rounded to 0.1° (about 10 km). Without a report from the last two hours, a few
decorative clouds are drawn.

Trees on the ridges lean and sway with the wind, and stand still when it is calm.

**Location** is detected from your internet address (via
[ipwho.is](https://ipwho.is)) every 15 minutes, or set by hand in the settings.
A VPN will put you wherever it exits.

**Tree types** follow the local forest, from a small grid built from the US
National Land Cover Database (`plasma/tools/build_forest_data.py`); outside the
contiguous US a rough latitude rule is used. Deciduous trees leaf out, turn (more reds in eastern North America, mostly gold in the West) and
drop by date and latitude, so real timing will differ by weeks.

While it is snowing, snow lies on the hills and trees; it clears when the snow
stops, with no memory of what fell before.

The hills are lit from the real direction of the sun and moon (moonlight scales
with the phase). The terrain it falls on is invented, and ridges cast no shadows
on each other.

The nearer hills take their colour from the season and the local forest: brown
in a bare winter, green in spring and summer, rust or gold in autumn, and dark
green where conifers dominate.

With **Birds** on (off by default), a hawk, a flock of small birds, or geese in spring
and autumn, crosses the Landscape sky every 4 to 15 minutes, by day and outside
heavy weather. At night some roost in the nearer trees.

A small lake in the foreground reflects the sky, the far bank, and the sun or
moon (with its phase) while they stand above it. With live weather on, it freezes when the air is below freezing (at once,
unlike a real lake).

`plasma/tools/preview.qml` renders frames for chosen times without Plasma; usage
is at the top of the file.

## Requirements

- Python 3.10+
- hyprpaper with IPC enabled
- systemd (for service management)

## Installation

### From Source

```bash
# Clone the repository
git clone https://github.com/yourusername/switchback.git
cd switchback

# Install dependencies
pip install -r requirements.txt

# Install the package
pip install -e .
```

### From AUR

```bash
paru -S switchback
```

or

```bash
yay -S switchback
```

### Optional: Install GUI

Switchback includes an optional GTK4 GUI for configuration. To install GUI support:

```bash
# From source
pip install -e .[gui]

# Or install system package
sudo pacman -S python-gobject

# Launch GUI
switchback-gui
```

The GUI provides:
- Live status display (current period, sun times, next transition)
- Visual configuration editor (no need to manually edit YAML)
- File choosers for selecting wallpapers

**Note:** The GUI requires `python-gobject` and GTK4. On Arch Linux, install with `pacman -S python-gobject gtk4`.

## Configuration

### 1. Enable IPC in hyprpaper

Edit `~/.config/hypr/hyprpaper.conf` and change:

```ini
ipc = off
```

to:

```ini
ipc = on
```

Then restart hyprpaper:

```bash
systemctl --user restart hyprpaper.service
```

### 2. Create configuration file

```bash
# Generate a configuration template
switchback init

# Edit the configuration
$EDITOR ~/.config/switchback/config.yaml
```

Update the configuration with:
- Your latitude and longitude
- Your timezone (IANA format, e.g., "US/Pacific", "Europe/London")
- Paths to your wallpaper images for night, morning, and afternoon

Example configuration:

```yaml
location:
  latitude: 37.7749
  longitude: -122.4194
  timezone: "US/Pacific"

wallpapers:
  night: ~/Pictures/backgrounds/night.jpg
  morning: ~/Pictures/backgrounds/morning.jpg
  afternoon: ~/Pictures/backgrounds/afternoon.jpg

settings:
  check_interval_fallback: 300
  preload_all: true
  monitor: ""
```

## Usage

### Run as daemon (foreground)

```bash
switchback
```

### Test configuration

```bash
# Show current period and next transition
switchback test

# Set wallpaper once and exit
switchback once

# Set specific period (for testing)
switchback once --period morning
```

### Run as systemd service

```bash
# Enable and start the service
systemctl --user enable --now switchback.service

# Check status
systemctl --user status switchback.service

# View logs
journalctl --user -u switchback.service -f
```

## How It Works

Switchback calculates the sunrise, solar noon, and sunset times for your location using the `astral` library. It then determines the current time period:

- **Night:** Before sunrise or after sunset
- **Morning:** Sunrise to solar noon
- **Afternoon:** Solar noon to sunset

Instead of constantly polling, Switchback calculates when the next transition will occur and sleeps until then, making it extremely efficient.

## Time Periods

The wallpaper switches at these solar events:

1. **Sunrise:** Night → Morning
2. **Solar noon:** Morning → Afternoon
3. **Sunset:** Afternoon → Night

These times are calculated daily based on your geographic location, so they automatically adjust throughout the year.

## Troubleshooting

### Wallpaper not changing

1. Check that hyprpaper is running: `pgrep hyprpaper`
2. Verify IPC is enabled in `~/.config/hypr/hyprpaper.conf`
3. Check logs: `journalctl --user -u switchback.service -f`
4. Test manually: `switchback once`

### Configuration errors

- Verify your wallpaper files exist
- Check latitude is between -90 and 90
- Check longitude is between -180 and 180
- Verify timezone is a valid IANA timezone

### Hyprpaper not found

Ensure hyprpaper is installed and in your PATH:

```bash
which hyprctl
pgrep hyprpaper
```

## Development

### Project Structure

```
switchback/
├── __init__.py           # Package metadata
├── main.py              # Entry point and daemon loop
├── sun_calculator.py    # Sun position calculation
├── wallpaper_manager.py # Hyprpaper IPC interface
├── config.py            # Configuration loading
└── time_period.py       # Time period mapping
```

### Running tests

```bash
# Test sun calculations
switchback test

# Test wallpaper switching
switchback once --period night
switchback once --period morning
switchback once --period afternoon
```

## Future Enhancements

- Fade transitions between wallpapers
- More time periods (dawn/dusk using twilight)
- Auto-location detection via IP geolocation
- GUI configuration tool
- Multiple wallpaper sets

## License

MIT License

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Credits

Built with:
- [astral](https://github.com/sffjunkie/astral) - Sun position calculations
- [PyYAML](https://pyyaml.org/) - Configuration parsing
- [pytz](https://pythonhosted.org/pytz/) - Timezone handling
