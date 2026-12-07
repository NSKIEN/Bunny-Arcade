@echo off
chcp 65001 >nul
echo Dang cap nhat va toi uu anh be Tho Ngoc...
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\process_photos.ps1"
echo Xong! Bam phim bat ky de dong.
pause >nul
