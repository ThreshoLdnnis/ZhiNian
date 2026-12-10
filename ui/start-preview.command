#!/bin/bash
cd "$(dirname "$0")"
echo "正在启动 纸念 · Dearbit v0.4 本地预览服务..."
(sleep 1 && open "http://localhost:5180/?mode=pocket") &
python3 -m http.server 5180 --bind 127.0.0.1
