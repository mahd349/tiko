# -*- coding: utf-8 -*-
"""TikoChi Desktop Widget — image-first flame companion with Windows autostart."""
import json, sys, os, time, math, threading, queue, socket, webbrowser
from pathlib import Path
import tkinter as tk

IS_WIN = os.name == "nt"
FROZEN = getattr(sys, "frozen", False)
APP_DIR = Path(sys.executable).parent if FROZEN else Path(__file__).resolve().parent
LIB_DIR = Path(r"D:\project\library")
if LIB_DIR.exists():
    sys.path.insert(0, str(LIB_DIR))
MOODS = APP_DIR / "moods"

CFG_PATH = APP_DIR / "tiko_widget_config.json"
API_KEY = "AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8"
PROJECT = "tiko-76324"
SITE = "https://tiko-chi.vercel.app/"
MAGIC = "#010203"
ART_BASE = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/widgetArt/" % PROJECT
ART_DIRTY = threading.Event()

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUN_NAME = "TikoChiWidget"

DEFAULTS = {
    "code": "", "file": "", "x": None, "y": None, "size": 84,
    "anim": True, "remind": True, "time": "20:00",
    "quiet": True, "qfrom": 23, "qto": 7,
    "snooze_until": 0, "last_reminded": "", "topmost": True,
    "autostart": False, "autostart_asked": False
}

try:
    import arabic_reshaper
    try:
        from bidi.algorithm import get_display
    except Exception:
        from bidi import get_display
    def shape(t): return get_display(arabic_reshaper.reshape(str(t)))
    HAS_FA = True
except Exception:
    def shape(t): return str(t)
    HAS_FA = False


def label(fa_text, en_text):
    return shape(fa_text) if HAS_FA else en_text


def load_cfg():
    c = dict(DEFAULTS)
    try:
        c.update(json.loads((APP_DIR / "tiko-widget-config.json").read_text(encoding="utf-8")))
    except Exception:
        pass
    try:
        c.update(json.loads(CFG_PATH.read_text(encoding="utf-8")))
    except Exception:
        pass
    try:
        c["size"] = max(48, min(160, int(c.get("size", 84))))
    except Exception:
        c["size"] = 84
    return c


def save_cfg(c):
    try:
        CFG_PATH.write_text(json.dumps(c, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


CFG = load_cfg()
Q = queue.Queue()
STOP = threading.Event()

try:
    _lock = socket.socket()
    _lock.bind(("127.0.0.1", 8756))
except OSError:
    sys.exit(0)


# ---------------- autostart ----------------
def autostart_cmd():
    if FROZEN:
        return '"%s"' % str(Path(sys.executable).resolve())
    py = Path(sys.executable)
    pw = py.with_name("pythonw.exe")
    exe = pw if pw.exists() else py
    return '"%s" "%s"' % (str(exe), str(Path(__file__).resolve()))


def autostart_active():
    if not IS_WIN:
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            val, _ = winreg.QueryValueEx(k, RUN_NAME)
        return bool(val)
    except Exception:
        return False


def autostart_set(on):
    if not IS_WIN:
        return False
    try:
        import winreg
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            if on:
                winreg.SetValueEx(k, RUN_NAME, 0, winreg.REG_SZ, autostart_cmd())
            else:
                try:
                    winreg.DeleteValue(k, RUN_NAME)
                except FileNotFoundError:
                    pass
        return True
    except Exception:
        return False


def autostart_sync():
    """اگر پوشه جابه‌جا شده، مسیر ورودی استارتاپ را اصلاح کن."""
    if not IS_WIN or not CFG.get("autostart"):
        return
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_READ) as k:
            cur, _ = winreg.QueryValueEx(k, RUN_NAME)
        if cur != autostart_cmd():
            autostart_set(True)
    except Exception:
        autostart_set(True)


# ---------------- data ----------------
def fs_value(v):
    if "stringValue" in v: return v["stringValue"]
    if "integerValue" in v: return int(v["integerValue"])
    if "doubleValue" in v: return float(v["doubleValue"])
    if "booleanValue" in v: return bool(v["booleanValue"])
    if "mapValue" in v: return {k: fs_value(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "arrayValue" in v: return [fs_value(x) for x in v["arrayValue"].get("values", [])]
    return None


def normalize(raw, source):
    s = raw.get("summary") if isinstance(raw.get("summary"), dict) else raw
    return {
        "remaining": int(s.get("remaining") or 0),
        "total": int(s.get("total") or 0),
        "streak": int(s.get("currentStreak") or 0),
        "best": int(s.get("bestStreak") or raw.get("bestStreak") or 0),
        "allDone": bool(s.get("allDone")),
        "next": str(s.get("nextName") or ""),
        "level": int(raw.get("level") or s.get("level") or 0),
        "updatedAt": int(raw.get("updatedAt") or 0),
        "source": source
    }


def read_local():
    p = CFG.get("file") or ""
    if not p: return None
    path = Path(p)
    if path.is_dir(): path = path / "tiko-state.json"
    if not path.exists(): return None
    return normalize(json.loads(path.read_text(encoding="utf-8")), "file")


def read_cloud():
    code = (CFG.get("code") or "").strip()
    if not code: return None
    import urllib.request
    url = ("https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/desktopLinks/%s?key=%s"
           % (PROJECT, code, API_KEY))
    with urllib.request.urlopen(url, timeout=20) as r:
        doc = json.loads(r.read().decode("utf-8"))
    return normalize({k: fs_value(v) for k, v in doc.get("fields", {}).items()}, "cloud")


def sync_art():
    import urllib.request, base64
    try:
        MOODS.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(ART_BASE + "index?key=" + API_KEY, timeout=20) as r:
            doc = json.loads(r.read().decode("utf-8"))
        fields = {k: fs_value(v) for k, v in doc.get("fields", {}).items()}
        moods = fields.get("moods") or {}
        mf = MOODS / "art.json"
        try:
            local = json.loads(mf.read_text(encoding="utf-8"))
        except Exception:
            local = {}
        changed = False
        for name, meta in moods.items():
            stamp = int((meta or {}).get("updatedAt") or 0)
            path = MOODS / (name + ".png")
            if local.get(name) == stamp and path.exists():
                continue
            with urllib.request.urlopen(ART_BASE + name + "?key=" + API_KEY, timeout=40) as r2:
                d2 = json.loads(r2.read().decode("utf-8"))
            f2 = {k: fs_value(v) for k, v in d2.get("fields", {}).items()}
            raw = base64.b64decode(f2.get("data") or "")
            if not raw:
                continue
            path.write_bytes(raw)
            local[name] = stamp
            changed = True
        for name in list(local.keys()):
            if name not in moods:
                p = MOODS / (name + ".png")
                if p.exists():
                    try: p.unlink()
                    except Exception: pass
                local.pop(name, None)
                changed = True
        mf.write_text(json.dumps(local), encoding="utf-8")
        if changed:
            ART_DIRTY.set()
    except Exception:
        pass


def worker():
    art_tick = 0
    while not STOP.is_set():
        if art_tick <= 0:
            sync_art()
            art_tick = 30
        art_tick -= 1
        st = None
        try: st = read_local()
        except Exception: st = None
        if st is None:
            try: st = read_cloud()
            except Exception: st = None
        if st is not None: Q.put(st)
        time.sleep(5 if CFG.get("file") else 60)


def mood_of(d, hour):
    if d is None: return "sleepy"
    if d["total"] == 0: return "calm"
    if d["best"] >= 3 and d["streak"] == 0 and d["remaining"] > 0: return "frozen"
    if d["allDone"]: return "proud"
    if (hour >= 21 or hour < 4) and d["remaining"] == d["total"]: return "worried"
    if hour >= 22 or hour < 5: return "sleepy"
    if hour >= 18 and d["remaining"] <= 2 and d["streak"] > 0: return "worried"
    if d["remaining"] == 1: return "excited"
    return "calm"


def message(d, hour):
    if d is None: return ("هنوز وصل نشده‌ام.", "Not connected yet.")
    if d["total"] == 0: return ("هنوز عادتی نساختی.", "No habits yet.")
    if d["allDone"]: return ("آفرین! امروز کامل شد.", "All done today!")
    n = str(d["remaining"])
    if d["best"] >= 3 and d["streak"] == 0:
        return ("زنجیره پاره شد؛ از امروز دوباره شروع کن.", "The chain broke — start again today.")
    if (hour >= 21 or hour < 4) and d["remaining"] == d["total"]:
        return ("یه کاری بکن، این‌قدر تنبل نباش!", "Come on, do something!")
    return (n + " کار تا پایان امروز مونده.", n + " things left for today.")


def bez(p0, p1, p2, p3, n=9):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append((u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
                    u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]))
    return out


DROP = (bez((0,-22),(9,-9),(13,-1),(13,7)) + bez((13,7),(13,16),(7,21),(0,21)) +
        bez((0,21),(-7,21),(-13,16),(-13,7)) + bez((-13,7),(-13,-1),(-9,-9),(0,-22)))
SPARK = (bez((0,-4),(2,-2),(2.5,0),(1.5,2)) + bez((1.5,2),(0.8,3.4),(-0.8,3.4),(-1.5,2)) +
         bez((-1.5,2),(-2.5,0),(-2,-2),(0,-4)))
HOOD = (bez((48,26),(60,30),(66,40),(64,50)) + bez((64,50),(62,58),(54,64),(48,68)) +
        bez((48,68),(42,64),(34,58),(32,50)) + bez((32,50),(30,40),(36,30),(48,26)))
SWIRL_R = bez((18,82),(26,90),(46,92),(62,86)) + bez((62,86),(48,94),(26,92),(18,82))
SWIRL_B = bez((78,82),(70,90),(50,92),(34,86)) + bez((34,86),(48,94),(70,92),(78,82))

RED, RED2, BLUE, BLUE2, DARK = "#ff3b45", "#ff7a4a", "#1e9bff", "#5adcff", "#090719"

EYES = {
    "calm":   [[(37,49),(46,45.5),(45,50.5),(38.5,51.5)], [(59,49),(50,45.5),(51,50.5),(57.5,51.5)]],
    "proud":  [[(37,49),(46,45.5),(45,50.5),(38.5,51.5)], [(59,49),(50,45.5),(51,50.5),(57.5,51.5)]],
    "excited":[[(37,48.5),(46,44.5),(45,50.5),(38.5,51.5)], [(59,48.5),(50,44.5),(51,50.5),(57.5,51.5)]],
    "worried":[[(39,49.5),(45,47.5),(44.5,50.5),(40,51)], [(57,49.5),(51,47.5),(51.5,50.5),(56,51)]],
    "sleepy": [[(38,49),(46,47.5),(45,50.5),(38.5,51)], [(58,49),(50,47.5),(51,50.5),(57.5,51)]],
    "frozen": [[(38,50),(46,48.5),(45.5,51),(38.5,51.5)], [(58,50),(50,48.5),(50.5,51),(57.5,51.5)]]
}


class Widget:
    def __init__(self):
        self.size = int(CFG.get("size", 84))
        self.win = self.size + 16
        self.root = tk.Tk()
        self.root.overrideredirect(True)
        self.root.configure(bg=MAGIC)
        self.root.attributes("-topmost", bool(CFG.get("topmost", True)))
        try: self.root.attributes("-transparentcolor", MAGIC)
        except tk.TclError: pass
        self.cv = tk.Canvas(self.root, width=self.win, height=self.win, bg=MAGIC, highlightthickness=0, bd=0)
        self.cv.pack()
        x, y = CFG.get("x"), CFG.get("y")
        if x is None or y is None:
            x = self.root.winfo_screenwidth() - self.win - 26
            y = self.root.winfo_screenheight() - self.win - 90
        self.root.geometry("%dx%d+%d+%d" % (self.win, self.win, int(x), int(y)))
        self.data = None
        self.t = 0.0
        self.drag = None
        self.img_cache = {}
        self.photo = None
        self.menu_obj = None

        self.cv.bind("<Button-1>", self.down)
        self.cv.bind("<B1-Motion>", self.move)
        self.cv.bind("<ButtonRelease-1>", self.up)
        self.cv.bind("<Double-Button-1>", lambda e: webbrowser.open(SITE))
        self.cv.bind("<Button-3>", self.menu)

        threading.Thread(target=worker, daemon=True).start()
        self.tick()
        self.root.after(700, self.ask_autostart)

    def down(self, e):
        self.drag = (e.x_root, e.y_root, self.root.winfo_x(), self.root.winfo_y())

    def move(self, e):
        if not self.drag: return
        sx, sy, ox, oy = self.drag
        self.root.geometry("+%d+%d" % (ox + e.x_root - sx, oy + e.y_root - sy))

    def up(self, e):
        self.drag = None
        CFG["x"] = self.root.winfo_x()
        CFG["y"] = self.root.winfo_y()
        save_cfg(CFG)

    def build_menu(self):
        m = tk.Menu(self.root, tearoff=0)
        m.add_command(label=label("باز کردن تیکوچی", "Open TikoChi"), command=lambda: webbrowser.open(SITE))
        m.add_command(label=label("تنظیمات", "Settings"), command=self.settings)
        auto_on = autostart_active()
        m.add_command(
            label=(label("✓ اجرای خودکار با ویندوز", "✓ Start with Windows") if auto_on
                   else label("اجرای خودکار با ویندوز", "Start with Windows")),
            command=self.toggle_autostart)
        m.add_separator()
        m.add_command(label=label("یک ساعت ساکت شو", "Quiet for 1 hour"), command=lambda: self.snooze(3600))
        m.add_command(label=label("تا فردا ساکت شو", "Quiet until tomorrow"), command=self.snooze_morning)
        m.add_separator()
        m.add_command(label=label("خروج", "Exit"), command=self.quit)
        return m

    def menu(self, e):
        self.menu_obj = self.build_menu()
        try: self.menu_obj.tk_popup(e.x_root, e.y_root)
        finally: self.menu_obj.grab_release()

    def toggle_autostart(self):
        want = not autostart_active()
        ok = autostart_set(want)
        CFG["autostart"] = bool(want and ok)
        CFG["autostart_asked"] = True
        save_cfg(CFG)
        if ok:
            self.popup(label("اجرای خودکار روشن شد.", "Autostart enabled.") if want
                       else label("اجرای خودکار خاموش شد.", "Autostart disabled."), seconds=6000)
        else:
            self.popup(label("ویندوز اجازه نداد.", "Windows refused."), seconds=6000)

    def ask_autostart(self):
        if not IS_WIN or CFG.get("autostart_asked"):
            return
        CFG["autostart_asked"] = True
        save_cfg(CFG)
        box = tk.Toplevel(self.root)
        box.overrideredirect(True)
        box.attributes("-topmost", True)
        box.configure(bg="#0b1020")
        w, h = 320, 150
        box.geometry("%dx%d+%d+%d" % (w, h, max(10, self.root.winfo_x() - 140), max(10, self.root.winfo_y() - 165)))
        tk.Label(box, text=label("هر بار که ویندوز روشن می‌شود، من هم خودم بیایم؟",
                                 "Should I start automatically with Windows?"),
                 bg="#0b1020", fg="#f8fafc", font=("Tahoma", 9),
                 wraplength=280, justify="center").pack(pady=(16, 6))
        tk.Label(box, text=label("هر وقت خواستی از راست‌کلیک خاموشش کن.", "You can turn it off from right-click."),
                 bg="#0b1020", fg="#73809a", font=("Tahoma", 8), wraplength=280).pack()
        row = tk.Frame(box, bg="#0b1020")
        row.pack(pady=12)

        def yes():
            ok = autostart_set(True)
            CFG["autostart"] = bool(ok)
            save_cfg(CFG)
            box.destroy()

        def no():
            CFG["autostart"] = False
            save_cfg(CFG)
            box.destroy()

        tk.Button(row, text=label("بله", "Yes"), command=yes, bg="#8b5cf6", fg="#fff",
                  relief="flat", width=9, font=("Tahoma", 9)).pack(side="left", padx=5)
        tk.Button(row, text=label("نه", "No"), command=no, bg="#1b2440", fg="#aab6ce",
                  relief="flat", width=9, font=("Tahoma", 9)).pack(side="left", padx=5)
        box.after(25000, no)

    def snooze(self, sec):
        CFG["snooze_until"] = int(time.time()) + sec
        save_cfg(CFG)

    def snooze_morning(self):
        lt = time.localtime()
        day = lt.tm_mday + (1 if lt.tm_hour >= 7 else 0)
        CFG["snooze_until"] = int(time.mktime((lt.tm_year, lt.tm_mon, day, 7, 0, 0, 0, 0, -1)))
        save_cfg(CFG)

    def quit(self):
        STOP.set()
        try: _lock.close()
        except Exception: pass
        self.root.destroy()

    def settings(self):
        win = tk.Toplevel(self.root)
        win.title("TikoChi")
        win.configure(bg="#0b1020")
        win.attributes("-topmost", True)
        win.geometry("360x372")
        f = ("Tahoma", 9)
        vars_ = {}
        rows = [("code", "کد اتصال", "Pairing code"),
                ("file", "مسیر فایل محلی", "Local file path"),
                ("time", "ساعت یادآوری", "Reminder time"),
                ("size", "اندازه", "Size")]
        for i, (k, fa_t, en_t) in enumerate(rows):
            tk.Label(win, text=label(fa_t, en_t), bg="#0b1020", fg="#aab6ce", font=f).place(x=14, y=10 + i * 50)
            v = tk.StringVar(value=str(CFG.get(k, "")))
            tk.Entry(win, textvariable=v, bg="#111830", fg="#f8fafc", insertbackground="#f8fafc",
                     relief="flat", width=44).place(x=14, y=30 + i * 50)
            vars_[k] = v
        anim = tk.BooleanVar(value=bool(CFG.get("anim", True)))
        rem = tk.BooleanVar(value=bool(CFG.get("remind", True)))
        top = tk.BooleanVar(value=bool(CFG.get("topmost", True)))
        auto = tk.BooleanVar(value=autostart_active())
        opts = [(anim, "انیمیشن", "Motion"), (rem, "یادآوری", "Remind"), (top, "روی صفحه", "On top")]
        for i, (var, fa_t, en_t) in enumerate(opts):
            tk.Checkbutton(win, text=label(fa_t, en_t), variable=var, bg="#0b1020", fg="#f8fafc",
                           selectcolor="#111830", activebackground="#0b1020", activeforeground="#fff",
                           font=f, relief="flat").place(x=14 + i * 112, y=212)
        tk.Checkbutton(win, text=label("اجرای خودکار هنگام روشن شدن ویندوز", "Start automatically with Windows"),
                       variable=auto, bg="#0b1020", fg="#a5f3fc", selectcolor="#111830",
                       activebackground="#0b1020", activeforeground="#fff",
                       font=f, relief="flat").place(x=14, y=246)
        tk.Label(win, text=label("بدون دسترسی ادمین؛ فقط در حساب خودت ثبت می‌شود.",
                                 "No admin rights; current user only."),
                 bg="#0b1020", fg="#73809a", font=("Tahoma", 8)).place(x=14, y=274)

        def save():
            for k, v in vars_.items(): CFG[k] = v.get().strip()
            try: CFG["size"] = max(48, min(160, int(CFG["size"])))
            except Exception: CFG["size"] = 84
            CFG["anim"] = bool(anim.get())
            CFG["remind"] = bool(rem.get())
            CFG["topmost"] = bool(top.get())
            ok = autostart_set(bool(auto.get()))
            CFG["autostart"] = bool(auto.get() and ok)
            CFG["autostart_asked"] = True
            save_cfg(CFG)
            win.destroy()
            self.quit()
            try:
                import subprocess
                if FROZEN:
                    subprocess.Popen([sys.executable])
                else:
                    subprocess.Popen([sys.executable, str(Path(__file__).resolve())])
            except Exception:
                pass

        tk.Button(win, text=label("ذخیره", "Save"), command=save, bg="#8b5cf6", fg="#fff",
                  relief="flat", width=14, font=f).place(x=14, y=316)
        tk.Button(win, text=label("بستن", "Close"), command=win.destroy, bg="#1b2440", fg="#aab6ce",
                  relief="flat", width=10, font=f).place(x=200, y=316)

    def image(self, mood):
        key = (mood, self.size)
        if key in self.img_cache: return self.img_cache[key]
        img = None
        for name in (mood + ".png", "flame.png", "calm.png"):
            p = MOODS / name
            if p.exists():
                try:
                    im = tk.PhotoImage(file=str(p))
                    fac = max(1, int(round(im.width() / float(self.size))))
                    if fac > 1: im = im.subsample(fac, fac)
                    img = im
                    break
                except Exception:
                    img = None
        self.img_cache[key] = img
        return img

    def vector(self, mood, pct):
        cv = self.cv
        s = self.size / 96.0
        cx = self.win / 2.0
        cy = self.win / 2.0 + (math.sin(self.t * 1.6) * 1.6 if CFG.get("anim") else 0)

        def mp(p): return (cx + (p[0] - 48) * s, cy + (p[1] - 48) * s)

        def drop(tx, ty, rot, sc, color):
            a = math.radians(rot)
            ca, sa = math.cos(a), math.sin(a)
            pts = []
            for (px, py) in DROP:
                x, y = px * sc, py * sc
                pts.append(mp((x * ca - y * sa + tx, x * sa + y * ca + ty)))
            cv.create_polygon([v for p in pts for v in p], fill=color, outline="")

        def poly(points, color):
            cv.create_polygon([v for p in points for v in mp(p)], fill=color, outline="")

        sway = math.sin(self.t * 2.0) * 1.2 if CFG.get("anim") else 0
        poly(SWIRL_R, RED)
        poly(SWIRL_B, BLUE)
        drop(44, 74, 180, 0.55, RED)
        drop(52, 74, 180, 0.55, BLUE)
        drop(44 - sway, 18, -10, 0.9, RED)
        drop(36 - sway, 34, -24, 0.95, RED)
        drop(30 - sway, 46, -38, 0.7, RED)
        drop(40 - sway, 40, -14, 0.45, RED2)
        drop(52 + sway, 14, 8, 1.05, BLUE)
        drop(60 + sway, 34, 24, 0.95, BLUE)
        drop(66 + sway, 46, 38, 0.7, BLUE)
        drop(56 + sway, 40, 14, 0.45, BLUE2)
        poly(HOOD, DARK)
        drop(52, 62, 150, 0.4, BLUE)
        for eye in EYES.get(mood, EYES["calm"]):
            poly(eye, "#ffffff")
        if mood == "worried":
            for a, b in [((38, 44), (45, 45.8)), ((58, 44), (51, 45.8))]:
                p1, p2 = mp(a), mp(b)
                cv.create_line(p1[0], p1[1], p2[0], p2[1], fill="#ffffff", width=max(1, int(s * 1.4)))
        if mood == "excited" or CFG.get("anim"):
            for (tx, ty, rot, sc, col) in [(22, 26, -20, 1.0, RED), (74, 24, 20, 1.0, BLUE),
                                           (18, 60, -30, 0.7, RED2), (78, 58, 30, 0.7, BLUE2)]:
                a = math.radians(rot)
                ca, sa = math.cos(a), math.sin(a)
                pts = []
                for (px, py) in SPARK:
                    x, y = px * sc, py * sc
                    pts.append(mp((x * ca - y * sa + tx, x * sa + y * ca + ty)))
                cv.create_polygon([v for p in pts for v in p], fill=col, outline="")
        r = self.size * 0.52
        box = (cx - r, cy - r, cx + r, cy + r)
        cv.create_arc(*box, start=90, extent=-359.9, style="arc", outline="#1e2740", width=2)
        if pct > 0:
            cv.create_arc(*box, start=90, extent=-360 * pct, style="arc",
                          outline=("#22c55e" if mood == "proud" else "#8b5cf6"), width=2)

    def draw(self, mood, pct):
        self.cv.delete("all")
        img = self.image(mood)
        if img is not None:
            self.photo = img
            self.cv.create_image(self.win / 2, self.win / 2, image=img)
            r = self.size * 0.54
            cx = cy = self.win / 2
            self.cv.create_arc(cx - r, cy - r, cx + r, cy + r, start=90, extent=-359.9,
                               style="arc", outline="#1e2740", width=2)
            if pct > 0:
                self.cv.create_arc(cx - r, cy - r, cx + r, cy + r, start=90, extent=-360 * pct,
                                   style="arc", outline=("#22c55e" if mood == "proud" else "#8b5cf6"), width=2)
        else:
            self.vector(mood, pct)

    def tick(self):
        try:
            while True:
                self.data = Q.get_nowait()
        except queue.Empty:
            pass
        if ART_DIRTY.is_set():
            self.img_cache.clear()
            ART_DIRTY.clear()
        self.t += 0.12
        hour = time.localtime().tm_hour
        d = self.data
        pct = 0.0
        if d and d["total"]:
            pct = max(0.0, min(1.0, (d["total"] - d["remaining"]) / d["total"]))
        self.draw(mood_of(d, hour), pct)
        self.maybe_remind(hour)
        self.root.after(140, self.tick)

    def popup(self, text, seconds=20000):
        pop = tk.Toplevel(self.root)
        pop.overrideredirect(True)
        pop.attributes("-topmost", True)
        pop.configure(bg="#0b1020")
        pop.geometry("280x110+%d+%d" % (max(10, self.root.winfo_x() - 100), max(10, self.root.winfo_y() - 120)))
        tk.Label(pop, text=text, bg="#0b1020", fg="#f8fafc",
                 font=("Tahoma", 9), wraplength=250, justify="center").pack(pady=(16, 8))
        tk.Button(pop, text=label("باشه", "OK"), command=pop.destroy, bg="#8b5cf6", fg="#fff",
                  relief="flat", width=10, font=("Tahoma", 9)).pack()
        pop.after(seconds, pop.destroy)

    def maybe_remind(self, hour):
        if not CFG.get("remind") or not self.data: return
        if int(time.time()) < int(CFG.get("snooze_until") or 0): return
        if CFG.get("quiet"):
            a, b = int(CFG.get("qfrom", 23)), int(CFG.get("qto", 7))
            if (a > b and (hour >= a or hour < b)) or (a <= b and a <= hour < b): return
        d = self.data
        if d["remaining"] <= 0: return
        lt = time.localtime()
        today = "%04d-%02d-%02d" % (lt.tm_year, lt.tm_mon, lt.tm_mday)
        if CFG.get("last_reminded") == today: return
        hh, mm = (CFG.get("time") or "20:00").split(":")
        if (lt.tm_hour, lt.tm_min) < (int(hh), int(mm)): return
        CFG["last_reminded"] = today
        save_cfg(CFG)
        fa_t, en_t = message(d, hour)
        self.popup(label(fa_t, en_t))

    def run(self):
        self.root.mainloop()


if __name__ == "__main__":
    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    autostart_sync()
    Widget().run()
