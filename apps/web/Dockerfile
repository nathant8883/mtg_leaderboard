# Multi-stage build for the web app. Build context is the repo root so the
# npm workspace (shared packages/*) is available.
FROM node:20-alpine AS build

WORKDIR /repo

# Install only what the web app needs from the workspace
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
RUN npm ci --workspace @podpal/web --include-workspace-root=false

# Copy source code
COPY packages packages
COPY apps/web apps/web

# Set environment to production for the build
# Vite will embed VITE_* variables at build time
ARG VITE_ENVIRONMENT=production
ENV VITE_ENVIRONMENT=$VITE_ENVIRONMENT

# Build the application
RUN npm run build --workspace @podpal/web

# Production stage with nginx
FROM nginx:alpine

# Copy built assets from build stage
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

# Copy nginx configuration as a template; the nginx image envsubsts it into
# conf.d at startup (only defined env vars, so $uri etc. are left alone)
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
ENV BACKEND_HOST=mtg-backend

# Expose port
EXPOSE 80

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
