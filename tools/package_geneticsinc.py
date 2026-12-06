"""Pack Genetics Inc. for Nexus / GitHub Releases (06.12.).

Needs a fresh build first: build_geneticsinc.bat (mod) and
helper\\build_helper.bat (helper). Writes into release\\:
  GeneticsInc-<mod version>.zip         Win64\\ovldata\\GeneticsInc + README.txt
  GeneticsInc-Helper-<helper version>.zip  GeneticsInc-Helper.exe + README.txt
"""
import os, re, sys, time, zipfile, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD = os.path.join(ROOT, 'geneticsinc', 'dist', 'Win64', 'ovldata', 'GeneticsInc')
EXE = os.path.join(ROOT, 'helper', 'dist', 'GeneticsInc-Helper.exe')
OUT = os.path.join(ROOT, 'release')


def grab(path, pattern):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        m = re.search(pattern, f.read())
    if not m:
        sys.exit(f'Version not found in {path}')
    return m.group(1)


def newest(paths):
    t = 0
    for p in paths:
        for d, _, files in os.walk(os.path.join(ROOT, p)):
            for n in files:
                t = max(t, os.path.getmtime(os.path.join(d, n)))
    return t


def stale(built, sources, what):
    # warn only: a source newer than the build means the zip would ship old code
    if newest(sources) > built + 1:
        print(f'WARNING: {what} sources are newer than the build. Build again first.')
        return True
    return False


def main():
    mod_v = grab('geneticsinc/ui/UIGameface/js/mods/geneticsinc/panel.js', r"VERSION = '([^']+)'")
    hlp_v = grab('helper/breedlab_helper.py', r'VERSION = "([^"]+)"')
    if not os.path.isfile(os.path.join(MOD, 'Main.ovl')):
        sys.exit('No mod build in geneticsinc\\dist. Run build_geneticsinc.bat first.')
    if not os.path.isfile(EXE):
        sys.exit('No helper build. Run helper\\build_helper.bat first.')
    warn = stale(newest(['geneticsinc/dist']), ['geneticsinc/lua', 'geneticsinc/ui', 'shared'], 'Mod')
    warn |= stale(os.path.getmtime(EXE), ['helper'], 'Helper')

    os.makedirs(OUT, exist_ok=True)
    mod_zip = os.path.join(OUT, f'GeneticsInc-{mod_v}.zip')
    with zipfile.ZipFile(mod_zip, 'w', zipfile.ZIP_DEFLATED) as z:
        for d, _, files in os.walk(MOD):
            for n in sorted(files):
                p = os.path.join(d, n)
                z.write(p, os.path.join('Win64', 'ovldata', 'GeneticsInc', os.path.relpath(p, MOD)))
        z.write(os.path.join(ROOT, 'geneticsinc', 'README.md'), 'README.txt')
        z.write(os.path.join(ROOT, 'LICENSE'), 'LICENSE.txt')
    hlp_zip = os.path.join(OUT, f'GeneticsInc-Helper-{hlp_v}.zip')
    with zipfile.ZipFile(hlp_zip, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(EXE, 'GeneticsInc-Helper.exe')
        z.write(os.path.join(OUT, 'geneticsinc_helper_readme.txt'), 'README.txt')
        z.write(os.path.join(ROOT, 'LICENSE'), 'LICENSE.txt')
    for p in (mod_zip, hlp_zip):
        print(f'{os.path.relpath(p, ROOT)}  {os.path.getsize(p) // 1024} KB')
    if warn:
        print('Zips written, but see the warning above.')


if __name__ == '__main__':
    main()
