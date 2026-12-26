import QtQuick
import org.kde.plasma.plasmoid

WallpaperItem {
    id: root

    Scene {
        autoLocation: root.configuration.AutoLocation
        // Remembered so it is known at the next login, and shown in the settings
        Component.onCompleted: {
            detectedLatitude = root.configuration.DetectedLatitude;
            detectedLongitude = root.configuration.DetectedLongitude;
        }
        onLocated: (lat, lon, place) => {
            root.configuration.DetectedLatitude = lat;
            root.configuration.DetectedLongitude = lon;
            root.configuration.DetectedPlace = place;
            root.configuration.writeConfig();
        }
        anchors.fill: parent
        style: root.configuration.Style
        seed: root.configuration.Seed
        latitude: root.configuration.Latitude
        longitude: root.configuration.Longitude
        liveWeather: root.configuration.LiveWeather
        birds: root.configuration.Birds
        speed: root.configuration.Speed
        frameRate: root.configuration.FrameRate
        logoMode: root.configuration.LogoMode
        logoScale: root.configuration.LogoScale
        nightColor: root.configuration.NightColor
        morningColor: root.configuration.MorningColor
        afternoonColor: root.configuration.AfternoonColor
        nightLogoColor: root.configuration.NightLogoColor
        morningLogoColor: root.configuration.MorningLogoColor
        afternoonLogoColor: root.configuration.AfternoonLogoColor
    }
}
