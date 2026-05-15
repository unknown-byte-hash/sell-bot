import os

OLD = b"https://cdn.discordapp.com/attachments/1504653253151948983/1504653517946884116/image.jpg"
NEW = b"https://cdn.discordapp.com/attachments/1504653253151948983/1504653517946884116/image.jpg"

def deep_replace(root="."):
    for folder, dirs, files in os.walk(root):
        for file in files:
            path = os.path.join(folder, file)
            try:
                with open(path, "rb") as f:
                    data = f.read()

                if OLD in data:
                    new_data = data.replace(OLD, NEW)
                    with open(path, "wb") as f:
                        f.write(new_data)
                    print(f"[UPDATED] {path}")

            except:
                pass

deep_replace(".")
