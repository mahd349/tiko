# -*- coding: utf-8 -*-
"""TikoChi Desktop Widget — always-on-top flame companion. No heavy deps."""
import json, sys, time, math, threading, queue, socket, webbrowser
from pathlib import Path
import tkinter as tk

APP_DIR = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent
LIB_DIR = Path(r"D:\project\library")
if LIB_DIR.exists():
    sys.path.insert(0, str(LIB_DIR))

CFG_PATH = APP_DIR / "tiko_widget_config.json"
API_KEY = "AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8"
PROJECT = "tiko-76324"
SITE = "https://tiko-chi.vercel.app/"
MAGIC = "#010203"
W, H = 184, 214

DEFAULTS = {
    "code": "", "file": "", "x": None, "y": None, "size": 108,
    "anim": True, "remind": True, "time": "20:00",
    "quiet": True, "qfrom": 23, "qto": 7,
    "snooze_until": 0, "last_reminded": "", "topmost": True
}

try:
    import arabic_reshaper
    from bidi.algorithm import get_display
    def fa(t): return get_display(arabic_reshaper.reshape(str(t)))
except Exception:
    def fa(t): return str(t)

def digits(t):
    return str(t).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))

def load_cfg():
    try:
        return dict(DEFAULTS, **json.loads(CFG_PATH.read_text(encoding="utf-8")))
    except Exception:
        return dict(DEFAULTS)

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


def fs_value(v):
    if "stringValue" in v: return v["stringValue"]
    if "integerValue" in v: return int(v["integerValue"])
    if "doubleValue" in v: return float(v["doubleValue"])
    if "booleanValue" in v: return bool(v["booleanValue"])
    if "timestampValue" in v: return v["timestampValue"]
    if "mapValue" in v: return {k: fs_value(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "arrayValue" in v: return [fs_value(x) for x in v["arrayValue"].get("values", [])]
    return None


def normalize(raw, source):
    s = raw.get("summary") if isinstance(raw.get("summary"), dict) else raw
    return {
        "remaining": int(s.get("remaining") or 0),
        "total": int(s.get("total") or 0),
        "streak": int(s.get("currentStreak") or 0),
        "allDone": bool(s.get("allDone")),
        "next": str(s.get("nextName") or ""),
        "level": int(raw.get("level") or s.get("level") or 0),
        "updatedAt": int(raw.get("updatedAt") or 0),
        "time": str(raw.get("time") or CFG.get("time") or "20:00"),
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
    fields = {k: fs_value(v) for k, v in doc.get("fields", {}).items()}
    return normalize(fields, "cloud")


def worker():
    while not STOP.is_set():
        st = None
        try:
            st = read_local()
        except Exception:
            st = None
        if st is None:
            try:
                st = read_cloud()
            except Exception:
                st = None
        if st is not None:
            Q.put(st)
        time.sleep(5 if CFG.get("file") else 60)


def bucket(d, hour):
    if d is None: return "offline"
    if d["total"] == 0: return "empty"
    if d["allDone"]: return "done-morning" if hour < 12 else "done"
    if (hour >= 21 or hour < 4) and d["remaining"] == d["total"]: return "sharp"
    if hour >= 22 or hour < 5: return "late"
    if hour >= 18 and d["remaining"] <= 2 and d["streak"] > 0: return "risk"
    if d["remaining"] == 1: return "almost"
    if hour < 12: return "morning"
    if hour < 17: return "noon"
    return "evening"


def message(d, hour):
    b = bucket(d, hour)
    n = digits(d["remaining"]) if d else "۰"
    s = digits(d["streak"]) if d else "۰"
    return {
        "offline": "هنوز به تیکوچی وصل نشده‌ام.",
        "empty": "هنوز عادتی نساختی. شروع کنیم؟",
        "done-morning": "چه پرانرژی! امروز رو زود بستی.",
        "done": "آفرین! امروز کامل شد.",
        "sharp": "یه کاری بکن، این‌قدر تنبل نباش!",
        "late": "شب شده و " + n + " تا مونده. یکیش رو ببند.",
        "risk": "استریک " + s + " روزه در خطره! " + n + " تا مونده.",
        "almost": "فقط یکی مونده! تمومش کن.",
        "morning": "صبح بخیر! " + n + " کار برای امروز.",
        "noon": n + " تا مونده. یکیش رو ببند.",
        "evening": "عصر شد؛ " + n + " تا مونده."
    }.get(b, "")


def mood_of(d, hour):
    b = bucket(d, hour)
    if b in ("done", "done-morning"): return "proud"
    if b == "sharp": return "angry"
    if b == "late": return "sleepy"
    if b == "risk": return "worried"
    if b == "almost": return "excited"
    if b == "offline": return "sleepy"
    return "calm"


class Widget:
    def __init__(self):
        self.root = tk.Tk()
        self.root.overrideredirect(True)
        self.root.configure(bg=MAGIC)
        self.root.attributes("-topmost", bool(CFG.get("topmost", True)))
        try:
            self.root.attributes("-transparentcolor", MAGIC)
        except tk.TclError:
            pass
        self.cv = tk.Canvas(self.root, width=W, height=H, bg=MAGIC, highlightthickness=0, bd=0)
        self.cv.pack()
        x = CFG.get("x"); y = CFG.get("y")
        if x is None or y is None:
            x = self.root.winfo_screenwidth() - W - 24
            y = self.root.winfo_screenheight() - H - 80
        self.root.geometry("%dx%d+%d+%d" % (W, H, int(x), int(y)))
        self.data = None
        self.t = 0.0
        self.drag = None
        self.font = ("Vazirmatn", 9) if "Vazirmatn" in self.root.tk.call("font", "families") else ("Tahoma", 9)

        self.cv.bind("<Button-1>", self.down)
        self.cv.bind("<B1-Motion>", self.move)
        self.cv.bind("<ButtonRelease-1>", self.up)
        self.cv.bind("<Double-Button-1>", lambda e: webbrowser.open(SITE))
        self.cv.bind("<Button-3>", self.menu)

        m = tk.Menu(self.root, tearoff=0)
        m.add_command(label=fa("باز کردن تیکوچی"), command=lambda: webbrowser.open(SITE))
        m.add_command(label=fa("تنظیمات اتصال"), command=self.settings)
        m.add_command(label=fa("یک ساعت ساکت شو"), command=lambda: self.snooze(3600))
        m.add_command(label=fa("تا فردا ساکت شو"), command=self.snooze_morning)
        m.add_separator()
        m.add_command(label=fa("خروج"), command=self.quit)
        self.menu_obj = m

        threading.Thread(target=worker, daemon=True).start()
        self.tick()

    def down(self, e): self.drag = (e.x_root, e.y_root, self.root.winfo_x(), self.root.winfo_y())
    def move(self, e):
        if not self.drag: return
        sx, sy, ox, oy = self.drag
        self.root.geometry("+%d+%d" % (ox + e.x_root - sx, oy + e.y_root - sy))
    def up(self, e):
        self.drag = None
        CFG["x"] = self.root.winfo_x(); CFG["y"] = self.root.winfo_y()
        save_cfg(CFG)
    def menu(self, e):
        try: self.menu_obj.tk_popup(e.x_root, e.y_root)
        finally: self.menu_obj.grab_release()
    def snooze(self, sec):
        CFG["snooze_until"] = int(time.time()) + sec; save_cfg(CFG)
    def snooze_morning(self):
        lt = time.localtime()
        target = time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday + (1 if lt.tm_hour >= 7 else 0), 7, 0, 0, 0, 0, -1))
        CFG["snooze_until"] = int(target); save_cfg(CFG)
    def quit(self):
        STOP.set(); self.root.destroy()

    def settings(self):
        win = tk.Toplevel(self.root)
        win.title("TikoChi")
        win.configure(bg="#0b1020")
        win.attributes("-topmost", True)
        win.geometry("340x300")
        vars_ = {}
        rows = [("code", "کد اتصال"), ("file", "مسیر فایل محلی"), ("time", "ساعت یادآوری")]
        for i, (k, label) in enumerate(rows):
            tk.Label(win, text=fa(label), bg="#0b1020", fg="#aab6ce", font=self.font).place(x=14, y=14 + i * 52)
            v = tk.StringVar(value=str(CFG.get(k, "")))
            tk.Entry(win, textvariable=v, bg="#111830", fg="#f8fafc", insertbackground="#f8fafc",
                     relief="flat", width=42).place(x=14, y=36 + i * 52)
            vars_[k] = v
        anim = tk.BooleanVar(value=bool(CFG.get("anim", True)))
        rem = tk.BooleanVar(value=bool(CFG.get("remind", True)))
        top = tk.BooleanVar(value=bool(CFG.get("topmost", True)))
        for i, (var, label) in enumerate([(anim, "انیمیشن"), (rem, "یادآوری"), (top, "همیشه روی صفحه")]):
            tk.Checkbutton(win, text=fa(label), variable=var, bg="#0b1020", fg="#f8fafc",
                           selectcolor="#111830", activebackground="#0b1020", activeforeground="#fff",
                           font=self.font, relief="flat").place(x=14 + i * 108, y=182)
        def save():
            for k, v in vars_.items(): CFG[k] = v.get().strip()
            CFG["anim"] = bool(anim.get()); CFG["remind"] = bool(rem.get()); CFG["topmost"] = bool(top.get())
            save_cfg(CFG)
            self.root.attributes("-topmost", CFG["topmost"])
            win.destroy()
        tk.Button(win, text=fa("ذخیره"), command=save, bg="#8b5cf6", fg="#fff",
                  relief="flat", width=14, font=self.font).place(x=14, y=232)
        tk.Button(win, text=fa("بستن"), command=win.destroy, bg="#1b2440", fg="#aab6ce",
                  relief="flat", width=10, font=self.font).place(x=180, y=232)

    def flame(self, mood, pct):
        cv = self.cv; cv.delete("all")
        s = float(CFG.get("size", 108))
        cx, cy = W / 2, 76
        bob = math.sin(self.t * 1.6) * 2 if CFG.get("anim") else 0
        cy += bob
        def pts(seq, dx=0.0):
            return [(cx + (p[0] + dx) * s, cy + p[1] * s) for p in seq]
        red = [(-0.04, -0.50), (-0.22, -0.22), (-0.34, 0.02), (-0.30, 0.26), (-0.14, 0.42),
               (0.00, 0.30), (-0.10, 0.10), (-0.12, -0.16)]
        blue = [(0.04, -0.56), (0.22, -0.24), (0.34, 0.00), (0.30, 0.26), (0.14, 0.42),
                (0.00, 0.30), (0.10, 0.08), (0.12, -0.18)]
        hood = [(0.00, -0.20), (0.16, -0.02), (0.13, 0.20), (0.00, 0.32), (-0.13, 0.20), (-0.16, -0.02)]
        sway = math.sin(self.t * 2.0) * 0.012 if CFG.get("anim") else 0
        cv.create_polygon(pts(red, -sway), fill="#ff304d", outline="", smooth=True)
        cv.create_polygon(pts(blue, sway), fill="#168bff", outline="", smooth=True)
        cv.create_polygon(pts(hood), fill="#090719", outline="", smooth=True)
        e = 0.055 * s
        if mood == "sleepy":
            cv.create_line(cx - 0.11 * s, cy + 0.03 * s, cx - 0.03 * s, cy + 0.04 * s, fill="#fff", width=2)
            cv.create_line(cx + 0.03 * s, cy + 0.04 * s, cx + 0.11 * s, cy + 0.03 * s, fill="#fff", width=2)
        elif mood == "angry":
            cv.create_polygon(cx - 0.13 * s, cy - 0.02 * s, cx - 0.02 * s, cy + 0.05 * s,
                              cx - 0.03 * s, cy + 0.09 * s, cx - 0.13 * s, cy + 0.04 * s, fill="#fff", outline="")
            cv.create_polygon(cx + 0.13 * s, cy - 0.02 * s, cx + 0.02 * s, cy + 0.05 * s,
                              cx + 0.03 * s, cy + 0.09 * s, cx + 0.13 * s, cy + 0.04 * s, fill="#fff", outline="")
        elif mood == "worried":
            cv.create_polygon(cx - 0.12 * s, cy + 0.01 * s, cx - 0.03 * s, cy + 0.04 * s,
                              cx - 0.04 * s, cy + 0.08 * s, cx - 0.12 * s, cy + 0.06 * s, fill="#fff", outline="")
            cv.create_polygon(cx + 0.12 * s, cy + 0.01 * s, cx + 0.03 * s, cy + 0.04 * s,
                              cx + 0.04 * s, cy + 0.08 * s, cx + 0.12 * s, cy + 0.06 * s, fill="#fff", outline="")
        else:
            h = e * (1.3 if mood == "excited" else 1.0)
            cv.create_polygon(cx - 0.12 * s, cy, cx - 0.02 * s, cy - h * 0.4,
                              cx - 0.03 * s, cy + h, cx - 0.12 * s, cy + h * 0.7, fill="#fff", outline="")
            cv.create_polygon(cx + 0.12 * s, cy, cx + 0.02 * s, cy - h * 0.4,
                              cx + 0.03 * s, cy + h, cx + 0.12 * s, cy + h * 0.7, fill="#fff", outline="")
        if mood == "excited" and CFG.get("anim"):
            for i, (dx, dy, col) in enumerate([(-0.36, -0.34, "#ff6038"), (0.36, -0.30, "#34d5ff")]):
                r = 2 + math.sin(self.t * 3 + i) * 1
                cv.create_oval(cx + dx * s - r, cy + dy * s - r, cx + dx * s + r, cy + dy * s + r, fill=col, outline="")
        ring = "#22c55e" if mood == "proud" else "#8b5cf6"
        cv.create_arc(cx - 0.46 * s, cy - 0.46 * s, cx + 0.46 * s, cy + 0.46 * s,
                      start=90, extent=-359.9, style="arc", outline="#1e2740", width=3)
        if pct > 0:
            cv.create_arc(cx - 0.46 * s, cy - 0.46 * s, cx + 0.46 * s, cy + 0.46 * s,
                          start=90, extent=-360 * pct, style="arc", outline=ring, width=3)

    def bubble(self, text, sub):
        cv = self.cv
        cv.create_rectangle(8, 142, W - 8, 202, fill="#0b1020", outline="#2a3350")
        cv.create_text(W / 2, 163, text=fa(text), fill="#f8fafc", font=self.font, width=W - 26, justify="center")
        cv.create_text(W / 2, 191, text=fa(sub), fill="#73809a", font=("Tahoma", 8), width=W - 26)

    def tick(self):
        try:
            while True:
                self.data = Q.get_nowait()
        except queue.Empty:
            pass
        self.t += 0.12
        hour = time.localtime().tm_hour
        d = self.data
        pct = 0.0
        if d and d["total"]:
            pct = max(0.0, min(1.0, (d["total"] - d["remaining"]) / d["total"]))
        self.flame(mood_of(d, hour), pct)
        if d is None:
            self.bubble("هنوز وصل نشده‌ام", "راست‌کلیک ← تنظیمات اتصال")
        else:
            age = time.time() * 1000 - d["updatedAt"] if d["updatedAt"] else 0
            sub = ("سطح " + digits(d["level"]) + " · " if d["level"] else "") + digits(d["remaining"]) + " کار مانده"
            if age > 36 * 3600 * 1000:
                sub = "آخرین به‌روزرسانی: " + digits(int(age / 3600000)) + " ساعت پیش"
            self.bubble(message(d, hour), sub)
        self.maybe_remind(hour)
        self.root.after(120, self.tick)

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
        CFG["last_reminded"] = today; save_cfg(CFG)
        pop = tk.Toplevel(self.root)
        pop.overrideredirect(True)
        pop.attributes("-topmost", True)
        pop.configure(bg="#0b1020")
        pop.geometry("300x120+%d+%d" % (self.root.winfo_x() - 120, self.root.winfo_y() - 130))
        tk.Label(pop, text=fa(message(d, hour)), bg="#0b1020", fg="#f8fafc",
                 font=self.font, wraplength=270, justify="center").pack(pady=(16, 8))
        tk.Button(pop, text=fa("باشه"), command=pop.destroy, bg="#8b5cf6", fg="#fff",
                  relief="flat", width=10, font=self.font).pack()
        pop.after(20000, pop.destroy)

    def run(self):
        self.root.mainloop()


if __name__ == "__main__":
    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    Widget().run()
