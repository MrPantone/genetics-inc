"""Writes a PyInstaller version file (--version-file) for GeneticsInc-Helper.exe,
so Windows shows product, version and publisher in the exe's properties.

    python tools/make_version_file.py 1.8.6 helper/.build/version.txt
    python tools/make_version_file.py auto ...   (VERSION from helper/breedlab_helper.py)
"""
import os
import re
import sys

version, out = sys.argv[1], sys.argv[2]
if version == "auto":
    src = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "helper", "breedlab_helper.py")
    version = re.search(r'^VERSION = "([^"]+)"', open(src, encoding="utf-8").read(), re.M).group(1)
nums = tuple((list(map(int, version.split("."))) + [0, 0, 0, 0])[:4])
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
strings = {
    "CompanyName": "MrPantone",
    "FileDescription": "Genetics Inc. Helper - reads colour genes for the Genetics Inc. Planet Zoo 2 mod",
    "FileVersion": version,
    "InternalName": "GeneticsInc-Helper",
    "LegalCopyright": "Copyright (c) 2026 Mr.Pantone, MIT License",
    "OriginalFilename": "GeneticsInc-Helper.exe",
    "ProductName": "Genetics Inc.",
    "ProductVersion": version,
}
items = ",\n".join(f"          StringStruct({k!r}, {v!r})" for k, v in strings.items())
with open(out, "w", encoding="utf-8") as f:
    f.write(f"""VSVersionInfo(
  ffi=FixedFileInfo(filevers={nums}, prodvers={nums}, mask=0x3f, flags=0x0, OS=0x40004,
                    fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[
    StringFileInfo([StringTable('040904B0', [
{items}
    ])]),
    VarFileInfo([VarStruct('Translation', [1033, 1200])])
  ]
)
""")
print("version file", out, version)
