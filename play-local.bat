@echo off
chcp 65001 >nul
echo ================================================
echo   VUONG QUOC THO NGOC - Local Test Server (No-Cache)
echo ================================================
echo Mo trinh duyet tai: http://localhost:8080
echo (Ma QR se tu dong dung IP Wi-Fi LAN de dien thoai quet vao duoc!)
echo Luu y: Hai thiet bi can dung chung mang Wi-Fi.
echo Nhan Ctrl+C de dung server.
echo ================================================
start "" http://localhost:8080
python scripts/dev_server.py 8080
