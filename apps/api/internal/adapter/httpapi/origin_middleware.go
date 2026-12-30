package httpapi

import (
	"net/http"
	"slices"

	"github.com/go-chi/cors"
)

// allowOrigins lets the web app read the responses from another origin.
func (s *server) allowOrigins() func(http.Handler) http.Handler {
	return cors.Handler(cors.Options{
		// The function, and not AllowedOrigins, because an empty list there allows every origin.
		AllowOriginFunc:  func(_ *http.Request, origin string) bool { return s.isAllowedOrigin(origin) },
		AllowedMethods:   []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodDelete},
		AllowedHeaders:   []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           600,
	})
}

// rejectUnknownOrigins blocks changes requested by other sites, for which the browser would
// send the session cookie. The mobile app sends no Origin header.
func (s *server) rejectUnknownOrigins(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		isRead := r.Method == http.MethodGet || r.Method == http.MethodHead || r.Method == http.MethodOptions
		if origin != "" && !isRead && !s.isAllowedOrigin(origin) {
			writeProblem(w, http.StatusForbidden, codeOriginNotAllowed)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) isAllowedOrigin(origin string) bool {
	return slices.Contains(s.AllowedOrigins, origin)
}
