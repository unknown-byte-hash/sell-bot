import os
import requests

def download_file(url, save_as):
    r = requests.get(url)
    with open(save_as, "wb") as f:
        f.write(r.content)
    print(f"Downloaded: {save_as}")

def search_in_file(filepath, text):
    try:
        with open(filepath, "r", errors="ignore") as f:
            for i, line in enumerate(f, 1):
                if text.lower() in line.lower():
                    print(f"{filepath}:{i} → {line.strip()}")
    except:
        # Binary file search
        try:
            with open(filepath, "rb") as f:
                data = f.read()
                if text.encode().lower() in data.lower():
                    print(f"{filepath} → (binary match)")
        except:
            pass

def search_all(dir_path, text):
    for root, dirs, files in os.walk(dir_path):
        for file in files:
            full = os.path.join(root, file)
            search_in_file(full, text)

# --------------------------
# CONFIG
# --------------------------

SEARCH_TEXT = "hi"
DOWNLOAD_URL = "https://cdn.discordapp.com/attachments/1504653253151948983/1504653517946884116/image.jpg?ex=6a07c549&is=6a0673c9&hm=e1271727714461ea60065bf23f9c0523052493a73e3a28a3d362b5899cbf650a"
SAVE_AS = "downloaded.gif"

# Download the GIF
download_file(DOWNLOAD_URL, SAVE_AS)

# Search everything in current folder
search_all(".", SEARCH_TEXT)
