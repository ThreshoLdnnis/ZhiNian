@echo off
cd /d "%~dp0"
start "" "http://127.0.0.1:5180/?mode=pocket"
py -3 -m http.server 5180 --bind 127.0.0.1
