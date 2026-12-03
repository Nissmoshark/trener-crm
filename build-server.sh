#!/bin/sh
# Збирає серверний код у app/_srv/trainer.js (його імпортує Supabase Edge Function)
cd "$(dirname "$0")" && npx -y esbuild functions/supabase-trainer/index.js --bundle --format=esm --platform=neutral \
  --external:npm:postgres@3.4.5 --external:node:async_hooks --external:node:buffer --minify --charset=utf8 --outfile=app/_srv/trainer.js
