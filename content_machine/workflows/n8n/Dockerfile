# n8n + Python + FFmpeg, damit die Execute-Command-Knoten die Content Machine starten können
FROM n8nio/n8n:latest
USER root
RUN apk add --no-cache python3 py3-pip ffmpeg font-inter \
 && pip3 install --no-cache-dir --break-system-packages numpy pillow pyyaml requests edge-tts \
 && npm install -g @anthropic-ai/claude-code
USER node
