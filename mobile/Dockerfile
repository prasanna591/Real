FROM node:24-alpine

WORKDIR /app

# Install Expo CLI globally
RUN npm install -g @expo/cli@^57

# Copy dependency files first for better layer caching
COPY package.json package-lock.json ./

RUN npm ci

# Copy application code
COPY . .

# Expose Expo dev server ports
EXPOSE 19000 19006 8081

# Start Expo in tunnel mode for LAN/dev access
CMD ["npx", "expo", "start", "--tunnel"]
