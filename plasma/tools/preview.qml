// Render frames of the scene without Plasma:
//   qml6 preview.qml -- OUTDIR WIDTH HEIGHT STYLE LAT LON LABEL=ISO_TIME[@ANIMSECONDS] ...
import QtQuick
import "../io.switchback.sky/contents/ui"

Window {
    id: win
    readonly property var args: Qt.application.arguments.slice(Qt.application.arguments.indexOf("--") + 1)
    width: Number(args[1]); height: Number(args[2])
    visible: true
    property int index: 6

    Scene {
        id: scene
        anchors.fill: parent
        speed: 0
        style: Number(win.args[3])
        latitude: Number(win.args[4])
        longitude: Number(win.args[5])
    }

    function next() {
        if (index >= args.length)
            return Qt.quit();
        const [label, spec] = args[index].split("=");
        const [iso, anim] = spec.split("@");
        scene.timeOverride = Date.parse(iso);
        scene.animTime = Number(anim || 0);
        console.log(label, "sunAlt", scene.sky.sun.alt.toFixed(1), "moonAlt", scene.sky.moon.alt.toFixed(1), "sep", scene.sky.separation.toFixed(3), "obsc", scene.sky.obscuration.toFixed(3), "lit", scene.sky.illuminated.toFixed(3), "shadow", Math.hypot(scene.sky.shadowX, scene.sky.shadowY).toFixed(2));
        grab.start();
    }
    Timer {
        id: grab
        interval: 250
        onTriggered: scene.grabToImage(result => {
            result.saveToFile(win.args[0] + "/" + win.args[win.index].split("=")[0] + ".png");
            win.index++;
            win.next();
        })
    }
    Component.onCompleted: next()
}
