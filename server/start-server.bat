@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (echo Устанавливаю зависимости... & call npm install)
echo Запускаю сервер Last Round на порту 8080
node relay.mjs
pause
