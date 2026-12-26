import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kquickcontrols as KQC

Kirigami.FormLayout {
    id: root
    twinFormLayouts: parentLayout
    property alias formLayout: root

    property alias cfg_Style: style.currentIndex
    property alias cfg_Seed: seed.value
    property alias cfg_AutoLocation: autoLocation.checked
    property real cfg_DetectedLatitude
    property real cfg_DetectedLongitude
    property string cfg_DetectedPlace
    property real cfg_Latitude
    property real cfg_Longitude
    property real cfg_Speed
    property alias cfg_Birds: birds.checked
    property alias cfg_LiveWeather: liveWeather.checked
    property alias cfg_FrameRate: frameRate.value
    property alias cfg_LogoMode: logoMode.currentIndex
    property real cfg_LogoScale
    property alias cfg_NightColor: night.color
    property alias cfg_MorningColor: morning.color
    property alias cfg_AfternoonColor: afternoon.color
    property alias cfg_NightLogoColor: nightLogo.color
    property alias cfg_MorningLogoColor: morningLogo.color
    property alias cfg_AfternoonLogoColor: afternoonLogo.color

    QQC2.ComboBox {
        id: style
        Kirigami.FormData.label: "Style:"
        model: ["Landscape", "Flow"]
    }
    RowLayout {
        Kirigami.FormData.label: "Seed:"
        QQC2.SpinBox { id: seed; from: 0; to: 999 }
        QQC2.Button {
            text: "Generate new"
            onClicked: seed.value = Math.floor(Math.random() * 1000)
        }
    }
    QQC2.CheckBox {
        id: autoLocation
        Kirigami.FormData.label: "Location:"
        text: "Detect automatically (from your internet address, via ipwho.is)"
    }
    QQC2.Label {
        visible: autoLocation.checked
        text: root.cfg_DetectedPlace ? "Detected: " + root.cfg_DetectedPlace : "Not detected yet"
    }
    QQC2.TextField {
        enabled: !autoLocation.checked
        Kirigami.FormData.label: "Latitude:"
        text: root.cfg_Latitude
        validator: DoubleValidator { bottom: -90; top: 90; locale: "C" }
        onTextEdited: if (acceptableInput) root.cfg_Latitude = Number(text)
    }
    QQC2.TextField {
        enabled: !autoLocation.checked
        Kirigami.FormData.label: "Longitude:"
        text: root.cfg_Longitude
        validator: DoubleValidator { bottom: -180; top: 180; locale: "C" }
        onTextEdited: if (acceptableInput) root.cfg_Longitude = Number(text)
    }
    QQC2.CheckBox {
        id: liveWeather
        Kirigami.FormData.label: "Weather:"
        text: "Live, from Open-Meteo (sends your location, rounded to 0.1°)"
    }
    QQC2.CheckBox {
        id: birds
        Kirigami.FormData.label: "Birds:"
        text: "Fly past now and then"
    }
    QQC2.Slider {
        Kirigami.FormData.label: "Motion speed (left is still):"
        from: 0; to: 4; stepSize: 0.25
        value: root.cfg_Speed
        onMoved: root.cfg_Speed = value
    }
    QQC2.SpinBox {
        id: frameRate
        Kirigami.FormData.label: "Frames per second:"
        from: 1; to: 60
    }
    QQC2.ComboBox {
        id: logoMode
        Kirigami.FormData.label: "Logo:"
        model: ["In Flow style", "Always", "Never"]
    }
    QQC2.Slider {
        Kirigami.FormData.label: "Logo size:"
        from: 0.08; to: 0.5
        value: root.cfg_LogoScale
        onMoved: root.cfg_LogoScale = value
    }
    KQC.ColorButton { id: night; Kirigami.FormData.label: "Flow, night:" }
    KQC.ColorButton { id: morning; Kirigami.FormData.label: "Flow, morning:" }
    KQC.ColorButton { id: afternoon; Kirigami.FormData.label: "Flow, afternoon:" }
    KQC.ColorButton { id: nightLogo; Kirigami.FormData.label: "Logo, night:" }
    KQC.ColorButton { id: morningLogo; Kirigami.FormData.label: "Logo, morning:" }
    KQC.ColorButton { id: afternoonLogo; Kirigami.FormData.label: "Logo, afternoon:" }
}
