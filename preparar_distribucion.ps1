# Deja la carpeta lista para copiarla a la PC de José Carlos.
#
# El problema que resuelve: un entorno virtual (venv) de Python NO se puede
# copiar entre computadoras. Guarda adentro, en pyvenv.cfg, la ruta absoluta
# del Python que lo creó — algo como C:\Users\Jonathan\AppData\... — y en otra
# PC esa ruta no existe, así que el sistema no arranca.
#
# La solución es no depender del Python de la otra PC: este script baja el
# Python embebido oficial de python.org y lo deja dentro de backend\python\
# con las librerías ya instaladas. Hecho eso, la carpeta completa se copia a
# una USB, se pega en la otra computadora, y Compumas.bat funciona sin
# instalar nada y sin internet.
#
# Se corre en la máquina de Jonathan, no en la de José Carlos:
#     powershell -ExecutionPolicy Bypass -File preparar_distribucion.ps1

$ErrorActionPreference = 'Stop'

# Tiene que ser la misma versión con la que se desarrolla: las librerías
# compiladas (SQLAlchemy, greenlet) se bajan para una versión exacta.
$version = '3.12.10'
$corta = 'python312'
$sha256 = '4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3'

$raiz = $PSScriptRoot
$backend = Join-Path $raiz 'backend'
$destino = Join-Path $backend 'python'
$paquetes = Join-Path $destino 'Lib\site-packages'
$pythonVenv = Join-Path $backend 'venv\Scripts\python.exe'
$archivo = "python-$version-embed-amd64.zip"
$zip = Join-Path $env:TEMP $archivo

if (-not (Test-Path $pythonVenv)) {
    throw "No se encontró el entorno de desarrollo en backend\venv. Este script se corre en la PC de desarrollo, no en la de José Carlos."
}

# --- 1. El Python embebido -------------------------------------------------
if (-not (Test-Path $zip)) {
    Write-Host "Bajando $archivo de python.org (unos 11 MB)..."
    Invoke-WebRequest -Uri "https://www.python.org/ftp/python/$version/$archivo" -OutFile $zip
}

# Se verifica la huella del archivo antes de descomprimirlo: si la descarga
# vino cortada o cambiada, mejor fallar aquí que darle a José Carlos una
# carpeta que no arranca.
$huella = (Get-FileHash $zip -Algorithm SHA256).Hash
if ($huella -ne $sha256) {
    Remove-Item $zip -Force
    throw "El archivo bajado no coincide con el oficial de python.org. Se borró; vuelva a correr el script."
}

Write-Host "Descomprimiendo en backend\python ..."
if (Test-Path $destino) { Remove-Item $destino -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $destino -Force

# --- 2. Dónde busca Python sus cosas ---------------------------------------
# El Python embebido viene con las rutas de búsqueda recortadas y sin poder
# ver librerías instaladas. Este archivo se las define:
#   ..                  -> backend\, donde están run.py y la carpeta app\
#   Lib\site-packages   -> las librerías que se instalan abajo
# Las rutas son relativas a este archivo, así que la carpeta se puede mover.
@(
    "$corta.zip"
    '.'
    '..'
    'Lib\site-packages'
    ''
    'import site'
) | Set-Content -Path (Join-Path $destino "$corta._pth") -Encoding ascii

# --- 3. Las librerías del sistema ------------------------------------------
Write-Host "Instalando las librerías en el Python embebido..."
& $pythonVenv -m pip install --quiet --no-warn-script-location `
    -r (Join-Path $backend 'requirements.lock.txt') --target $paquetes
if ($LASTEXITCODE -ne 0) { throw "Falló la instalación de las librerías." }

# --- 4. Comprobar que de verdad arranca ------------------------------------
Write-Host "Comprobando..."
$prueba = & (Join-Path $destino 'python.exe') -c "from app import create_app; create_app(); print('ok')"
if ($prueba -ne 'ok') { throw "El Python embebido no logró levantar la aplicación." }

$tamano = [math]::Round((Get-ChildItem $destino -Recurse | Measure-Object Length -Sum).Sum / 1MB)

Write-Host ""
Write-Host "Listo. backend\python ocupa unos $tamano MB." -ForegroundColor Green
Write-Host ""
Write-Host "Para pasar el sistema a otra PC:"
Write-Host "  1. Copie la carpeta Compumas-Sistema completa (sin backend\venv, no hace falta)."
Write-Host "  2. Peguela en la otra computadora."
Write-Host "  3. Doble clic en Compumas.bat."
Write-Host ""
Write-Host "Si esa PC YA TENIA el sistema con datos, al pegar la carpeta encima" -ForegroundColor Yellow
Write-Host "conserve estas dos, que son de esa PC y no de aqui:" -ForegroundColor Yellow
Write-Host "    backend\instance\compumas.db   (los clientes, equipos y trabajos)"
Write-Host "    backend\respaldos\             (sus copias)"
Write-Host "Lo demas se reemplaza. La base se pone al dia sola al abrir el sistema:"
Write-Host "no hay que volver a meter datos ni correr ningun comando."
