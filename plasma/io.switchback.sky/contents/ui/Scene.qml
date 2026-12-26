import QtQuick
import "astro.js" as Astro
import "weather.js" as Weather
import "forest.js" as Forest
import "birds.js" as Birds

// Everything visual lives here, with no Plasma imports, so that it can also be
// run by tools/preview.qml under plain qml6.
Item {
    id: scene

    property int style: 0            // 0 landscape, 1 flow
    property int seed: 7
    property real latitude: 0
    property real longitude: 0
    property real speed: 1.0
    property int frameRate: 10
    property int logoMode: 0         // 0 flow only, 1 always, 2 never
    property real logoScale: 0.22
    property color nightColor: "#1a1412"
    property color morningColor: "#d4e4ed"
    property color afternoonColor: "#f4efe8"
    property color nightLogoColor: "#d4b896"
    property color morningLogoColor: "#2d4a5c"
    property color afternoonLogoColor: "#4a6272"

    // Set to a time in ms to freeze the clock (used for previews).
    property double timeOverride: -1
    // Seconds of animation; the shader repeats seamlessly every 3600.
    property real animTime: 0

    property double now: Date.now()
    readonly property double effectiveNow: timeOverride >= 0 ? timeOverride : now

    // latitude/longitude are the manual setting, and the fallback while nothing
    // has been detected.
    property bool autoLocation: false
    property real detectedLatitude: 0
    property real detectedLongitude: 0
    property string detectedPlace: ""
    signal located(real latitude, real longitude, string place)
    property double locatedAt: 0
    readonly property bool useDetected: autoLocation && (detectedLatitude !== 0 || detectedLongitude !== 0)
    readonly property real siteLat: useDetected ? detectedLatitude : latitude
    readonly property real siteLon: useDetected ? detectedLongitude : longitude
    readonly property bool hasLocation: siteLat !== 0 || siteLon !== 0

    // Looks up roughly where this internet connection is.
    function locate() {
        const request = new XMLHttpRequest();
        request.onreadystatechange = () => {
            if (request.readyState !== XMLHttpRequest.DONE || request.status !== 200)
                return;
            try {
                const reply = JSON.parse(request.responseText);
                if (!reply.success)
                    return;
                scene.locatedAt = Date.now();
                scene.detectedLatitude = Math.round(reply.latitude * 100) / 100;
                scene.detectedLongitude = Math.round(reply.longitude * 100) / 100;
                scene.detectedPlace = [reply.city, reply.region].filter(Boolean).join(", ");
                scene.located(scene.detectedLatitude, scene.detectedLongitude, scene.detectedPlace);
            } catch (e) {
                console.warn("Switchback: bad location reply", e);
            }
        };
        request.open("GET", "https://ipwho.is/?fields=success,latitude,longitude,city,region");
        request.send();
    }
    // Retries every minute until it succeeds, then checks every 15 for a move.
    Timer {
        interval: 60000
        running: scene.autoLocation
        repeat: true
        triggeredOnStart: true
        onTriggered: if (Date.now() - scene.locatedAt > 14 * 60000) scene.locate()
    }
    // The sky is recomputed once a second, not every frame.
    readonly property double skyTime: Math.floor(effectiveNow / 1000) * 1000
    readonly property real siteLatitude: hasLocation ? siteLat : 45
    readonly property var sky: Astro.sky(
        skyTime, siteLatitude,
        siteLongitude)
    readonly property real siteLongitude: hasLocation ? siteLon : -new Date(effectiveNow).getTimezoneOffset() / 4
    readonly property real evergreen: Forest.evergreenShare(siteLatitude, siteLongitude)
    readonly property real redness: Forest.redness(siteLongitude)
    readonly property var groundColour: Forest.ground(season, evergreen, redness)
    readonly property var season: Forest.season(skyTime, siteLatitude)

    // Horizontal screen position: rising at one side, setting at the other.
    function skyX(body) {
        const h = body.hourAngle / Math.max(body.setAngle, 30);
        return 0.5 + (siteLatitude < 0 ? -0.38 : 0.38) * Math.max(-1.25, Math.min(1.25, h));
    }
    // Unit vector toward a body as the viewer sees it, facing the equator:
    // x right, y up, z back toward the viewer.
    function direction(body) {
        const rad = Math.PI / 180;
        const turn = (body.az - (siteLatitude < 0 ? 0 : 180)) * rad;
        const level = Math.cos(body.alt * rad);
        return Qt.vector3d(level * Math.sin(turn), Math.sin(body.alt * rad), -level * Math.cos(turn));
    }
    // How much a solar eclipse darkens the sky: little until deep, then quickly.
    readonly property real eclipseDark: {
        const o = sky.obscuration;
        const t = Math.max(0, Math.min(1, (o - 0.99) / 0.01));
        return 0.6 * Math.pow(o, 8) + 0.4 * t * t * (3 - 2 * t);
    }

    // Live weather needs a real location. Previews set weatherOverride instead.
    property bool liveWeather: false
    property var weatherOverride: null
    property var reported: null
    property double reportedAt: 0
    property var weather: Weather.fair()
    property real cloudShift: 0      // repeats every 24
    readonly property bool wet: weather.rain > 0.01 || weather.snow > 0.01

    function fetchWeather() {
        if (!liveWeather || !hasLocation)
            return;
        const request = new XMLHttpRequest();
        request.onreadystatechange = () => {
            if (request.readyState !== XMLHttpRequest.DONE || request.status !== 200)
                return;
            try {
                scene.reported = Weather.conditions(JSON.parse(request.responseText).current);
                scene.reportedAt = Date.now();
                if (scene.speed <= 0)
                    scene.applyWeather(1);
            } catch (e) {
                console.warn("Switchback: bad weather reply", e);
            }
        };
        request.open("GET", Weather.url(siteLat, siteLon));
        request.send();
    }

    // Moves the drawn weather a fraction of the way to the latest report.
    function applyWeather(step) {
        const fresh = liveWeather && reported !== null && Date.now() - reportedAt < 2 * 3600000;
        const target = weatherOverride || (fresh ? reported : Weather.fair());
        const next = {};
        let changed = false;
        for (const key in target) {
            const d = target[key] - weather[key];
            next[key] = Math.abs(d) < 0.002 ? target[key] : weather[key] + d * step;
            changed = changed || d !== 0;
        }
        if (changed)
            weather = next;
    }
    onWeatherOverrideChanged: applyWeather(1)
    onLiveWeatherChanged: fetchWeather()
    onSiteLatChanged: { reported = null; Qt.callLater(fetchWeather); }
    onSiteLonChanged: { reported = null; Qt.callLater(fetchWeather); }

    // Retries every minute until there is a recent report, then every 15.
    Timer {
        interval: 60000
        running: scene.liveWeather
        repeat: true
        triggeredOnStart: true
        onTriggered: if (Date.now() - scene.reportedAt > 14 * 60000) scene.fetchWeather()
    }

    property bool birds: false
    property var flight: null          // the flypast under way, if any
    property real untilBirds: 40       // the first comes soon after start-up

    property real birdAge: 0           // seconds into the flypast
    onFlightChanged: birdAge = flight ? flight.age : 0

    // Wingbeats need the screen's own frame rate, so flocks have their own clock
    FrameAnimation {
        running: scene.flight !== null && scene.speed > 0 && scene.visible
        onTriggered: {
            scene.birdAge += Math.min(frameTime, 0.1);
            if (scene.birdAge >= scene.flight.duration)
                scene.flight = null;
        }
    }

    function advanceBirds(dt) {
        if (flight !== null) {
            if (!birds || sky.sun.alt <= -4)
                flight = null;
        } else if (birds) {
            untilBirds -= dt;
            // they stay down in the dark and in heavy weather
            if (untilBirds <= 0 && sky.sun.alt > -1 && weather.rain < 0.3 && weather.snow < 0.3) {
                flight = Birds.start(effectiveNow);
                untilBirds = Birds.wait();
            }
        }
    }

    Timer {
        readonly property bool animating: scene.speed > 0
        // Falling rain and snow need a higher frame rate to read as motion.
        interval: animating ? Math.round(1000 / Math.max(1, scene.frameRate, scene.wet ? 20 : 0)) : 30000
        running: scene.visible
        repeat: true
        triggeredOnStart: true
        onTriggered: {
            scene.now = Date.now();
            const dt = interval / 1000;
            scene.applyWeather(animating ? Math.min(1, dt / 20) : 1);
            if (!animating)
                return;
            scene.animTime = (scene.animTime + dt * scene.speed) % 3600;
            scene.advanceBirds(dt);
            // Clouds drift with the wind, never quite stopping.
            const wind = scene.weather.wind * (scene.siteLatitude < 0 ? -1 : 1);
            const rate = (wind > 0 ? -1 : 1) * (0.003 + Math.min(Math.abs(wind), 60) * 0.0004);
            scene.cloudShift = ((scene.cloudShift + rate * dt * scene.speed) % 24 + 24) % 24;
        }
    }

    Image {
        id: logo
        visible: false
        source: "../images/archlinux.svg"
        sourceSize: Qt.size(768, 768)
    }

    ShaderEffect {
        anchors.fill: parent
        blending: false
        // Keeps the landscape from being redrawn every time the birds move
        layer.enabled: scene.flight !== null
        fragmentShader: "../shaders/sky.frag.qsb"

        property size resolution: Qt.size(width, height)
        property real time: scene.animTime
        property real cloudShift: scene.cloudShift
        property vector3d clouds: Qt.vector3d(scene.weather.low, scene.weather.mid, scene.weather.high)
        property real rain: scene.weather.rain
        property real snow: scene.weather.snow
        property real fog: scene.weather.fog
        property real wind: scene.weather.wind
        property real windSpeed: scene.weather.windSpeed
        // The lake ices over across the degree around freezing
        property real frozen: Math.max(0, Math.min(1, 0.5 - (scene.weather.temperature ?? 10)))
        // Sun altitude as far as sky colours go; eclipses pull it toward dusk.
        property real elevation: scene.sky.sun.alt - scene.eclipseDark * Math.max(scene.sky.sun.alt + 8, 0)
        property real hourAngle: scene.sky.sun.hourAngle
        property point sunPosition: Qt.point(scene.skyX(scene.sky.sun), scene.sky.sun.alt)
        property point moonPosition: Qt.point(scene.skyX(scene.sky.moon), scene.sky.moon.alt)
        property point eclipseOffset: Qt.point(scene.sky.eclipseX, scene.sky.eclipseY)
        property real sizeRatio: scene.sky.sizeRatio
        property real obscuration: scene.sky.obscuration
        property point limb: Qt.point(scene.sky.limbX, scene.sky.limbY)
        property real phaseAngle: scene.sky.phaseAngle
        property real separation: scene.sky.separation
        property point shadowCenter: Qt.point(scene.sky.shadowX, scene.sky.shadowY)
        property real umbra: scene.sky.umbra
        property real penumbra: scene.sky.penumbra
        property real seed: scene.seed % 1000
        property real style: scene.style
        property real logoScale: (scene.logoMode === 1 || (scene.logoMode === 0 && scene.style === 1))
                                  && logo.status === Image.Ready ? scene.logoScale : 0
        property color nightColor: scene.nightColor
        property color morningColor: scene.morningColor
        property color afternoonColor: scene.afternoonColor
        property color nightLogoColor: scene.nightLogoColor
        property color morningLogoColor: scene.morningLogoColor
        property color afternoonLogoColor: scene.afternoonLogoColor
        property real evergreen: scene.evergreen
        property real leaf: scene.season.leaf
        property vector3d leafColor: Qt.vector3d(...scene.season.colour)
        property real autumn: scene.season.autumn
        property real redness: scene.redness
        property vector3d groundColor: Qt.vector3d(...scene.groundColour)
        property vector3d sunDirection: scene.direction(scene.sky.sun)
        property vector3d moonDirection: scene.direction(scene.sky.moon)
        // Birds settle into the trees as the light goes
        property real roost: scene.birds ? Math.max(0, Math.min(1, (1 - scene.sky.sun.alt) / 5)) : 0
        property var logoTexture: logo
    }

    ShaderEffect {
        id: flockQuad
        visible: scene.flight !== null && scene.style === 0
        readonly property var lead: scene.flight ? Birds.position(scene.flight, scene.birdAge) : null
        readonly property int heading: scene.flight ? scene.flight.heading : 1
        width: 0.42 * scene.height
        height: 0.32 * scene.height
        x: lead ? lead.x * scene.width - (heading > 0 ? 0.34 : 0.08) * scene.height : 0
        y: lead ? (lead.y - 0.16) * scene.height : 0
        // mirrored to fly the other way
        transform: Scale { origin.x: 0.21 * scene.height; xScale: flockQuad.heading }
        fragmentShader: "../shaders/birds.frag.qsb"

        property real sceneHeight: scene.height
        property real kind: scene.flight ? scene.flight.kind : 0
        property real birdAge: scene.birdAge
        property real birdSeed: scene.flight ? scene.flight.seed : 0
        // fainter in cloud and fog
        property real shade: 0.78 * (1 - 0.6 * Math.max(0, Math.min(1,
            (Math.max(scene.weather.low, scene.weather.mid * 0.9) - 0.55) / 0.45))) * (1 - 0.5 * scene.weather.fog)
    }
}
