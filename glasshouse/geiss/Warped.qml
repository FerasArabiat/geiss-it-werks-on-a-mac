/*
 * What the full-screen warp and the waveform share: last frame's picture, and
 * how it moves. The names are the uniforms of WARP in shaders.js.
 */
import QtQuick 2.4

ShaderEffect {
    id: warped
    property variant src
    property vector2d res: Qt.vector2d(1280, 720)
    property vector2d center: Qt.vector2d(640, 360)
    property vector4d rot: Qt.vector4d(1, 0, 0, 0)
    property vector4d motion: Qt.vector4d(0, 0, 0, 5)
    property vector4d fade: Qt.vector4d(1, -1, 1, 0.5)
    property vector4d v0: Qt.vector4d(0, 0, 0, 0)
    property vector4d v1: Qt.vector4d(0, 0, 0, 0)
    property vector4d v2: Qt.vector4d(0, 0, 0, 0)
    property vector4d v3: Qt.vector4d(0, 0, 0, 0)
    property vector4d v4: Qt.vector4d(0, 0, 0, 0)
    property vector4d spinA: Qt.vector4d(0, 0, 0, 0)
    property real spinB: 0

    function point(a) { return Qt.vector4d(a[0], a[1], a[2], a[3]); }

    function move(size, middle, turn, how, dim, f) {
        res = size;
        center = middle;
        rot = turn;
        motion = how;
        fade = dim;
        // Only the vortex modes read these, and the double twist the first.
        if (f.motion[3] !== 6 && f.motion[3] !== 11 && f.motion[3] !== 26) return;
        v0 = point(f.vortex[0]);
        v1 = point(f.vortex[1]);
        v2 = point(f.vortex[2]);
        v3 = point(f.vortex[3]);
        v4 = point(f.vortex[4]);
        spinA = point(f.vortexSpin);
        spinB = f.vortexSpin[4];
    }
}
