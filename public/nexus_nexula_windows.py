#!/usr/bin/env python3
"""
NeXuLa Whole-Windows Hand Control Script
----------------------------------------
Controls your entire Windows desktop (cursor, clicks, drag, scroll, right-click)
using your webcam and one hand.

Setup:
    pip install opencv-python mediapipe pyautogui

Run:
    python nexus_nexula_windows.py

Optional flags:
    --camera 0         Choose webcam index (default: 0)
    --sensitivity 1.0  Cursor speed multiplier (0.5 to 2.0)
    --margin 0.14      Active center frame margin (0.05 to 0.30)
    --no-preview       Hide webcam preview window

Safety:
    - Move cursor to the top-left corner of the screen to trigger PyAutoGUI fail-safe.
    - Hold an open palm (5 fingers) for 1.2s to pause or resume hand control.
    - Press 'q' or ESC in the preview window to quit cleanly.
"""

import argparse
import math
import sys
import time


def parse_args():
    parser = argparse.ArgumentParser(description="NeXuLa Whole-Windows Hand Controller")
    parser.add_argument("--camera", type=int, default=0, help="Webcam index (default: 0)")
    parser.add_argument("--sensitivity", type=float, default=1.0, help="Cursor smoothing speed (0.5 - 2.0)")
    parser.add_argument("--margin", type=float, default=0.14, help="Frame edge margin mapped to full screen")
    parser.add_argument("--no-preview", action="store_true", help="Run without OpenCV preview window")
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


def main():
    args = parse_args()

    try:
        import cv2
        import mediapipe as mp
        import pyautogui
    except ImportError as exc:
        print(f"[NeXuLa Windows] Missing dependency: {exc}")
        print("Install with: pip install opencv-python mediapipe pyautogui")
        sys.exit(1)

    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.0
    screen_w, screen_h = pyautogui.size()

    if not hasattr(mp, "solutions") or not hasattr(mp.solutions, "hands"):
        print("[NeXuLa Windows] Your mediapipe version does not expose mp.solutions.hands.")
        print("Try installing: pip install \"mediapipe<0.10.30\"")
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
        print(f"[NeXuLa Windows] Could not open camera index {args.camera}.")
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
    prev_time = time.time()

    sens = max(0.5, min(2.0, args.sensitivity))
    margin = max(0.05, min(0.30, args.margin))

    print(f"[NeXuLa Windows] Running on {screen_w}x{screen_h} desktop (camera {args.camera}).")
    print("Gestures: Point=Move | Pinch=Click/Drag | Fist=Right Click | 2 Fingers=Scroll | Open Palm 1.2s=Pause/Resume")
    print("Press 'q' or ESC in preview window (or slam cursor to top-left corner) to exit.")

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
            status = "PAUSED (Open Palm 1.2s)" if paused else "SCANNING"

            if results.multi_hand_landmarks:
                hand = results.multi_hand_landmarks[0]
                lm = hand.landmark
                if not args.no_preview:
                    mp_draw.draw_landmarks(frame, hand, mp_hands.HAND_CONNECTIONS)

                wrist = lm[0]
                mid_mcp = lm[9]
                idx = lm[8]
                thm = lm[4]
                mid = lm[12]

                palm_size = max(0.05, math.hypot(wrist.x - mid_mcp.x, wrist.y - mid_mcp.y))
                pinch_ratio = math.hypot(idx.x - thm.x, idx.y - thm.y) / palm_size
                is_pinching = pinch_ratio < 0.43
                extended = count_extended_fingers(lm)

                # Open palm hold toggles pause/resume safely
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
                    alpha = (0.58 if dist > 90 else 0.30) * sens
                    alpha = max(0.15, min(0.85, alpha))
                    smooth_x += alpha * (target_x - smooth_x)
                    smooth_y += alpha * (target_y - smooth_y)

                    try:
                        pyautogui.moveTo(int(smooth_x), int(smooth_y))
                    except pyautogui.FailSafeException:
                        print("[NeXuLa Windows] Fail-safe triggered (top-left corner). Exiting.")
                        break

                    if is_pinching:
                        status = "PINCH / LEFT DRAG"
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
                            status = "2-FINGER SCROLL"
                            delta_y = norm_y - 0.5
                            if abs(delta_y) > 0.09 and now - last_scroll_time > 0.04:
                                scroll_amt = int(-delta_y * 220)
                                pyautogui.scroll(scroll_amt)
                                last_scroll_time = now
                        else:
                            status = "AIMING"
            else:
                if dragging:
                    pyautogui.mouseUp()
                    dragging = False
                palm_hold_start = 0.0

            if not args.no_preview:
                h, w, _ = frame.shape
                x1, y1 = int(w * margin), int(h * margin)
                x2, y2 = int(w * (1.0 - margin)), int(h * (1.0 - margin))
                cv2.rectangle(frame, (x1, y1), (x2, y2), (255, 210, 0), 1)
                color = (0, 165, 255) if paused else (0, 230, 140)
                cv2.putText(
                    frame,
                    f"NeXuLa Windows | {status} | {fps:.0f} FPS",
                    (16, 36),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.75,
                    color,
                    2,
                )
                cv2.putText(
                    frame,
                    "Pinch: Click/Drag | Fist: Right Click | 2 Fingers: Scroll | Palm 1.2s: Pause | Q: Quit",
                    (16, h - 18),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.52,
                    (230, 240, 255),
                    1,
                )
                cv2.imshow("NeXuLa Whole-Windows Control", frame)
                key = cv2.waitKey(1) & 0xFF
                if key in (ord("q"), 27):
                    break
                if key == ord("p"):
                    paused = not paused
                    if paused and dragging:
                        pyautogui.mouseUp()
                        dragging = False
    except KeyboardInterrupt:
        pass
    finally:
        if dragging:
            try:
                pyautogui.mouseUp()
            except Exception:
                pass
        hands.close()
        cap.release()
        if not args.no_preview:
            cv2.destroyAllWindows()
        print("[NeXuLa Windows] Stopped cleanly.")


if __name__ == "__main__":
    main()
