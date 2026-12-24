# Budowanie wersji dystrybucyjnych CubiCraft na Linuksie

Oba pakiety (Windows NSIS x64 oraz Linux AppImage x86-64) budujemy na Linuksie
x86-64. Nie potrzeba systemu Windows ani maszyny wirtualnej. Zalecane środowisko:
Ubuntu 22.04 lub 24.04, Node.js 22 LTS (npm 10 lub nowsze), Internet.

## Przygotowanie Linuksa

Dla Ubuntu zainstaluj Wine z obsługą programów 32-bitowych (NSIS używa jej
podczas tworzenia deinstalatora nawet dla aplikacji x64):

```bash
sudo dpkg --add-architecture i386
sudo apt-get update
sudo apt-get install -y wine wine64 wine32:i386 xvfb xauth
```

W katalogu głównym repozytorium:

```bash
# Electron-builder sam pobiera właściwe binaria Electron dla każdego celu.
ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
node --test
```

Jeśli chcesz także uruchamiać wersję deweloperską przez `npm start`, wykonaj
zwykłe `npm ci` bez `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.

## Windows (cross-build NSIS, x64)

```bash
npm run dist:win
```

Wynik: `dist/CubiCraft-<wersja>-Windows-x64-Setup.exe`.
Skrypt tworzy tymczasowy katalog, instaluje w nim zależności produkcyjne
z lockfile dla Windows (`npm ci --omit=dev --os=win32 --cpu=x64`), a następnie
uruchamia electron-builder. Nie modyfikuje linuksowego `node_modules`.
Instalator zawiera Windows Electron, aplikację, moduł WebAssembly, DLL i
biblioteki produkcyjne. Instalacja domyślnie odbywa się dla bieżącego użytkownika,
z możliwością wyboru katalogu. Tworzone są skróty i deinstalator, a dane
użytkownika pozostają po deinstalacji. Instalator jest niepodpisany cyfrowo.

Opcjonalnie tylko rozpakowany pakiet Windows (bez NSIS i Wine):

```bash
npm run dist:win -- --dir
```

Wynik: `dist/win-unpacked/`. Ten tryb pozwala sprawdzić zawartość aplikacji
Windows bez tworzenia instalatora.

## Linux (AppImage, x86-64)

```bash
npm run dist:linux
```

Wynik: `dist/CubiCraft-<wersja>-Linux-x86_64.AppImage`.
Nadaj mu prawo wykonywania i uruchom, np. dla wersji 0.2.0:

```bash
chmod +x dist/CubiCraft-0.2.0-Linux-x86_64.AppImage
./dist/CubiCraft-0.2.0-Linux-x86_64.AppImage
```

Użytkownik końcowy nie musi instalować Electron, Node.js ani npm. AppImage
wymaga zgodnego systemu Linux z bibliotekami systemowymi i sterownikami
wymaganymi przez Electron. Jeśli brakuje FUSE 2, zainstaluj np. `libfuse2` na
Ubuntu 22.04 lub `libfuse2t64` na Ubuntu 24.04 albo uruchom AppImage z opcją
`--appimage-extract-and-run`.

## Oba pakiety za jednym razem

```bash
npm run dist:all
```

## GitHub Actions

W zakładce Actions uruchom ręcznie workflow **Build desktop packages on Linux**
(Run workflow). Oba zadania działają na Ubuntu, w tym cross-build Windows.
Wykonują `npm ci`, testy i budowanie. Pakiety są dostępne jako artefakty danego
wykonania. Workflow nie publikuje automatycznie wydania GitHub Release.

Numer wersji pochodzi z `package.json`. Konfiguracja zachowuje moduły Three.js
z `examples/jsm`, Manifold WebAssembly, tekstury oraz pliki źródłowe. Hook
`afterPack` sprawdza ich obecność i właściwe biblioteki natywne. Skany katalogowe
EGGER nadal wymagają Internetu, jeśli nie są w pamięci podręcznej.

Przed dystrybucją sprawdź oba pakiety na czystych systemach: uruchomienie,
widok 3D i import DAE/OBJ, operacje bryłowe (WASM), zapis/odczyt `.cubi` oraz
eksport `.ods`. Dla Windows sprawdź także instalację i deinstalację.
