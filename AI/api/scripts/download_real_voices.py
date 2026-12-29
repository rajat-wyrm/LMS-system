import os
import subprocess
import sys

AUDIO_DIR = os.path.abspath(r"C:\Users\ASUS\Downloads\LMS-system-main\LMS-system-main\course-compass-main\public\audio\celebrity")
os.makedirs(AUDIO_DIR, exist_ok=True)

SRK_URL = "https://www.youtube.com/watch?v=D6eJo5XdMhc"  # Iconic Om Shanti Om Award Speech
SALMAN_URL = "https://www.youtube.com/watch?v=xYDyqr2ExQ8" # Swagat Nahi Karoge Aap Hamara

python_exe = sys.executable

def download_audio(url, out_name):
    target_path = os.path.join(AUDIO_DIR, out_name)
    print(f"Downloading {url} -> {target_path} ...")
    cmd = [
        python_exe, "-m", "yt_dlp",
        "-f", "140/bestaudio[ext=m4a]/bestaudio",
        "-o", target_path,
        "--force-overwrites",
        url
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    print("STDOUT:", res.stdout[:300])
    if res.returncode != 0:
        print("STDERR:", res.stderr[:300])
    return res.returncode == 0

print("1. Downloading Real Shah Rukh Khan voice...")
download_audio(SRK_URL, "srk_real_voice.m4a")

print("2. Downloading Real Salman Khan voice...")
download_audio(SALMAN_URL, "salman_real_voice.m4a")

