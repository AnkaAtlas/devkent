@echo off
chcp 65001 >nul
title Devkent
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurup yeniden dene. & pause & exit /b 1)
if not exist node_modules\three (echo Ilk kurulum yapiliyor... & call npm install --omit=dev)
node server.js --ac
pause
