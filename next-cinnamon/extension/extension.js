const Main = imports.ui.main;
const St = imports.gi.St;
const Gio = imports.gi.Gio;
const Clutter = imports.gi.Clutter;
const Mainloop = imports.mainloop;
const PopupMenu = imports.ui.popupMenu;
const GLib = imports.gi.GLib;
const ByteArray = imports.byteArray;
const Tweener = imports.ui.tweener;

let state = null;
let editSignal = 0;
let contextSignal = 0;
let desktopOverride = null;
let startupTimer = 0;
let enabled = false;

// Position relative to the top-left corner of panel 1's monitor (logical pixels).
let pagerPreferences = {x: 0, y: 0, locked: true};

function preferencesPath() {
    return GLib.build_filenamev([GLib.get_user_config_dir(), 'next-panel-gaps', 'pager.json']);
}

function loadPreferences() {
    pagerPreferences = {x: 0, y: 0, locked: true};
    if (!GLib.file_test(preferencesPath(), GLib.FileTest.EXISTS)) return;
    try {
        let [ok, bytes] = GLib.file_get_contents(preferencesPath());
        if (!ok) return;
        let saved = JSON.parse(ByteArray.toString(bytes));
        if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
            pagerPreferences.x = Math.max(0, saved.x);
            pagerPreferences.y = Math.max(0, saved.y);
        }
        pagerPreferences.locked = saved.locked !== false;
    } catch (error) { global.logError(error); }
}

function savePreferences() {
    try {
        GLib.mkdir_with_parents(GLib.path_get_dirname(preferencesPath()), 448);
        GLib.file_set_contents(preferencesPath(), JSON.stringify(pagerPreferences));
    } catch (error) { global.logError(error); }
}

function makeGrip(kind) {
    let grip = new St.Bin({reactive: true, can_focus: true,
        accessible_name: 'Collapse or expand; right click for settings',
        style: 'width: 22px; margin: 3px 4px; background-color: #454545; ' +
               'border: 1px solid #171717; border-top-color: #aaaaaa; ' +
               'border-left-color: #999999; border-radius: 2px;'});
    grip.set_child(makeTileIcon(kind));
    return grip;
}

function makeSlide(parent, children, index) {
    let content = new St.BoxLayout({reactive: false});
    let slider = new St.Bin({reactive: false, x_fill: false, y_fill: false,
        x_align: St.Align.START, y_align: St.Align.MIDDLE,
        clip_to_allocation: true});
    let record = {parent: parent, children: children, index: index,
        actor: slider, content: content, collapsed: false, signal: 0};
    // Keep the original applets alive and preserve their order for restoration.
    for (let child of children) {
        parent.remove_child(child);
        content.add_child(child);
    }
    slider.set_child(content);
    parent.insert_child_at_index(slider, index);
    return record;
}

function toggleSlide(record, changed) {
    Tweener.removeTweens(record.actor);
    Tweener.removeTweens(record.content);
    let [, natural] = record.content.get_preferred_width(-1);
    let current = record.actor.width;
    record.collapsed = !record.collapsed;
    if (record.grip) {
        if (record.collapsed) record.grip.show();
        else record.grip.hide();
    }
    record.actor.show();
    record.actor.set_width(Math.max(0, current));
    let finish = () => {
        if (record.collapsed) record.actor.hide();
        else record.actor.set_width(-1);
        if (changed) changed();
    };
    Tweener.addTween(record.content, {
        opacity: record.collapsed ? 0 : 255,
        translation_x: record.collapsed ? -16 : 0,
        time: 0.18, transition: 'easeOutQuad'
    });
    Tweener.addTween(record.actor, {
        width: record.collapsed ? 0 : natural,
        time: 0.18, transition: 'easeOutQuad', onComplete: finish
    });
}

function restoreSlide(record) {
    if (!record) return;
    Tweener.removeTweens(record.actor);
    Tweener.removeTweens(record.content);
    if (record.signal) record.actor.disconnect(record.signal);
    for (let [offset, child] of record.children.entries()) {
        if (child.get_parent() === record.content) {
            record.content.remove_child(child);
            record.parent.insert_child_at_index(child, record.index + offset);
        }
    }
    record.actor.destroy();
}

function addSideControl(panel, parent, right) {
    let original = parent.get_children();
    let children = original;
    let pinned = [];
    let index = 0;
    if (!right) {
        pinned = original.filter(actor => actor._delegate &&
            actor._delegate._uuid === 'menu@cinnamon.org');
        if (pinned.length !== 1)
            throw new Error('Exactly one start menu is required in the left panel region');
        children = original.filter(actor => !(actor._delegate &&
            ['menu@cinnamon.org', 'separator@cinnamon.org'].includes(actor._delegate._uuid)));
        if (!children.length) throw new Error('No shortcut applets found after the start menu');
        index = original.indexOf(children[0]);
        if (children.some((actor, offset) => original[index + offset] !== actor))
            throw new Error('Keep the start menu and separator before the shortcut group');
    } else {
        let clocks = original.filter(actor => actor._delegate &&
            actor._delegate._uuid === 'calendar@cinnamon.org');
        if (clocks.length !== 1)
            throw new Error('Exactly one calendar clock is required in the right panel region');
        // Keep the clock and the edge's show-desktop corner outside the slider.
        pinned = original.filter(actor => actor._delegate &&
            ['calendar@cinnamon.org', 'cornerbar@cinnamon.org'].includes(actor._delegate._uuid));
        children = original.filter(actor => !pinned.includes(actor));
        if (!children.length) throw new Error('No status applets found before the clock');
        index = original.indexOf(children[0]);
        if (children.some((actor, offset) => original[index + offset] !== actor) ||
            index !== 0)
            throw new Error('Keep status applets before the calendar clock and corner bar');
    }
    let record = {grip: null, slide: null, menu: null, pinned: pinned};
    state.sides.push(record);
    record.slide = makeSlide(parent, children, index);
    let grip = makeGrip(right ? 'status' : 'launcher');
    record.grip = grip;
    record.slide.grip = grip;
    parent.insert_child_at_index(grip, right ? index + 1 : index);
    grip.hide();
    record.menu = new PopupMenu.PopupMenu(parent, 0.5, St.Side.TOP);
    Main.uiGroup.add_actor(record.menu.actor);
    record.menu.actor.hide();
    record.menuManager = new PopupMenu.PopupMenuManager({actor: parent});
    record.menuManager.addMenu(record.menu);
    record.menu.addAction('折りたたむ／展開', () => toggleSlide(record.slide));
    record.menu.addAction('パネル設定メニュー', () => {
        record.menu.close();
        let [x] = parent.get_transformed_position();
        panel._context_menu.shiftToPosition(x);
        panel._context_menu.toggle();
    });
    grip.connect('button-press-event', (actor, event) => {
        if (event.get_button() === 1) toggleSlide(record.slide);
        else if (event.get_button() === 3) record.menu.toggle();
        return Clutter.EVENT_STOP;
    });
}

function endPagerDrag(record, cancel) {
    if (!record.drag) return;
    let drag = record.drag;
    record.drag = null;
    if (drag.signal) global.stage.disconnect(drag.signal);
    try { Main.popModal(record.actor); } catch (error) { global.logError(error); }
    if (cancel) {
        pagerPreferences.x = drag.originalX;
        pagerPreferences.y = drag.originalY;
        record.position();
    }
    savePreferences();
}

function startPagerDrag(record, panel, event, clickToPlace) {
    if (record.drag || !Main.pushModal(record.actor)) return;
    let [x, y] = event.get_coords();
    let [actorX, actorY] = record.actor.get_transformed_position();
    let drag = {
        x: x, y: y, actorX: actorX, actorY: actorY,
        originalX: pagerPreferences.x, originalY: pagerPreferences.y, signal: 0,
        clickToPlace: !!clickToPlace
    };
    record.drag = drag;
    try {
        drag.signal = global.stage.connect('captured-event', (stage, next) => {
            try {
                let type = next.type();
                if (type === Clutter.EventType.MOTION) {
                    let [nx, ny] = next.get_coords();
                    let monitor = global.display.get_monitor_geometry(panel.monitorIndex);
                    let scale = global.ui_scale || 1;
                    pagerPreferences.x = Math.max(0, Math.min(
                        drag.actorX + nx - drag.x - monitor.x,
                        monitor.width - record.actor.width)) / scale;
                    pagerPreferences.y = Math.max(0, Math.min(
                        drag.actorY + ny - drag.y - monitor.y,
                        monitor.height - record.actor.height)) / scale;
                    record.position();
                } else if ((!drag.clickToPlace && type === Clutter.EventType.BUTTON_RELEASE) ||
                           (drag.clickToPlace && type === Clutter.EventType.BUTTON_PRESS &&
                            next.get_button() === 1)) {
                    endPagerDrag(record, false);
                } else if (type === Clutter.EventType.KEY_PRESS &&
                           next.get_key_symbol() === Clutter.KEY_Escape) {
                    endPagerDrag(record, true);
                }
            } catch (error) {
                endPagerDrag(record, true);
                global.logError(error);
            }
            return Clutter.EVENT_STOP;
        });
    } catch (error) {
        endPagerDrag(record, true);
        throw error;
    }
}

let extensionDirectory = null;
function init(metadata) { extensionDirectory = metadata.path; }

function makeTileIcon(kind) {
    let path = GLib.build_filenamev([extensionDirectory, 'icons', kind + '.svg']);
    return new St.Icon({
        gicon: new Gio.FileIcon({file: Gio.File.new_for_path(path)}),
        icon_size: 20, reactive: false
    });
}

function expandDesktop() {
    let service = Main.cinnamonDBusService;
    if (!service || typeof service.GetMonitorWorkRect !== 'function' ||
        typeof service.EmitMonitorsChanged !== 'function')
        throw new Error('Desktop geometry service was not found');
    let original = service.GetMonitorWorkRect;
    let replacement = function(index) {
        let rect = original.call(this, index);
        let logical = global.display.xinerama_index_to_logical_index(index);
        let panel = Main.panelManager.getPanels().find(p => p && p.panelId === 1);
        if (!panel || panel.monitorIndex !== logical) return rect;
        let monitor = global.display.get_monitor_geometry(logical);
        // Expand downwards only. Keep the real WM work area and struts untouched.
        return [rect[0], rect[1], rect[2], monitor.y + monitor.height - rect[1]];
    };
    desktopOverride = {service: service, original: original, replacement: replacement};
    service.GetMonitorWorkRect = replacement;
    service.EmitMonitorsChanged();
}

function restoreDesktop() {
    if (!desktopOverride) return;
    let saved = desktopOverride;
    desktopOverride = null;
    if (saved.service.GetMonitorWorkRect === saved.replacement) {
        saved.service.GetMonitorWorkRect = saved.original;
        saved.service.EmitMonitorsChanged();
    }
}

function restore() {
    if (!state) return;
    let saved = state;
    state = null;
    let chrome = Main.layoutManager._chrome;
    for (let side of (saved.sides || []).reverse()) {
        try {
            if (side.menu) side.menu.destroy();
            if (side.grip) side.grip.destroy();
            restoreSlide(side.slide);
        } catch (error) { global.logError(error); }
    }
    restorePager(saved);
    if (saved.center) {
        try {
            saved.center.actor.set_style(saved.center.style);
            saved.center.actor.reactive = saved.center.reactive;
        } catch (error) { global.logError(error); }
    }
    if (saved.handle) {
        try { saved.handle.destroy(); }
        catch (error) { global.logError(error); }
    }
    for (let item of saved.boxes.reverse()) {
        try {
            Main.layoutManager.untrackChrome(item.actor);
            item.actor.reactive = item.reactive;
        } catch (error) { global.logError(error); }
    }
    try {
        saved.actor.reactive = saved.reactive;
        chrome.modifyActorParams(saved.actor, {affectsInputRegion: saved.input});
    } catch (error) { global.logError(error); }
}

function floatPager(panel) {
    // Move the actual applet, not just its visual position. An empty center box
    // no longer asks Cinnamon to reserve half the panel for each side.
    let candidates = panel._centerBox.get_children().filter(actor =>
        actor._delegate && actor._delegate._uuid === 'workspace-switcher@cinnamon.org');
    if (candidates.length !== 1)
        throw new Error('Move exactly one workspace switcher to the center of panel 1 first');
    let pager = candidates[0];
    let source = panel._centerBox;
    let floating = new St.BoxLayout({
        reactive: true,
        style_class: 'panel-bottom',
        style: 'background-color: #303030; border: 1px solid #171717; ' +
               'border-top-color: #707070; border-left-color: #606060; ' +
               'border-radius: 2px; padding: 0px 4px;'
    });
    let record = {
        actor: floating, pager: pager, source: source,
        index: source.get_children().indexOf(pager),
        registered: false, signals: [], idle: 0,
        grip: null, menu: null, menuManager: null, drag: null, position: null,
        slide: null, moveIdle: 0
    };
    state.pager = record;
    let grip = new St.Bin({reactive: true, can_focus: true,
        accessible_name: 'Pager: move or lock',
        style: 'width: 22px; margin: 3px 4px 3px 0px; ' +
               'border: 1px solid #171717; border-top-color: #aaaaaa; ' +
               'border-left-color: #999999; border-radius: 2px;'});
    record.grip = grip;
    grip.set_child(makeTileIcon('pager'));
    floating.add_child(grip);
    function updateGrip() {
        grip.set_style('width: 22px; margin: 3px 4px 3px 0px; ' +
            'border: 1px solid #171717; border-top-color: #aaaaaa; ' +
            'border-left-color: #999999; border-radius: 2px; ' +
            'background-color: ' + (pagerPreferences.locked ? '#454545;' : '#245a81;'));
    }
    record.menu = new PopupMenu.PopupMenu(floating, 0.5, St.Side.TOP);
    Main.uiGroup.add_actor(record.menu.actor);
    record.menu.actor.hide();
    record.menuManager = new PopupMenu.PopupMenuManager({actor: floating});
    record.menuManager.addMenu(record.menu);
    record.menu.addAction('移動（左クリックで配置・Escで取消）', () => {
        pagerPreferences.locked = false;
        updateGrip();
        savePreferences();
        if (record.moveIdle) Mainloop.source_remove(record.moveIdle);
        record.moveIdle = Mainloop.idle_add(() => {
            record.moveIdle = 0;
            let [x, y] = global.get_pointer();
            startPagerDrag(record, panel, {get_coords: () => [x, y]}, true);
            return false;
        });
    });
    record.menu.addAction('固定（現在の位置を保存）', () => {
        pagerPreferences.locked = true;
        updateGrip();
        savePreferences();
    });
    record.menu.addAction('折りたたむ／展開', () => {
        toggleSlide(record.slide, record.position);
    });
    grip.connect('button-press-event', (actor, event) => {
        if (event.get_button() === 3) {
            record.menu.toggle();
        } else if (event.get_button() === 1) {
            if (record.slide) toggleSlide(record.slide, record.position);
        }
        return Clutter.EVENT_STOP;
    });
    updateGrip();
    source.remove_child(pager);
    floating.add_child(pager);
    record.slide = makeSlide(floating, [pager], 1);
    record.slide.grip = grip;
    grip.hide();
    Main.layoutManager.addChrome(floating, {
        affectsInputRegion: true, affectsStruts: false,
        visibleInFullscreen: false
    });
    record.registered = true;
    function position() {
        let monitor = global.display.get_monitor_geometry(panel.monitorIndex);
        // The pager stays at its fixed monitor-relative coordinates.
        let scale = global.ui_scale || 1;
        let natural = floating.get_children().reduce((width, child) =>
            width + (child.visible ? child.get_preferred_width(-1)[1] : 0), 0) + 10 * scale;
        let width = Math.min(Math.ceil(natural), monitor.width);
        let height = Math.max(Math.round(panel.actor.height), 32 * scale);
        if (floating.width !== width || floating.height !== height)
            floating.set_size(width, height);
        let x = Math.round(monitor.x + Math.max(0,
            Math.min(pagerPreferences.x * scale, monitor.width - width)));
        let y = Math.round(monitor.y + Math.max(0,
            Math.min(pagerPreferences.y * scale, monitor.height - height)));
        if (floating.x !== x || floating.y !== y) floating.set_position(x, y);
        floating.visible = panel.actor.visible;
    }
    record.position = position;
    record.slide.signal = record.slide.actor.connect('notify::width', queuePosition);
    function queuePosition() {
        if (record.idle) return;
        record.idle = Mainloop.idle_add(() => {
            record.idle = 0;
            try { position(); } catch (error) { global.logError(error); }
            return false;
        });
    }
    for (let [object, signal] of [
        [panel.actor, 'notify::allocation'],
        [panel.actor, 'notify::visible'],
        [pager, 'notify::allocation'],
        [Main.layoutManager, 'monitors-changed']
    ]) {
        record.signals.push([object, object.connect(signal, queuePosition)]);
    }
    panel.actor.queue_relayout();
    queuePosition();
}

function restorePager(saved) {
    let record = saved.pager;
    if (!record) return;
    if (record.moveIdle) Mainloop.source_remove(record.moveIdle);
    endPagerDrag(record, false);
    restoreSlide(record.slide);
    if (record.menu) {
        try { record.menu.destroy(); } catch (error) { global.logError(error); }
    }
    if (record.idle) Mainloop.source_remove(record.idle);
    for (let [object, id] of record.signals) {
        try { object.disconnect(id); } catch (error) { global.logError(error); }
    }
    // Never destroy the original applet along with its temporary container.
    try {
        let parent = record.pager.get_parent();
        if (parent === record.actor) {
            parent.remove_child(record.pager);
            record.source.insert_child_at_index(record.pager, record.index);
        }
    } catch (error) { global.logError(error); }
    try {
        if (record.registered) Main.layoutManager.removeChrome(record.actor);
        record.actor.destroy();
        saved.actor.queue_relayout();
    } catch (error) { global.logError(error); }
}

function apply() {
    if (state || global.settings.get_boolean('panel-edit-mode')) return;
    let panel = Main.panelManager.getPanels().find(p => p && p.panelId === 1);
    if (!panel) throw new Error('Panel 1 was not found');
    if (!panel._context_menu || !panel._context_menu.shiftToPosition)
        throw new Error('Panel context menu was not found');
    let chrome = Main.layoutManager._chrome;
    let index = chrome._findActor(panel.actor);
    if (index < 0) throw new Error('Panel input registration was not found');
    let boxes = [panel._leftBox, panel._rightBox];
    if (boxes.some(box => !box || chrome._findActor(box) >= 0))
        throw new Error('Unexpected panel structure; no changes applied');
    state = {
        actor: panel.actor,
        reactive: panel.actor.reactive,
        input: chrome._trackedActors[index].affectsInputRegion,
        boxes: [],
        handle: null,
        pager: null,
        center: null,
        sides: []
    };
    try {
        floatPager(panel);
        // Cinnamon allocates the entire gap to the empty center box. It must
        // neither paint that rectangle nor register it as an input region.
        if (panel._centerBox.get_n_children() !== 0)
            throw new Error('Unexpected extra applets in the central panel region');
        state.center = {
            actor: panel._centerBox,
            style: panel._centerBox.get_style(),
            reactive: panel._centerBox.reactive
        };
        panel._centerBox.reactive = false;
        panel._centerBox.set_style('background-color: transparent; ' +
            'background-image: none; background-gradient-direction: none; ' +
            'border: none; box-shadow: none; margin: 0px; padding: 0px;');
        addSideControl(panel, panel._leftBox, false);
        addSideControl(panel, panel._rightBox, true);
        for (let box of boxes) {
            let reactive = box.reactive;
            Main.layoutManager.trackChrome(box, {
                affectsInputRegion: true,
                affectsStruts: false
            });
            state.boxes.push({actor: box, reactive: reactive});
            box.reactive = true;
        }
        panel.actor.reactive = false;
        chrome.modifyActorParams(panel.actor, {affectsInputRegion: false});
    } catch (error) {
        restore();
        throw error;
    }
}

function panelAppletsReady() {
    if (Main.runState !== Main.RunState.RUNNING) return false;
    let panel = Main.panelManager.getPanels().find(p => p && p.panelId === 1);
    if (!panel || !panel._context_menu) return false;
    let boxes = {left: panel._leftBox, center: panel._centerBox, right: panel._rightBox};
    let expected = new Map();
    for (let entry of global.settings.get_strv('enabled-applets')) {
        let parts = entry.split(':');
        if (parts[0] !== 'panel1') continue;
        let key = parts[1] + ':' + parts[3];
        expected.set(key, (expected.get(key) || 0) + 1);
    }
    let actual = new Map();
    for (let side of Object.keys(boxes)) {
        if (!boxes[side]) return false;
        for (let actor of boxes[side].get_children()) {
            if (!actor._delegate || !actor._delegate._uuid) continue;
            let key = side + ':' + actor._delegate._uuid;
            actual.set(key, (actual.get(key) || 0) + 1);
        }
    }
    for (let [key, count] of expected) {
        if ((actual.get(key) || 0) < count) return false;
    }
    return expected.size > 0;
}

function enable() {
    if (enabled) return;
    enabled = true;
    if (panelAppletsReady()) {
        startWhenReady();
        return;
    }
    // Do not treat applets that are still loading as an invalid panel layout.
    let attempts = 0;
    startupTimer = Mainloop.timeout_add(250, () => {
        if (!enabled) { startupTimer = 0; return false; }
        try {
            if (panelAppletsReady()) {
                startupTimer = 0;
                startWhenReady();
                return false;
            }
            if (++attempts >= 240) {
                startupTimer = 0;
                global.logError(new Error('[next-panel-gaps] Panel applets were not ready after 60 seconds; extension left inactive'));
                return false;
            }
        } catch (error) {
            startupTimer = 0;
            disable();
            global.logError(error);
            return false;
        }
        return true;
    });
}

function startWhenReady() {
    try {
        loadPreferences();
        expandDesktop();
        apply();
        // Normal right click opens the region menu. Shift+right click bypasses
        // this handler and preserves each applet's original context menu.
        contextSignal = global.stage.connect('captured-event', (stage, event) => {
            if (!state || (state.pager && state.pager.drag) ||
                event.type() !== Clutter.EventType.BUTTON_PRESS ||
                event.get_button() !== 3 ||
                (event.get_state() & Clutter.ModifierType.SHIFT_MASK))
                return Clutter.EVENT_PROPAGATE;
            let regions = state.sides.map(side => ({actor: side.slide.parent, menu: side.menu}));
            if (state.pager) regions.push({actor: state.pager.actor, menu: state.pager.menu});
            if (regions.some(region => region.menu.isOpen)) return Clutter.EVENT_PROPAGATE;
            let [px, py] = event.get_coords();
            // The start menu and calendar retain their native right-click menus.
            for (let side of state.sides) {
                for (let pinned of side.pinned) {
                    if (!pinned.get_paint_visibility()) continue;
                    let [x, y] = pinned.get_transformed_position();
                    let [w, h] = pinned.get_transformed_size();
                    if (px >= x && px < x + w && py >= y && py < y + h)
                        return Clutter.EVENT_PROPAGATE;
                }
            }
            for (let region of regions) {
                if (!region.actor.get_paint_visibility()) continue;
                let [x, y] = region.actor.get_transformed_position();
                let [w, h] = region.actor.get_transformed_size();
                if (px >= x && px < x + w && py >= y && py < y + h) {
                    region.menu.toggle();
                    return Clutter.EVENT_STOP;
                }
            }
            return Clutter.EVENT_PROPAGATE;
        });
        editSignal = global.settings.connect('changed::panel-edit-mode', () => {
            try {
                if (global.settings.get_boolean('panel-edit-mode')) restore();
                else apply();
            } catch (error) { global.logError(error); }
        });
    } catch (error) {
        disable();
        throw error;
    }
}

function disable() {
    enabled = false;
    if (startupTimer) {
        Mainloop.source_remove(startupTimer);
        startupTimer = 0;
    }
    if (contextSignal) {
        global.stage.disconnect(contextSignal);
        contextSignal = 0;
    }
    if (editSignal) {
        global.settings.disconnect(editSignal);
        editSignal = 0;
    }
    restore();
    restoreDesktop();
}
