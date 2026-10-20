# Multi-stage build for frontend
FROM node:20-alpine AS build

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Set environment to production for the build
# Vite will embed VITE_* variables at build time
ARG VITE_ENVIRONMENT=production
ENV VITE_ENVIRONMENT=$VITE_ENVIRONMENT

# Build the application
RUN npm run build

# Production stage with nginx
FROM nginx:alpine

# Copy built assets from build stage
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx configuration as a template; the nginx image envsubsts it into
# conf.d at startup (only defined env vars, so $uri etc. are left alone)
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV BACKEND_HOST=mtg-backend

# Expose port
EXPOSE 80

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
