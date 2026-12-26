//! Cat Cursor — native macOS menu-bar app.
//!
//! A small Rust/AppKit host that:
//!   • owns a transparent, click-through desktop overlay window that spans
//!     every connected display and follows the active Space;
//!   • reads pointer position/buttons with NSEvent polling (no event taps,
//!     no accessibility/input-monitoring prompt);
//!   • hosts the local cat engine inside a WKWebView with a non-persistent
//!     data store, loading only bundled files;
//!   • exposes a menu-bar icon with On / Off, Sound, Tail, and Mode controls.
//!
//! There is no local server, no network access, and no npm/Node runtime.

use std::cell::{Cell, RefCell};
use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol};
use objc2::{define_class, msg_send, sel, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSApplication, NSApplicationActivationPolicy, NSAutoresizingMaskOptions, NSBackingStoreType,
    NSColor, NSControlStateValueOff, NSControlStateValueOn, NSEvent, NSEventModifierFlags, NSImage,
    NSMenu, NSMenuItem, NSScreen, NSStatusBar, NSStatusItem, NSStatusWindowLevel,
    NSVariableStatusItemLength, NSWindow, NSWindowCollectionBehavior, NSWindowStyleMask,
};
use objc2_foundation::{
    ns_string, NSBundle, NSError, NSNumber, NSObjectNSKeyValueCoding, NSPoint, NSRect, NSSize,
    NSString, NSTimer, NSUserDefaults, NSURL,
};
use objc2_web_kit::{
    WKAudiovisualMediaTypes, WKWebView, WKWebViewConfiguration, WKWebsiteDataStore,
};

const DEFAULT_ENABLED_KEY: &str = "catEnabled";
const SOUND_ENABLED_KEY: &str = "soundEnabled";
const PLUME_TAIL_KEY: &str = "plumeTail";
const MODE_KEY: &str = "catModeIdx";
const WEB_DIR_ENV: &str = "CAT_CURSOR_WEB_DIR";

// ── Modes ──────────────────────────────────────────────────────────────────

/// App modes: how the cat follows/behaves relative to the cursor.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Mode {
    Energetic = 0, // direct mouse following (default)
    Lazy = 1,      // mouse following with smoothing lag
    Wonderer = 2,  // follow when moving; wander when still
}

impl Mode {
    fn from_index(index: isize) -> Self {
        match index {
            1 => Mode::Lazy,
            2 => Mode::Wonderer,
            _ => Mode::Energetic,
        }
    }

    fn index(self) -> isize {
        self as isize
    }
}

// ── Pure geometry / input helpers (unit-tested below) ─────────────────────

#[derive(Clone, Copy, Debug, PartialEq)]
struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl Rect {
    fn right(self) -> f64 {
        self.x + self.w
    }
    fn top(self) -> f64 {
        self.y + self.h
    }
    fn union(self, other: Rect) -> Rect {
        let x = self.x.min(other.x);
        let y = self.y.min(other.y);
        let right = self.right().max(other.right());
        let top = self.top().max(other.top());
        Rect {
            x,
            y,
            w: right - x,
            h: top - y,
        }
    }
    fn array(self) -> [f64; 4] {
        [self.x, self.y, self.w, self.h]
    }
}

fn union_rects(rects: &[Rect]) -> Option<Rect> {
    let mut iter = rects.iter().copied();
    let mut acc = iter.next()?;
    for rect in iter {
        acc = acc.union(rect);
    }
    Some(acc)
}

/// Convert a Cocoa screen point (origin bottom-left, y up) into the overlay
/// page's CSS pixel coordinates (origin top-left, y down), clamped to bounds.
fn local_pointer(frame: Rect, mouse_x: f64, mouse_y: f64) -> (f64, f64) {
    let x = (mouse_x - frame.x).clamp(0.0, frame.w.max(0.0));
    let y = (frame.y + frame.h - mouse_y).clamp(0.0, frame.h.max(0.0));
    (x, y)
}

/// JavaScript call carrying the latest pointer, preferences, and mode.
/// `buttons` is the NSEvent.pressedMouseButtons bitmask (1 left, 2 right, 4 other).
fn input_script(x: f64, y: f64, buttons: usize, sound: bool, plume: bool, mode: Mode) -> String {
    format!(
        "window.__catInput&&window.__catInput({:.2},{:.2},{},1,{},{},{});",
        x,
        y,
        buttons,
        u8::from(sound),
        u8::from(plume),
        mode.index()
    )
}

const OFF_SCRIPT: &str = "window.__catOff&&window.__catOff();";

// ── Controller state ──────────────────────────────────────────────────────

define_class! {
    // SAFETY: NSObject has no subclassing requirements; the controller is
    // main-thread-only because it owns AppKit and WebKit objects.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "CatCursorController"]
    #[ivars = Ivars]
    struct AppController;

    impl AppController {
        #[unsafe(method(tick:))]
        fn tick(&self, _timer: &NSTimer) {
            self.on_tick();
        }

        #[unsafe(method(toggleOn:))]
        fn toggle_on(&self, _sender: Option<&AnyObject>) {
            self.set_enabled(true);
        }

        #[unsafe(method(toggleOff:))]
        fn toggle_off(&self, _sender: Option<&AnyObject>) {
            self.set_enabled(false);
        }

        #[unsafe(method(toggleSound:))]
        fn toggle_sound(&self, _sender: Option<&AnyObject>) {
            self.flip_sound();
        }

        #[unsafe(method(selectDefaultTail:))]
        fn select_default_tail(&self, _sender: Option<&AnyObject>) {
            self.set_plume(false);
        }

        #[unsafe(method(selectPlumeTail:))]
        fn select_plume_tail(&self, _sender: Option<&AnyObject>) {
            self.set_plume(true);
        }

        #[unsafe(method(selectEnergetic:))]
        fn select_energetic(&self, _sender: Option<&AnyObject>) {
            self.set_mode(Mode::Energetic);
        }

        #[unsafe(method(selectLazy:))]
        fn select_lazy(&self, _sender: Option<&AnyObject>) {
            self.set_mode(Mode::Lazy);
        }

        #[unsafe(method(selectWonderer:))]
        fn select_wonderer(&self, _sender: Option<&AnyObject>) {
            self.set_mode(Mode::Wonderer);
        }

        #[unsafe(method(quitApp:))]
        fn quit_app(&self, _sender: Option<&AnyObject>) {
            if let Some(mtm) = MainThreadMarker::new() {
                NSApplication::sharedApplication(mtm).terminate(None);
            }
        }
    }
}

unsafe impl NSObjectProtocol for AppController {}

struct State {
    enabled: bool,
    sound: bool,
    plume: bool,
    mode: Mode,
    /// Last union frame applied to the window, as [x, y, w, h].
    frame: [f64; 4],
}

struct Ivars {
    window: Retained<NSWindow>,
    web: Retained<WKWebView>,
    _status_item: Retained<NSStatusItem>,
    on_item: Retained<NSMenuItem>,
    off_item: Retained<NSMenuItem>,
    sound_item: Retained<NSMenuItem>,
    default_tail_item: Retained<NSMenuItem>,
    plume_tail_item: Retained<NSMenuItem>,
    quit_item: Retained<NSMenuItem>,
    mode_energetic_item: Retained<NSMenuItem>,
    mode_lazy_item: Retained<NSMenuItem>,
    mode_wonderer_item: Retained<NSMenuItem>,
    state: RefCell<State>,
    snap_ticks: Cell<u32>,
    poll_timer: RefCell<Option<Retained<NSTimer>>>,
    last_refresh: Cell<Option<Instant>>,
    last_input: Cell<Option<(f64, f64, usize, bool, bool, Mode)>>,
}

impl AppController {
    fn new(mtm: MainThreadMarker) -> Retained<Self> {
        let defaults = NSUserDefaults::standardUserDefaults();
        let enabled = defaults
            .objectForKey(ns_string!(DEFAULT_ENABLED_KEY))
            .map(|_| defaults.boolForKey(ns_string!(DEFAULT_ENABLED_KEY)))
            .unwrap_or(true);
        let sound = defaults
            .objectForKey(ns_string!(SOUND_ENABLED_KEY))
            .map(|_| defaults.boolForKey(ns_string!(SOUND_ENABLED_KEY)))
            .unwrap_or(true);
        let plume = defaults.boolForKey(ns_string!(PLUME_TAIL_KEY));
        let mode = Mode::from_index(defaults.integerForKey(ns_string!(MODE_KEY)));

        let frame = current_screen_frame(mtm);
        let ns_frame = ns_rect(frame);

        // ── WKWebView ────────────────────────────────────────────────────
        let config = unsafe { WKWebViewConfiguration::new(mtm) };
        unsafe {
            config.setWebsiteDataStore(&WKWebsiteDataStore::nonPersistentDataStore(mtm));
            // The pet's voice is ambient; do not require a click inside the
            // page before Web Audio may start.
            config.setMediaTypesRequiringUserActionForPlayback(WKAudiovisualMediaTypes::None);
            let prefs = config.preferences();
            prefs.setJavaScriptCanOpenWindowsAutomatically(false);
            prefs.setTextInteractionEnabled(false);
            prefs.setElementFullscreenEnabled(false);
        }

        let web = unsafe {
            WKWebView::initWithFrame_configuration(mtm.alloc::<WKWebView>(), ns_frame, &config)
        };
        unsafe {
            web.setAllowsMagnification(false);
            web.setAllowsBackForwardNavigationGestures(false);
            web.setAllowsLinkPreview(false);
            if web.respondsToSelector(sel!(setInspectable:)) {
                web.setInspectable(false);
            }
            // WKWebView has no public transparent-background property; KVC on
            // the long-standing `drawsBackground` key keeps the overlay truly
            // see-through. No private calls, no screen recording.
            let no = NSNumber::new_bool(false);
            web.setValue_forKey(Some(&no), ns_string!("drawsBackground"));
        }
        web.setAutoresizingMask(
            NSAutoresizingMaskOptions::ViewWidthSizable
                | NSAutoresizingMaskOptions::ViewHeightSizable,
        );

        // ── Borderless, click-through overlay window ─────────────────────
        let window = unsafe {
            NSWindow::initWithContentRect_styleMask_backing_defer(
                mtm.alloc::<NSWindow>(),
                ns_frame,
                NSWindowStyleMask::Borderless,
                NSBackingStoreType::Buffered,
                false,
            )
        };
        unsafe {
            window.setReleasedWhenClosed(false);
        }
        window.setOpaque(false);
        window.setBackgroundColor(Some(&NSColor::clearColor()));
        window.setHasShadow(false);
        window.setIgnoresMouseEvents(true);
        window.setLevel(NSStatusWindowLevel);
        window.setCollectionBehavior(
            NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::Stationary
                | NSWindowCollectionBehavior::FullScreenAuxiliary
                | NSWindowCollectionBehavior::IgnoresCycle,
        );
        window.setHidesOnDeactivate(false);
        window.setCanHide(false);
        window.setExcludedFromWindowsMenu(true);
        window.setContentView(Some(&web));
        web.setFrame(ns_rect(Rect {
            x: 0.0,
            y: 0.0,
            w: frame.w,
            h: frame.h,
        }));

        let web_dir = resolve_web_dir();
        let html_path = web_dir.join("overlay.html");
        let html_url = NSURL::fileURLWithPath(&NSString::from_str(&path_string(&html_path)));
        let dir_url = NSURL::fileURLWithPath(&NSString::from_str(&path_string(&web_dir)));
        let _navigation = unsafe { web.loadFileURL_allowingReadAccessToURL(&html_url, &dir_url) };

        // ── Menu bar item ────────────────────────────────────────────────
        let status_item =
            NSStatusBar::systemStatusBar().statusItemWithLength(NSVariableStatusItemLength);
        if let Some(button) = status_item.button(mtm) {
            if let Some(image) = NSImage::imageWithSystemSymbolName_accessibilityDescription(
                ns_string!("cat.fill"),
                Some(ns_string!("Cat Cursor")),
            ) {
                image.setTemplate(true);
                button.setImage(Some(&image));
            } else {
                button.setTitle(ns_string!("Cat"));
            }
            button.setToolTip(Some(ns_string!("Cat Cursor")));
        }

        let menu = NSMenu::initWithTitle(mtm.alloc::<NSMenu>(), ns_string!("Cat Cursor"));
        menu.setAutoenablesItems(false);

        let on_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("On"),
                Some(sel!(toggleOn:)),
                ns_string!(""),
            )
        };
        let off_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Off"),
                Some(sel!(toggleOff:)),
                ns_string!(""),
            )
        };
        let sound_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Sound"),
                Some(sel!(toggleSound:)),
                ns_string!(""),
            )
        };
        let tail_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Tail"),
                None,
                ns_string!(""),
            )
        };
        let default_tail_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Default"),
                Some(sel!(selectDefaultTail:)),
                ns_string!(""),
            )
        };
        let plume_tail_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Plume"),
                Some(sel!(selectPlumeTail:)),
                ns_string!(""),
            )
        };
        let tail_menu = NSMenu::initWithTitle(mtm.alloc::<NSMenu>(), ns_string!("Tail"));
        tail_menu.setAutoenablesItems(false);
        tail_menu.addItem(&default_tail_item);
        tail_menu.addItem(&plume_tail_item);
        tail_item.setSubmenu(Some(&tail_menu));

        // Mode menu items
        let mode_energetic_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Energetic"),
                Some(sel!(selectEnergetic:)),
                ns_string!(""),
            )
        };
        let mode_lazy_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Lazy"),
                Some(sel!(selectLazy:)),
                ns_string!(""),
            )
        };
        let mode_wonderer_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Wonderer"),
                Some(sel!(selectWonderer:)),
                ns_string!(""),
            )
        };
        mode_energetic_item.setState(NSControlStateValueOn);
        mode_lazy_item.setState(NSControlStateValueOff);
        mode_wonderer_item.setState(NSControlStateValueOff);

        let mode_menu = NSMenu::initWithTitle(mtm.alloc::<NSMenu>(), ns_string!("Mode"));
        mode_menu.setAutoenablesItems(false);
        mode_menu.addItem(&mode_energetic_item);
        mode_menu.addItem(&mode_lazy_item);
        mode_menu.addItem(&mode_wonderer_item);

        let mode_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Mode"),
                None,
                ns_string!(""),
            )
        };
        mode_item.setSubmenu(Some(&mode_menu));

        let quit_item = unsafe {
            NSMenuItem::initWithTitle_action_keyEquivalent(
                mtm.alloc::<NSMenuItem>(),
                ns_string!("Quit Cat Cursor"),
                Some(sel!(quitApp:)),
                ns_string!("q"),
            )
        };
        quit_item.setKeyEquivalentModifierMask(NSEventModifierFlags::Command);

        menu.addItem(&on_item);
        menu.addItem(&off_item);
        menu.addItem(&NSMenuItem::separatorItem(mtm));
        menu.addItem(&sound_item);
        menu.addItem(&tail_item);
        menu.addItem(&NSMenuItem::separatorItem(mtm));
        menu.addItem(&mode_item);
        menu.addItem(&NSMenuItem::separatorItem(mtm));
        menu.addItem(&quit_item);
        status_item.setMenu(Some(&menu));

        // ── Assemble the controller ──────────────────────────────────────
        let alloc = mtm.alloc::<AppController>();
        let alloc = alloc.set_ivars(Ivars {
            window,
            web,
            _status_item: status_item,
            on_item,
            off_item,
            sound_item,
            default_tail_item,
            plume_tail_item,
            quit_item,
            mode_energetic_item,
            mode_lazy_item,
            mode_wonderer_item,
            state: RefCell::new(State {
                enabled,
                sound,
                plume,
                mode,
                frame: frame.array(),
            }),
            snap_ticks: Cell::new(0),
            poll_timer: RefCell::new(None),
            last_refresh: Cell::new(None),
            last_input: Cell::new(None),
        });
        let controller: Retained<AppController> = unsafe { msg_send![super(alloc), init] };

        // Targets are weak; main holds the controller for the duration of app.run().
        unsafe {
            let target: &AnyObject = &controller;
            for item in [
                &controller.ivars().on_item,
                &controller.ivars().off_item,
                &controller.ivars().sound_item,
                &controller.ivars().default_tail_item,
                &controller.ivars().plume_tail_item,
                &controller.ivars().quit_item,
                &controller.ivars().mode_energetic_item,
                &controller.ivars().mode_lazy_item,
                &controller.ivars().mode_wonderer_item,
            ] {
                item.setTarget(Some(target));
            }
        }
        controller.refresh_menu();

        if enabled {
            controller.start_polling();
            controller.on_tick();
            controller.ivars().window.orderFrontRegardless();
        }
        controller
    }

    fn start_polling(&self) {
        let ivars = self.ivars();
        ivars.last_refresh.set(None);
        ivars.last_input.set(None);
        let timer = unsafe {
            NSTimer::scheduledTimerWithTimeInterval_target_selector_userInfo_repeats(
                1.0 / 60.0,
                self,
                sel!(tick:),
                None,
                true,
            )
        };
        timer.setTolerance(0.003);
        *ivars.poll_timer.borrow_mut() = Some(timer);
    }

    fn refresh_menu(&self) {
        let ivars = self.ivars();
        let st = ivars.state.borrow();
        ivars.on_item.setState(if st.enabled {
            NSControlStateValueOn
        } else {
            NSControlStateValueOff
        });
        ivars.off_item.setState(if st.enabled {
            NSControlStateValueOff
        } else {
            NSControlStateValueOn
        });
        ivars.sound_item.setState(if st.sound {
            NSControlStateValueOn
        } else {
            NSControlStateValueOff
        });
        let (default_mark, plume_mark) = if st.plume {
            (NSControlStateValueOff, NSControlStateValueOn)
        } else {
            (NSControlStateValueOn, NSControlStateValueOff)
        };
        ivars.default_tail_item.setState(default_mark);
        ivars.plume_tail_item.setState(plume_mark);
        // Mode radio checkmarks: only the active one is On
        match st.mode {
            Mode::Energetic => {
                ivars.mode_energetic_item.setState(NSControlStateValueOn);
                ivars.mode_lazy_item.setState(NSControlStateValueOff);
                ivars.mode_wonderer_item.setState(NSControlStateValueOff);
            }
            Mode::Lazy => {
                ivars.mode_energetic_item.setState(NSControlStateValueOff);
                ivars.mode_lazy_item.setState(NSControlStateValueOn);
                ivars.mode_wonderer_item.setState(NSControlStateValueOff);
            }
            Mode::Wonderer => {
                ivars.mode_energetic_item.setState(NSControlStateValueOff);
                ivars.mode_lazy_item.setState(NSControlStateValueOff);
                ivars.mode_wonderer_item.setState(NSControlStateValueOn);
            }
        }
    }

    fn persist(&self) {
        let st = self.ivars().state.borrow();
        let defaults = NSUserDefaults::standardUserDefaults();
        defaults.setBool_forKey(st.enabled, ns_string!(DEFAULT_ENABLED_KEY));
        defaults.setBool_forKey(st.sound, ns_string!(SOUND_ENABLED_KEY));
        defaults.setBool_forKey(st.plume, ns_string!(PLUME_TAIL_KEY));
        defaults.setInteger_forKey(st.mode.index(), ns_string!(MODE_KEY));
    }

    fn set_enabled(&self, enabled: bool) {
        {
            let mut st = self.ivars().state.borrow_mut();
            if st.enabled == enabled {
                return;
            }
            st.enabled = enabled;
        }
        self.persist();
        self.refresh_menu();
        let ivars = self.ivars();
        if enabled {
            self.start_polling();
            self.on_tick();
            ivars.window.orderFrontRegardless();
        } else {
            if let Some(timer) = ivars.poll_timer.borrow_mut().take() {
                timer.invalidate();
            }
            self.eval_js(OFF_SCRIPT);
            ivars.window.orderOut(None);
        }
    }

    fn flip_sound(&self) {
        {
            let mut st = self.ivars().state.borrow_mut();
            st.sound = !st.sound;
        }
        self.persist();
        self.refresh_menu();
    }

    fn set_plume(&self, plume: bool) {
        {
            let mut st = self.ivars().state.borrow_mut();
            if st.plume == plume {
                return;
            }
            st.plume = plume;
        }
        self.persist();
        self.refresh_menu();
        self.on_tick();
    }

    fn set_mode(&self, mode: Mode) {
        {
            let mut st = self.ivars().state.borrow_mut();
            if st.mode == mode {
                return;
            }
            st.mode = mode;
        }
        self.persist();
        self.refresh_menu();
        self.on_tick();
    }

    fn eval_js(&self, script: &str) {
        let js = NSString::from_str(script);
        unsafe {
            self.ivars()
                .web
                .evaluateJavaScript_completionHandler(&js, None);
        }
    }

    fn sync_screen_frame(&self, mtm: MainThreadMarker) -> Rect {
        let frame = current_screen_frame(mtm);
        let changed = {
            let mut st = self.ivars().state.borrow_mut();
            if st.frame == frame.array() {
                false
            } else {
                st.frame = frame.array();
                true
            }
        };
        if changed {
            let ivars = self.ivars();
            ivars.window.setFrame_display(ns_rect(frame), true);
            ivars.web.setFrame(ns_rect(Rect {
                x: 0.0,
                y: 0.0,
                w: frame.w,
                h: frame.h,
            }));
        }
        frame
    }

    fn on_tick(&self) {
        let ivars = self.ivars();
        let enabled = ivars.state.borrow().enabled;
        if !enabled {
            return;
        }
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let now = Instant::now();
        let refresh = ivars
            .last_refresh
            .get()
            .is_none_or(|last| now.duration_since(last) >= Duration::from_secs(1));
        let frame = if refresh {
            ivars.last_refresh.set(Some(now));
            self.sync_screen_frame(mtm)
        } else {
            let [x, y, w, h] = ivars.state.borrow().frame;
            Rect { x, y, w, h }
        };
        let mouse = NSEvent::mouseLocation();
        let (x, y) = local_pointer(frame, mouse.x, mouse.y);
        let buttons = NSEvent::pressedMouseButtons();
        let (sound, plume, mode) = {
            let state = ivars.state.borrow();
            (state.sound, state.plume, state.mode)
        };

        // The overlay owns mode behavior (lazy lag and Perlin-noise wandering),
        // so the host just forwards the raw pointer and selected mode.
        let input = (x, y, buttons, sound, plume, mode);
        if refresh || ivars.last_input.get() != Some(input) {
            ivars.last_input.set(Some(input));
            self.eval_js(&input_script(x, y, buttons, sound, plume, mode));
        }
        self.maybe_snapshot();
    }

    /// Opt-in smoke-test hook: with CAT_CURSOR_SNAPSHOT=/path/out.tiff set,
    /// capture the WKWebView's own pixels once after it has loaded. This uses
    /// the public WKWebView snapshot API and is inert unless the env var is set.
    fn maybe_snapshot(&self) {
        static SNAPSHOT_PATH: OnceLock<Option<String>> = OnceLock::new();
        let Some(path) = SNAPSHOT_PATH.get_or_init(|| std::env::var("CAT_CURSOR_SNAPSHOT").ok())
        else {
            return;
        };
        if path.is_empty() {
            return;
        }
        let ticks = self.ivars().snap_ticks.get();
        self.ivars().snap_ticks.set(ticks.saturating_add(1));
        if ticks != 90 {
            return;
        }
        let path = path.clone();
        let handler = RcBlock::new(move |image: *mut NSImage, _error: *mut NSError| {
            if image.is_null() {
                eprintln!("CAT_CURSOR_SNAPSHOT: snapshot returned no image");
                return;
            }
            let image = unsafe { &*image };
            let wrote = image
                .TIFFRepresentation()
                .map(|tiff| tiff.writeToFile_atomically(&NSString::from_str(&path), true))
                .unwrap_or(false);
            eprintln!("CAT_CURSOR_SNAPSHOT: wrote={wrote} path={path}");
        });
        unsafe {
            self.ivars()
                .web
                .takeSnapshotWithConfiguration_completionHandler(None, &handler);
        }
    }
}

// ── AppKit / path helpers ─────────────────────────────────────────────────

fn ns_rect(rect: Rect) -> NSRect {
    NSRect {
        origin: NSPoint {
            x: rect.x,
            y: rect.y,
        },
        size: NSSize {
            width: rect.w,
            height: rect.h,
        },
    }
}

fn current_screen_frame(mtm: MainThreadMarker) -> Rect {
    let screens = NSScreen::screens(mtm);
    let count = screens.count();
    let mut rects = Vec::with_capacity(count);
    for i in 0..count {
        let f = screens.objectAtIndex(i).frame();
        rects.push(Rect {
            x: f.origin.x,
            y: f.origin.y,
            w: f.size.width,
            h: f.size.height,
        });
    }
    union_rects(&rects).unwrap_or(Rect {
        // Fallback for the unlikely case of no attached displays.
        x: 0.0,
        y: 0.0,
        w: 1440.0,
        h: 900.0,
    })
}

fn path_string(path: &std::path::Path) -> String {
    path.to_string_lossy().into_owned()
}

fn resolve_web_dir() -> PathBuf {
    if let Some(resource_path) = NSBundle::mainBundle().resourcePath() {
        let candidate = PathBuf::from(resource_path.to_string()).join("web");
        if candidate.join("overlay.html").is_file() {
            return candidate;
        }
    }
    if let Ok(dir) = std::env::var(WEB_DIR_ENV) {
        let candidate = PathBuf::from(dir);
        if candidate.join("overlay.html").is_file() {
            return candidate;
        }
    }
    let fallback = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("dist/web");
    if fallback.join("overlay.html").is_file() {
        return fallback;
    }
    fallback
}

fn main() {
    let Some(mtm) = MainThreadMarker::new() else {
        eprintln!("cat-cursor must run on the main thread");
        std::process::exit(1);
    };

    let app = NSApplication::sharedApplication(mtm);
    app.setActivationPolicy(NSApplicationActivationPolicy::Accessory);

    // Kept alive by the repeating NSTimer scheduled in AppController::new.
    let _controller = AppController::new(mtm);

    app.run();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rect_union_spans_negative_and_positive_displays() {
        let rects = [
            Rect {
                x: 0.0,
                y: 0.0,
                w: 1440.0,
                h: 900.0,
            },
            Rect {
                x: -1280.0,
                y: 200.0,
                w: 1280.0,
                h: 720.0,
            },
            Rect {
                x: 100.0,
                y: -400.0,
                w: 1000.0,
                h: 500.0,
            },
        ];
        let u = union_rects(&rects).unwrap();
        assert_eq!(
            u,
            Rect {
                x: -1280.0,
                y: -400.0,
                w: 2720.0,
                h: 1320.0
            }
        );
    }

    #[test]
    fn union_of_nothing_is_none() {
        assert_eq!(union_rects(&[]), None);
    }

    #[test]
    fn pointer_coordinates_flip_y_and_clamp() {
        let frame = Rect {
            x: -100.0,
            y: 50.0,
            w: 1440.0,
            h: 900.0,
        };
        // Top-left of the window in Cocoa coordinates.
        assert_eq!(local_pointer(frame, -100.0, 950.0), (0.0, 0.0));
        // Bottom-right.
        assert_eq!(local_pointer(frame, 1340.0, 50.0), (1440.0, 900.0));
        // Center.
        assert_eq!(local_pointer(frame, 620.0, 500.0), (720.0, 450.0));
        // Outside the union clamps to the edges.
        assert_eq!(local_pointer(frame, -500.0, 2000.0), (0.0, 0.0));
        assert_eq!(local_pointer(frame, 9999.0, -500.0), (1440.0, 900.0));
    }

    #[test]
    fn input_script_carries_pointer_buttons_preferences_and_mode() {
        let s = input_script(640.126, 420.004, 1, true, false, Mode::Wonderer);
        assert_eq!(
            s,
            "window.__catInput&&window.__catInput(640.13,420.00,1,1,1,0,2);"
        );
        let s = input_script(0.0, 0.0, 0, false, true, Mode::Lazy);
        assert_eq!(
            s,
            "window.__catInput&&window.__catInput(0.00,0.00,0,1,0,1,1);"
        );
    }

    #[test]
    fn mode_indices_round_trip_and_default_to_energetic() {
        for mode in [Mode::Energetic, Mode::Lazy, Mode::Wonderer] {
            assert_eq!(Mode::from_index(mode.index()), mode);
        }
        assert_eq!(Mode::from_index(-1), Mode::Energetic);
        assert_eq!(Mode::from_index(3), Mode::Energetic);
    }

    #[test]
    fn off_script_is_guarded() {
        assert_eq!(OFF_SCRIPT, "window.__catOff&&window.__catOff();");
    }
}
