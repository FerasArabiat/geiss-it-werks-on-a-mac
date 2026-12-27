/*
 * Geiss screen saver, for Glasshouse on rooted LG webOS TVs.
 *
 * Ryan M. Geiss's music visualizer (geisswerks.com), ported from the Mac app in
 * this repository. Each frame draws the last one again, zoomed, turned and a
 * little dimmer, then a line that follows the sound and a few sparks on top. The
 * trails are that picture repeated.
 *
 * All drawing is in shaders.js and runs on the graphics chip. geiss.js decides
 * what they draw. This file joins the two to the TV: the window, the clock and
 * the sound, which Glasshouse reads from what the TV is playing. In silence it
 * follows music of its own making.
 *
 * Kind to the panel: the bright center goes slowly round the screen, the colors
 * turn, trails end in true black, and each run starts somewhere else.
 */
import QtQuick 2.4
import Eos.Window 0.1
import "geiss.js" as Geiss
import "shaders.js" as Shaders

WebOSWindow {
    id: win

    // The compositor's layout, not Screen, which can report smaller.
    width: 1920
    height: 1080
    windowType: "_WEBOS_WINDOW_TYPE_SCREENSAVER"
    appId: "com.webos.app.screensaver"
    title: "Screen Saver"
    visible: true
    color: "black"

    // Filled in by Glasshouse: dim or bright, the option picked in the dashboard
    // or mixed on the mixer page, with the settings changed since (read() in
    // geiss.js says how), and where to read the sound.
    property int level: __TVWEB_LEVEL__
    property string picked: "__TVWEB_CHOICE__"
    property string levelsUrl: "__TVWEB_AUDIO__"
    // Where to ask for the option and its settings again, as they can be changed
    // while it shows. A Glasshouse before 0.197 leaves this as it is here.
    property string pickedUrl: "__TVWEB_CHOICE_URL__"
    property bool asking: false

    // 60 fps, or half of that where the TV proves unable to keep it even.
    property bool smooth: false
    property bool halved: false
    property bool running: false
    property bool polling: false
    property real lastSwap: 0
    property real due: 0
    property real tryAgain: 0
    property int patience: 1

    function four(a, from) { return Qt.vector4d(a[from], a[from + 1], a[from + 2], a[from + 3]); }

    // One frame of geiss.js into the shaders. Set straight on what is drawn, and
    // only on that, which costs the processor less than bindings to it all.
    function step() {
        if (!running) return;
        Geiss.step(Date.now());
        var f = Geiss.frame, i;
        var res = Qt.vector2d(f.res[0], f.res[1]), center = Qt.vector2d(f.center[0], f.center[1]);
        var rot = four(f.rot, 0), motion = four(f.motion, 0), fade = four(f.fade, 0);
        var tint = Qt.vector4d(f.tint[0], f.tint[1], f.tint[2], 1);
        var lines = f.style === 2 || f.style === 4 ? 2 : 1;
        warp.move(res, center, rot, motion, fade, f);
        warp.grid = four(f.grid, 0);
        for (i = 0; i < 2; i++) {
            var line = waves.itemAt(i);
            line.visible = i < lines;
            if (i >= lines) continue;
            line.move(res, center, rot, motion, fade, f);
            line.tint = tint;
            line.ampA = four(f.amp, 0);
            line.ampB = four(f.amp, 4);
            line.phaseA = four(f.phase, 0);
            line.phaseB = four(f.phase, 4);
            line.style = f.style;
            line.spin = f.spin;
        }
        for (i = 0; i < 2; i++) {
            var racer = racers.itemAt(i);
            racer.visible = i < f.chasers;
            if (i >= f.chasers) continue;
            racer.res = res;
            racer.center = center;
            racer.clock = f.clock;
            racer.reach = f.reach;
        }
        var any = f.solar[0] > 0 || f.shade[2] > 0 || f.dots[0] > 0 || f.bar[3] > 0 || f.atoms[0] > 0;
        small.visible = any;
        if (any) {
            small.res = res;
            small.center = center;
            small.tint = tint;
            small.clock = f.clock;
            small.solar = four(f.solar, 0);
            small.shade = Qt.vector4d(f.shade[0], f.shade[1], f.shade[2], 0);
            small.dots = four(f.dots, 0);
            small.bar = four(f.bar, 0);
            small.atoms = four(f.atoms, 0);
            small.atomTint = Qt.vector4d(f.atomTint[0], f.atomTint[1], f.atomTint[2], 1);
        }
        trail.scheduleUpdate();
    }

    /*
     * 60 fps goes from one shown frame to the next. An animation of Qt's moves on
     * a 16 ms timer of its own instead, which drifts against the screen.
     *
     * Where the TV cannot draw that fast, some frames stay up twice as long as the
     * rest, and the picture seems to hurry and hold back. A smaller trail texture,
     * and if need be a new picture on every second refresh, look better than that.
     * That one is given up again after a minute, then two and so on, as the TV may
     * have had something else to do.
     */
    function shown() {
        if (!smooth || !running) return;
        var now = Date.now(), took = lastSwap ? now - lastSwap : 0;
        lastSwap = now;
        if (halved && now > tryAgain) {
            halved = false;
            Geiss.settle();
        }
        var change = halved ? "" : Geiss.keepUp(took);
        if (change === "smaller") {
            scene.width = 960;
            scene.height = 540;
            Geiss.resize(960, 540);
        } else if (change === "halve") {
            halved = true;
            patience = Math.min(patience * 2, 16);
            tryAgain = now + patience * 30000;
        }
        if (!halved) return step();
        // Halved, a picture is begun every second refresh by the clock, however
        // long the last one took.
        due = Math.max(due + Geiss.pace.refresh * 2, now + 1);
        later.interval = Math.round(due - now);
        later.restart();
    }

    function poll() {
        if (polling) return;
        polling = true;
        var x = new XMLHttpRequest();
        x.onreadystatechange = function () {
            if (x.readyState !== XMLHttpRequest.DONE) return;
            win.polling = false;
            var d = null;
            if (x.status === 200) { try { d = JSON.parse(x.responseText); } catch (e) { d = null; } }
            Geiss.feed(d, Date.now());
            listen.interval = Geiss.listenMs();
        };
        x.open("GET", win.levelsUrl);
        x.send();
    }

    function ask() {
        if (asking) return;
        asking = true;
        var x = new XMLHttpRequest();
        x.onreadystatechange = function () {
            if (x.readyState !== XMLHttpRequest.DONE) return;
            win.asking = false;
            var d = null;
            if (x.status === 200) { try { d = JSON.parse(x.responseText); } catch (e) { d = null; } }
            if (d && d.ok && typeof d.choice === "string" && d.choice !== win.picked) win.change(d.choice);
        };
        x.open("GET", win.pickedUrl);
        x.send();
    }

    function change(now) {
        picked = now;
        Geiss.change(Date.now(), picked);
        if (smooth === Geiss.state.smooth) return;
        smooth = Geiss.state.smooth;
        halved = false;
        lastSwap = 0;
    }

    // One frame: the last one warped, then what is new on top. Drawn only into
    // the trail texture, in its pixels.
    Item {
        id: scene
        width: 1280
        height: 720

        Warped {
            id: warp
            anchors.fill: parent
            blending: false
            src: trail
            property vector4d grid: Qt.vector4d(0, 0, 0, 0)
            fragmentShader: Shaders.warpFragment
        }

        // Two of the waveform styles draw a line for each channel.
        Repeater {
            id: waves
            model: 2
            Warped {
                width: scene.width
                height: scene.height
                src: trail
                property vector4d tint: Qt.vector4d(0, 0, 0, 1)
                property vector4d ampA: Qt.vector4d(0, 0, 0, 0)
                property vector4d ampB: Qt.vector4d(0, 0, 0, 0)
                property vector4d phaseA: Qt.vector4d(0, 0, 0, 0)
                property vector4d phaseB: Qt.vector4d(0, 0, 0, 0)
                property real style: 1
                property real spin: 0
                property real channel: index
                mesh: GridMesh { resolution: Qt.size(1, Shaders.WAVE_SEGMENTS) }
                vertexShader: Shaders.waveVertex
                fragmentShader: Shaders.waveFragment
            }
        }

        Repeater {
            id: racers
            model: 2
            ShaderEffect {
                width: scene.width
                height: scene.height
                visible: false
                property vector2d res: Qt.vector2d(1280, 720)
                property vector2d center: Qt.vector2d(640, 360)
                property real clock: 0
                property real reach: 2
                property real which: index
                mesh: GridMesh { resolution: Qt.size(1, Shaders.CHASER_SEGMENTS) }
                vertexShader: Shaders.chaserVertex
                fragmentShader: Shaders.chaserFragment
            }
        }

        ShaderEffect {
            id: small
            anchors.fill: parent
            visible: false
            property vector2d res: Qt.vector2d(1280, 720)
            property vector2d center: Qt.vector2d(640, 360)
            property vector4d tint: Qt.vector4d(0, 0, 0, 1)
            property real clock: 0
            property vector4d solar: Qt.vector4d(0, 0, 0, 0)
            property vector4d shade: Qt.vector4d(0, 0, 0, 0)
            property vector4d dots: Qt.vector4d(0, 0, 0, 0)
            property vector4d bar: Qt.vector4d(0, 0, 0, 0)
            property vector4d atoms: Qt.vector4d(0, 0, 0, 0)
            property vector4d atomTint: Qt.vector4d(0, 0, 0, 1)
            mesh: GridMesh { resolution: Qt.size(1, Shaders.SPRITES * 4 - 1) }
            vertexShader: Shaders.spriteVertex
            fragmentShader: Shaders.spriteFragment
        }
    }

    ShaderEffectSource {
        id: trail
        sourceItem: scene
        hideSource: true
        recursive: true
        live: false
        textureSize: Qt.size(scene.width, scene.height)
    }

    ShaderEffect {
        width: win.width
        height: win.height
        blending: false
        property variant src: trail
        property real gain: win.level > 0 ? 1.0 : 0.65
        fragmentShader: Shaders.presentFragment
    }

    // 30 frames a second is the original's own speed.
    Timer { interval: 33; running: !win.smooth; repeat: true; onTriggered: win.step() }
    // At 60 each frame the screen has shown asks for the next. The timer starts
    // them off, and again if they ever stop.
    Connections { target: win; ignoreUnknownSignals: true; onFrameSwapped: win.shown() }
    Timer { id: later; onTriggered: win.step() }
    Timer { interval: 200; running: win.smooth; repeat: true; onTriggered: if (Date.now() - win.lastSwap > 150) win.step() }
    Timer { id: listen; interval: Geiss.LISTEN_MS; running: true; repeat: true; onTriggered: win.poll() }

    Timer { interval: 1000; running: win.pickedUrl.indexOf("http") === 0; repeat: true; onTriggered: win.ask() }

    Component.onCompleted: {
        Geiss.begin(Date.now(), picked);
        smooth = Geiss.state.smooth;
        running = true;
    }
}
