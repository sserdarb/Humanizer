# AI Text Humanizer -- sserdarb/Humanizer -- Vite React + Gemini
FROM node:22-alpine AS builder
WORKDIR /app
ARG GEMINI_API_KEY
COPY package*.json ./
RUN npm install
COPY . .
RUN printf "GEMINI_API_KEY=%s\n" "$GEMINI_API_KEY" > .env
# Source repo bug: index.html is missing the entry-point
# <script type="module" src="/index.tsx"> tag entirely -- Vite produces no JS
# bundle and the page stays blank (#root empty).
RUN sed -i 's#<div id="root"></div>#<div id="root"></div>\n    <script type="module" src="/index.tsx"></script>#' index.html
RUN npm run build
# <base href> so any relative fetch()/asset resolution works correctly under
# the shared PPG domain toolbox subpath regardless of trailing slash.
RUN sed -i 's#<head>#<head><base href="/toolbox/humanizer/">#' dist/index.html

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY spa-nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
