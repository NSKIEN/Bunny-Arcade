@echo off
chcp 65001 >nul
echo Dang nen va cap nhat video be Tho Ngoc...
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\process_videos.ps1"
echo Xong! Bam phim bat ky de dong.
pause >nul
