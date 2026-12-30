#!/usr/bin/env python3
"""
NeXuS Custom Jarvis Desktop Companion (Voice Wake + Hand Control)
-----------------------------------------------------------------
Wake NeXuS from anywhere on your Windows, macOS, or Linux desktop using a
custom wake word ("hey nexus" / "jarvis") AND control your whole desktop
with voice commands + one-hand camera gestures + idle movie-action VFX!

Install:
    pip install opencv-python mediapipe pyautogui SpeechRecognition pyaudio pyttsx3

Run:
    python nexus_nexula_windows.py
    python nexus_nexula_windows.py --wake "hey nexus" --voice
    python nexus_nexula_windows.py --no-camera --voice

Voice commands (after saying your wake phrase):
    "open chrome" / "open youtube" / "open calculator" / "open notepad"
    "volume up" / "volume down" / "mute"
    "play pause" / "next track" / "previous track"
    "screenshot" / "scroll down" / "scroll up" / "click" / "lock screen"
    "open nexus" (opens your NeXuS web app)
    "sleep" / "pause hand" / "resume hand"
"""

import argparse
import datetime
import math
import os
import platform
import random
import subprocess
import sys
import threading
import time
import webbrowser

SYSTEM = platform.system().lower()


def parse_args():
    parser = argparse.ArgumentParser(description="NeXuS Custom Jarvis Desktop Companion")
    parser.add_argument("--camera", type=int, default=0, help="Webcam index (default: 0)")
    parser.add_argument("--sensitivity", type=float, default=1.0, help="Cursor speed (0.5 - 2.0)")
    parser.add_argument("--margin", type=float, default=0.14, help="Active center frame margin")
    parser.add_argument("--wake", type=str, default="hey nexus", help="Custom wake phrase")
    parser.add_argument("--app-url", type=str, default="https://ais-pre-iaemgbnnd4ceizpqvepl7d-77442611407.europe-west3.run.app", help="NeXuS URL")
    parser.add_argument("--voice", action="store_true", help="Enable outside-app wake-word voice listener")
    parser.add_argument("--no-camera", action="store_true", help="Run voice wake-word only without camera")
    parser.add_argument("--no-preview", action="store_true", help="Hide OpenCV preview window")
    return parser.parse_args()


def remap_range(value: float, margin: float = 0.14) -> float:
    span = max(0.2, 1.0 - 2.0 * margin)
    return max(0.0, min(1.0, (value - margin) / span))


def count_extended_fingers(lm) -> int:
    count = 0
    thumb_span = math.hypot(lm[4].x - lm[17].x, lm[4].y - lm[17].y)
    thumb_base = math.hypot(lm[3].x - lm[17].x, lm[3].y - lm[17].y)
    if thumb_span > thumb_base * 1.06:
        count += 1
    for tip, pip in ((8, 6), (12, 10), (16, 14), (20, 18)):
        if lm[tip].y < lm[pip].y:
            count += 1
    return count


def execute_voice_command(text: str, app_url: str, pyautogui_mod, speaker):
    cmd = text.lower().strip()
    say = speaker

    if "open nexus" in cmd or "launch nexus" in cmd:
        say("Opening NeXuS workspace.")
        webbrowser.open(app_url)
    elif "youtube" in cmd:
        say("Opening YouTube.")
        webbrowser.open("https://www.youtube.com")
    elif "chrome" in cmd or "browser" in cmd:
        say("Opening browser.")
        webbrowser.open("https://www.google.com")
    elif "calculator" in cmd or "calc" in cmd:
        say("Launching calculator.")
        if SYSTEM == "windows":
            subprocess.Popen(["calc.exe"])
        elif SYSTEM == "darwin":
            subprocess.Popen(["open", "-a", "Calculator"])
        else:
            subprocess.Popen(["gnome-calculator"])
    elif "notepad" in cmd or "notes" in cmd:
        say("Opening notes.")
        if SYSTEM == "windows":
            subprocess.Popen(["notepad.exe"])
        elif SYSTEM == "darwin":
            subprocess.Popen(["open", "-a", "Notes"])
    elif "volume up" in cmd or "louder" in cmd:
        if pyautogui_mod:
            for _ in range(4):
                pyautogui_mod.press("volumeup")
        say("Volume up.")
    elif "volume down" in cmd or "quieter" in cmd:
        if pyautogui_mod:
            for _ in range(4):
                pyautogui_mod.press("volumedown")
        say("Volume down.")
    elif "mute" in cmd:
        if pyautogui_mod:
            pyautogui_mod.press("volumemute")
        say("Audio toggled.")
    elif "play" in cmd or "pause" in cmd:
        if pyautogui_mod:
            pyautogui_mod.press("playpause")
        say("Media toggled.")
    elif "next" in cmd:
        if pyautogui_mod:
            pyautogui_mod.press("nexttrack")
        say("Next track.")
    elif "previous" in cmd or "back" in cmd:
        if pyautogui_mod:
            pyautogui_mod.press("prevtrack")
        say("Previous track.")
    elif "scroll down" in cmd:
        if pyautogui_mod:
            pyautogui_mod.scroll(-500)
        say("Scrolling down.")
    elif "scroll up" in cmd:
        if pyautogui_mod:
            pyautogui_mod.scroll(500)
        say("Scrolling up.")
    elif "click" in cmd:
        if pyautogui_mod:
            pyautogui_mod.click()
        say("Clicked.")
    elif "screenshot" in cmd:
        if pyautogui_mod:
            ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
            path = os.path.join(os.path.expanduser("~"), f"nexus_shot_{ts}.png")
            pyautogui_mod.screenshot(path)
            say("Screenshot saved.")
            print(f"[Jarvis] Saved {path}")
    elif "lock screen" in cmd:
        say("Locking desktop.")
        if SYSTEM == "windows":
            subprocess.Popen(["rundll32.exe", "user32.dll,LockWorkStation"])
        elif SYSTEM == "darwin":
            subprocess.Popen(["pmset", "displaysleepnow"])
    else:
        say(f"Heard: {text}")


def start_voice_thread(wake_phrase: str, app_url: str, pyautogui_mod, stop_event, status_box):
    try:
        import speech_recognition as sr
    except ImportError:
        print("[Jarvis Voice] Install SpeechRecognition + pyaudio for wake-word voice control.")
        return

    engine = None
    try:
        import pyttsx3
        engine = pyttsx3.init()
    except Exception:
        engine = None

    def speak(msg: str):
        print(f"[NeXuS Jarvis] {msg}")
        status_box["voice"] = msg[:34]
        if engine:
            try:
                engine.say(msg)
                engine.runAndWait()
            except Exception:
                pass

    recognizer = sr.Recognizer()
    wake_tokens = [wake_phrase.lower().strip(), "jarvis", "hey jarvis", "wake up nexus"]

    def worker():
        try:
            mic = sr.Microphone()
        except Exception as exc:
            print(f"[Jarvis Voice] Microphone unavailable: {exc}")
            return
        with mic as source:
            recognizer.adjust_for_ambient_noise(source, duration=0.8)
        speak(f"Ready. Say '{wake_phrase}' or 'Jarvis'.")
        while not stop_event.is_set():
            try:
                with mic as source:
                    audio = recognizer.listen(source, timeout=3, phrase_time_limit=6)
                heard = recognizer.recognize_google(audio).lower()
                print(f"[Heard] {heard}")
                for token in wake_tokens:
                    if token and token in heard:
                        tail = heard.split(token, 1)[1].strip()
                        if tail:
                            execute_voice_command(tail, app_url, pyautogui_mod, speak)
                        else:
                            speak("Online and listening.")
                        break
            except Exception:
                continue

    t = threading.Thread(target=worker, daemon=True)
    t.start()


def draw_movie_action(cv2_mod, frame, cx: int, cy: int, action: str, progress: float):
    r_base = int(36 + progress * 150)
    if action == "PORTAL":
        angle = progress * 360 * 2
        cv2_mod.ellipse(frame, (cx, cy), (r_base, r_base), angle, 0, 300, (0, 140, 255), 4)
        cv2_mod.ellipse(frame, (cx, cy), (max(10, r_base - 14), max(10, r_base - 14)), -angle, 0, 240, (0, 220, 255), 2)
    elif action == "REPULSOR":
        cv2_mod.circle(frame, (cx, cy), int(28 + math.sin(progress * math.pi) * 14), (255, 255, 210), -1)
        cv2_mod.circle(frame, (cx, cy), r_base, (255, 210, 60), 3)
        cv2_mod.circle(frame, (cx, cy), max(8, r_base // 2), (255, 255, 255), 2)
    elif action == "LIGHTNING":
        for _ in range(5):
            px, py = cx, cy
            ang = random.uniform(0, math.pi * 2)
            for _seg in range(5):
                nx = int(px + math.cos(ang + random.uniform(-0.6, 0.6)) * 28)
                ny = int(py + math.sin(ang + random.uniform(-0.6, 0.6)) * 28)
                cv2_mod.line(frame, (px, py), (nx, ny), (255, 235, 110), 2)
                px, py = nx, ny
    else:  # SHIELD
        pts = []
        for i in range(6):
            a = progress * 2.5 + i * math.pi / 3
            pts.append((int(cx + math.cos(a) * r_base), int(cy + math.sin(a) * r_base)))
        for i in range(6):
            cv2_mod.line(frame, pts[i], pts[(i + 1) % 6], (255, 220, 40), 3)


def main():
    args = parse_args()
    stop_event = threading.Event()
    status_box = {"voice": f"Wake: '{args.wake}'"}

    pyautogui = None
    try:
        import pyautogui as _pg
        _pg.FAILSAFE = True
        _pg.PAUSE = 0.0
        pyautogui = _pg
    except ImportError:
        print("[NeXuS Jarvis] pyautogui not installed (needed for desktop mouse/media control).")

    if args.voice:
        start_voice_thread(args.wake, args.app_url, pyautogui, stop_event, status_box)

    if args.no_camera:
        print("[NeXuS Jarvis] Voice wake-word running. Press Ctrl+C to exit.")
        try:
            while True:
                time.sleep(0.5)
        except KeyboardInterrupt:
            stop_event.set()
            return

    try:
        import cv2
        import mediapipe as mp
    except ImportError as exc:
        print(f"[NeXuS Jarvis] Missing camera dependency: {exc}")
        print("Install: pip install opencv-python mediapipe pyautogui SpeechRecognition pyaudio pyttsx3")
        sys.exit(1)

    if not pyautogui:
        print("Install pyautogui for cursor control: pip install pyautogui")
        sys.exit(1)

    screen_w, screen_h = pyautogui.size()
    if not hasattr(mp, "solutions") or not hasattr(mp.solutions, "hands"):
        print('Try: pip install "mediapipe<0.10.30"')
        sys.exit(1)

    mp_hands = mp.solutions.hands
    mp_draw = mp.solutions.drawing_utils
    hands = mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=1,
        model_complexity=0,
        min_detection_confidence=0.65,
        min_tracking_confidence=0.60,
    )

    cap = cv2.VideoCapture(args.camera)
    if not cap.isOpened():
        print(f"[NeXuS Jarvis] Could not open camera index {args.camera}.")
        sys.exit(1)

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    smooth_x = screen_w / 2.0
    smooth_y = screen_h / 2.0
    dragging = False
    paused = False
    palm_hold_start = 0.0
    last_palm_toggle = 0.0
    last_right_click = 0.0
    last_scroll_time = 0.0
    last_hand_xy = (0.5, 0.5)
    still_since = time.time()
    active_vfx = None
    vfx_start = 0.0
    prev_time = time.time()

    sens = max(0.5, min(2.0, args.sensitivity))
    margin = max(0.05, min(0.30, args.margin))

    print(f"[NeXuS Jarvis] Active on {screen_w}x{screen_h} | Wake word: '{args.wake}'")
    print("Point=Move | Pinch=Click/Drag | Fist=Right Click | 2 Fingers=Scroll | Open Palm 1.2s=Pause/Resume")

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                continue

            frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            results = hands.process(rgb)

            now = time.time()
            fps = 1.0 / max(0.001, now - prev_time)
            prev_time = now
            status = "PAUSED" if paused else "SCANNING"
            h, w, _ = frame.shape

            if results.multi_hand_landmarks:
                hand = results.multi_hand_landmarks[0]
                lm = hand.landmark
                if not args.no_preview:
                    mp_draw.draw_landmarks(frame, hand, mp_hands.HAND_CONNECTIONS)

                wrist, mid_mcp, idx, thm, mid = lm[0], lm[9], lm[8], lm[4], lm[12]
                palm_size = max(0.05, math.hypot(wrist.x - mid_mcp.x, wrist.y - mid_mcp.y))
                pinch_ratio = math.hypot(idx.x - thm.x, idx.y - thm.y) / palm_size
                is_pinching = pinch_ratio < 0.43
                extended = count_extended_fingers(lm)

                # Idle movie-action VFX if hand stays still > 2.2s
                move_amt = math.hypot(mid_mcp.x - last_hand_xy[0], mid_mcp.y - last_hand_xy[1])
                if move_amt > 0.018:
                    last_hand_xy = (mid_mcp.x, mid_mcp.y)
                    still_since = now
                elif now - still_since >= 2.2 and (active_vfx is None or now - vfx_start > 2.0):
                    active_vfx = random.choice(["PORTAL", "REPULSOR", "LIGHTNING", "SHIELD"])
                    vfx_start = now
                    still_since = now

                if active_vfx and now - vfx_start <= 1.8 and not args.no_preview:
                    draw_movie_action(
                        cv2, frame, int(mid_mcp.x * w), int(mid_mcp.y * h),
                        active_vfx, (now - vfx_start) / 1.8
                    )

                if extended == 5 and not is_pinching:
                    if palm_hold_start == 0.0:
                        palm_hold_start = now
                    elif now - palm_hold_start >= 1.2 and now - last_palm_toggle > 1.8:
                        paused = not paused
                        last_palm_toggle = now
                        palm_hold_start = 0.0
                        if dragging:
                            pyautogui.mouseUp()
                            dragging = False
                else:
                    palm_hold_start = 0.0

                if not paused:
                    aim_x = (idx.x + thm.x) * 0.5 if is_pinching else idx.x
                    aim_y = (idx.y + thm.y) * 0.5 if is_pinching else idx.y
                    norm_x = remap_range(aim_x, margin)
                    norm_y = remap_range(aim_y, margin)
                    target_x = norm_x * screen_w
                    target_y = norm_y * screen_h

                    dist = math.hypot(target_x - smooth_x, target_y - smooth_y)
                    alpha = max(0.15, min(0.85, (0.58 if dist > 90 else 0.30) * sens))
                    smooth_x += alpha * (target_x - smooth_x)
                    smooth_y += alpha * (target_y - smooth_y)

                    try:
                        pyautogui.moveTo(int(smooth_x), int(smooth_y))
                    except pyautogui.FailSafeException:
                        break

                    if is_pinching:
                        status = "PINCH / DRAG"
                        if not dragging:
                            pyautogui.mouseDown()
                            dragging = True
                    else:
                        if dragging:
                            pyautogui.mouseUp()
                            dragging = False
                        if extended == 0 and now - last_right_click > 1.0:
                            pyautogui.rightClick()
                            last_right_click = now
                            status = "RIGHT CLICK"
                        elif extended == 2 and idx.y < lm[6].y and mid.y < lm[10].y:
                            status = "SCROLL"
                            delta_y = norm_y - 0.5
                            if abs(delta_y) > 0.09 and now - last_scroll_time > 0.04:
                                pyautogui.scroll(int(-delta_y * 220))
                                last_scroll_time = now
                        else:
                            status = "AIMING"
            else:
                if dragging:
                    pyautogui.mouseUp()
                    dragging = False
                palm_hold_start = 0.0
                still_since = now

            if not args.no_preview:
                x1, y1 = int(w * margin), int(h * margin)
                x2, y2 = int(w * (1.0 - margin)), int(h * (1.0 - margin))
                cv2.rectangle(frame, (x1, y1), (x2, y2), (255, 210, 0), 1)
                color = (0, 165, 255) if paused else (0, 230, 140)
                cv2.putText(
                    frame,
                    f"NeXuS Jarvis | {status} | {fps:.0f} FPS | {status_box['voice']}",
                    (16, 36),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.65,
                    color,
                    2,
                )
                cv2.imshow("NeXuS Custom Jarvis Desktop", frame)
                key = cv2.waitKey(1) & 0xFF
                if key in (ord("q"), 27):
                    break
                if key == ord("p"):
                    paused = not paused
    except KeyboardInterrupt:
        pass
    finally:
        stop_event.set()
        if dragging:
            try:
                pyautogui.mouseUp()
            except Exception:
                pass
        hands.close()
        cap.release()
        if not args.no_preview:
            cv2.destroyAllWindows()
        print("[NeXuS Jarvis] Stopped cleanly.")


if __name__ == "__main__":
    main()
