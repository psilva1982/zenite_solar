# Serves the files that `pnpm build` leaves in dist. The address of the API is already inside them.
FROM nginxinc/nginx-unprivileged:1.31-alpine
ARG VERSION=unknown
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist /usr/share/nginx/html
COPY <<EOT /usr/share/nginx/html/version.txt
${VERSION}
EOT
HEALTHCHECK --interval=5s --timeout=3s --retries=6 CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/version.txt"]
