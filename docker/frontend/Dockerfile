# GPMS frontend — React + Vite dev server (node:22-alpine)
FROM node:22-alpine

WORKDIR /app

# Install npm dependencies first (keeps this layer cached across rebuilds)
COPY package.json package-lock.json ./
RUN npm ci

# App code (frontend/.dockerignore keeps node_modules/, dist/ out of the context)
COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
