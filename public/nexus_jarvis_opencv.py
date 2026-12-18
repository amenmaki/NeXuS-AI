"""
NeXuS NeXuLa OpenCV + MediaPipe Hand Tracking Bridge
----------------------------------------------------------
Controls ALL NeXuS features AND moves chat cards in real time using Tony Stark-style hand gestures:
  - Index Finger Tip      : Aim Holographic Arc-Reactor Cursor & lock onto any NeXuS button/tab/chat
  - Thumb + Index Pinch   : Click/Activate any NeXuS feature, scrub sliders, OR drag & move Chat Cards
  - Two Fingers Up (Peace): Smooth Scroll any active screen, chat feed, studio, or modal
  - Open Palm Hold (1.2s) : Reset / Snap all moved Chat Cards back to clean stack
  - Press 'Q' in OpenCV   : Quit HUD window

Requirements:
  pip install opencv-python mediapipe websockets

Usage:
  python nexus_nexula_opencv.py --url wss://YOUR_NEXUS_HOST/api/jarvis-ws --channel default
  (Or for local dev server: python nexus_nexula_opencv.py --url ws://localhost:3000/api/jarvis-ws --channel default)
"""

import argparse
import asyncio
import json
import math
import time
import cv2
import mediapipe as mp
import websockets


FINGER_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20),
    (0, 17),
]


def count_extended_fingers(lm):
    tips = [8, 12, 16, 20]
    pips = [6, 10, 14, 18]
    count = 0
    # Thumb check (compare distance to pinky MCP)
    if math.hypot(lm[4].x - lm[17].x, lm[4].y - lm[17].y) > math.hypot(lm[3].x - lm[17].x, lm[3].y - lm[17].y):
        count += 1
    for tip, pip in zip(tips, pips):
        if lm[tip].y < lm[pip].y:
            count += 1
    return count


def draw_jarvis_hud(frame, lm_list, cx_px, cy_px, gesture, pinch_dist, fps):
    h, w, _ = frame.shape
    cyan = (255, 229, 0)     # BGR Cyan
    gold = (0, 205, 255)     # BGR Amber/Gold
    emerald = (140, 240, 20)

    active_color = gold if gesture == "PINCH_GRAB" else emerald if gesture == "PALM_RESET" else cyan

    # Subtle grid corners
    cv2.rectangle(frame, (12, 12), (w - 12, h - 12), (70, 95, 110), 1)
    cv2.putText(
        frame,
        f"NEXUS NEXULA OPENCV HUD | {gesture} | {int(fps)} FPS",
        (24, 38),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.58,
        active_color,
        2,
    )

    if lm_list:
        for a, b in FINGER_CONNECTIONS:
            pt1 = (int(lm_list[a].x * w), int(lm_list[a].y * h))
            pt2 = (int(lm_list[b].x * w), int(lm_list[b].y * h))
            cv2.line(frame, pt1, pt2, active_color, 2)

        for idx, lm in enumerate(lm_list):
            px, py = int(lm.x * w), int(lm.y * h)
            radius = 6 if idx in (4, 8) else 3
            cv2.circle(frame, (px, py), radius, gold if idx in (4, 8) else (255, 255, 255), -1)

        # Holographic Arc-Reactor Reticle around index tip
        cv2.circle(frame, (cx_px, cy_px), 24, active_color, 2)
        cv2.circle(frame, (cx_px, cy_px), 12, active_color, 1)
        cv2.putText(
            frame,
            f"PINCH {pinch_dist:.3f}",
            (cx_px + 28, max(55, cy_px)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.48,
            active_color,
            1,
        )


async def run_jarvis_bridge(ws_url: str, channel: str, camera_index: int):
    cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open webcam index {camera_index}")

    mp_hands = mp.solutions.hands
    hands = mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=1,
        min_detection_confidence=0.65,
        min_tracking_confidence=0.65,
    )

    target_ws = f"{ws_url}?role=python&channel={channel}"
    print(f"[NeXuS NeXuLa] Connecting OpenCV hand stream -> {target_ws}")

    smooth_x, smooth_y = 0.5, 0.5
    alpha = 0.35
    palm_hold_start = 0.0
    prev_time = time.time()

    async for ws in websockets.connect(target_ws):
        try:
            print("[NeXuS NeXuLa] Connected! Show your hand to move chats.")
            while True:
                ok, frame = cap.read()
                if not ok:
                    await asyncio.sleep(0.02)
                    continue

                frame = cv2.flip(frame, 1)
                h, w, _ = frame.shape
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                result = hands.process(rgb)

                now = time.time()
                fps = 1.0 / max(1e-4, now - prev_time)
                prev_time = now

                gesture = "SCANNING"
                pinch_dist = 1.0
                pinch = False
                lm_payload = []
                lm_list = None

                if result.multi_hand_landmarks:
                    lm_list = result.multi_hand_landmarks[0].landmark
                    idx_tip = lm_list[8]
                    thm_tip = lm_list[4]
                    mid_tip = lm_list[12]

                    pinch_dist = math.hypot(idx_tip.x - thm_tip.x, idx_tip.y - thm_tip.y)
                    pinch = pinch_dist < 0.055
                    extended = count_extended_fingers(lm_list)

                    raw_x = float(max(0.0, min(1.0, (idx_tip.x + thm_tip.x) * 0.5 if pinch else idx_tip.x)))
                    raw_y = float(max(0.0, min(1.0, (idx_tip.y + thm_tip.y) * 0.5 if pinch else idx_tip.y)))
                    smooth_x = smooth_x + alpha * (raw_x - smooth_x)
                    smooth_y = smooth_y + alpha * (raw_y - smooth_y)

                    if pinch:
                        gesture = "PINCH_GRAB"
                        palm_hold_start = 0.0
                    elif extended == 2 and idx_tip.y < lm_list[6].y and mid_tip.y < lm_list[10].y:
                        gesture = "SCROLL"
                        palm_hold_start = 0.0
                    elif extended == 5:
                        if palm_hold_start == 0.0:
                            palm_hold_start = now
                        gesture = "PALM_RESET" if (now - palm_hold_start) > 1.1 else "OPEN_PALM"
                    else:
                        gesture = "HOVER"
                        palm_hold_start = 0.0

                    lm_payload = [{"x": round(p.x, 4), "y": round(p.y, 4)} for p in lm_list]

                    payload = {
                        "type": "hand_frame",
                        "source": "python-opencv",
                        "x": round(smooth_x, 4),
                        "y": round(smooth_y, 4),
                        "pinch": pinch,
                        "pinchDist": round(pinch_dist, 4),
                        "gesture": gesture,
                        "landmarks": lm_payload,
                        "fps": round(fps, 1),
                    }
                    await ws.send(json.dumps(payload))
                else:
                    palm_hold_start = 0.0
                    await ws.send(json.dumps({
                        "type": "hand_frame",
                        "source": "python-opencv",
                        "gesture": "NONE",
                        "fps": round(fps, 1),
                    }))

                draw_jarvis_hud(
                    frame,
                    lm_list,
                    int(smooth_x * w),
                    int(smooth_y * h),
                    gesture,
                    pinch_dist,
                    fps,
                )
                cv2.imshow("NeXuS NeXuLa OpenCV Hand HUD", frame)
                if (cv2.waitKey(1) & 0xFF) == ord("q"):
                    cap.release()
                    cv2.destroyAllWindows()
                    return

                await asyncio.sleep(0.008)
        except websockets.ConnectionClosed:
            print("[NeXuS NeXuLa] Reconnecting WebSocket...")
            await asyncio.sleep(1.5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NeXuS OpenCV NeXuLa Hand Gesture Bridge")
    parser.add_argument("--url", default="ws://localhost:3000/api/jarvis-ws", help="NeXuS WebSocket relay URL")
    parser.add_argument("--channel", default="default", help="Pairing channel ID shown in NeXuS HUD")
    parser.add_argument("--camera", type=int, default=0, help="OpenCV camera index")
    args = parser.parse_args()
    asyncio.run(run_jarvis_bridge(args.url, args.channel, args.camera))
