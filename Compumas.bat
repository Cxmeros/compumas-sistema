@echo off
REM Abre el sistema Compumas con doble clic. No hace falta abrir la terminal.
REM Todas las rutas son relativas a este archivo, asi que la carpeta se puede
REM mover o copiar a otra PC sin tocar nada.

title Compumas - Sistema de gestion
cd /d "%~dp0backend"

if not exist "venv\Scripts\python.exe" (
    echo.
    echo No se encontro el entorno virtual del sistema.
    echo Avisale a Jonathan: falta instalar el sistema en esta computadora.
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

"venv\Scripts\python.exe" run.py

echo.
echo   El sistema se cerro.
pause
