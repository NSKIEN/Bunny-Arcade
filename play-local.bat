@echo off
chcp 65001 >nul
echo ================================================
echo   VUONG QUOC THO NGOC - Local Test Server (No-Cache)
echo ================================================
echo Mo trinh duyet tai: http://localhost:8080
echo (Co the mo 2 tab de tu test che do 2 nguoi!)
echo Nhan Ctrl+C de dung server.
echo ================================================
start "" http://localhost:8080
python scripts/dev_server.py 8080
