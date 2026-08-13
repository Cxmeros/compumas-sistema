@echo off
REM Abre el sistema Compumas con doble clic. No hace falta abrir la terminal.
REM Todas las rutas son relativas a este archivo, asi que la carpeta se puede
REM mover o copiar a otra PC sin tocar nada.

title Compumas - Sistema de gestion
cd /d "%~dp0backend"

REM El Python que viene dentro de la carpeta: es el que hace que el sistema
REM funcione en cualquier PC con solo copiarla. Si no esta, se usa el entorno
REM virtual, que solo sirve en la computadora donde se creo (guarda adentro la
REM ruta del Python que lo hizo). Por eso el embebido va primero.
set "PYTHON=python\python.exe"
if not exist "%PYTHON%" set "PYTHON=venv\Scripts\python.exe"

if not exist "%PYTHON%" (
    echo.
    echo No se encontro el Python del sistema en esta carpeta.
    echo Avisale a Jonathan: falta preparar el sistema para esta computadora.
    echo.
    pause
    exit /b 1
)

set FLASK_DEBUG=0

echo.
echo   Compumas esta arrancando...
echo   Se va a abrir solo en el navegador.
echo.
echo   NO CIERRES ESTA VENTANA mientras uses el sistema.
echo   Para cerrarlo, cierra esta ventana o presiona Ctrl+C.
echo.

REM Le damos unos segundos al servidor antes de abrir el navegador.
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start "" http://127.0.0.1:5000"

"%PYTHON%" run.py

echo.
echo   El sistema se cerro.
pause
